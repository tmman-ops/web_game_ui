// Protected balance editor. Every number in the published balance gets a labelled input;
// strings, booleans and nulls stay read-only. Publication is optimistic: the revision we
// loaded is sent back and a 409 means somebody else published first.
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, ApiError, type BalanceEnvelope, type World } from '../api';
import { useI18n } from '../i18n';
import { UiIcon } from '../art/icons';
import { ErrorBlock, Loading } from './common';
import { CountryRelationsPanel } from './CountryRelationsPanel';
import { ManagementPanel } from './ManagementPanel';
import { SeasonPanel } from './SeasonPanel';

export type BalancePath = (string | number)[];

export const pathKey = (path: BalancePath): string => JSON.stringify(path);

/** Every numeric leaf in a balance object, in document order. */
export function numberPaths(value: unknown, path: BalancePath = []): BalancePath[] {
  if (typeof value === 'number') return [path];
  if (Array.isArray(value)) return value.flatMap((item, i) => numberPaths(item, [...path, i]));
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => numberPaths(v, [...path, k]));
  }
  return [];
}

/** Parses an edited number; null when blank or not finite. */
export function parseNumber(raw: string): number | null {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** Copy of `balance` with each edited number replaced; non-numeric fields are untouched. */
export function applyDrafts(balance: unknown, drafts: Record<string, string>, path: BalancePath = []): unknown {
  if (typeof balance === 'number') {
    const raw = drafts[pathKey(path)];
    if (raw === undefined) return balance;
    return parseNumber(raw) ?? balance;
  }
  if (Array.isArray(balance)) return balance.map((item, i) => applyDrafts(item, drafts, [...path, i]));
  if (balance && typeof balance === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(balance as Record<string, unknown>)) out[k] = applyDrafts(v, drafts, [...path, k]);
    return out;
  }
  return balance;
}

/** Keys of edits that are not valid numbers or whose path no longer holds a number. */
export function invalidDrafts(balance: unknown, drafts: Record<string, string>): string[] {
  const valid = new Set(numberPaths(balance).map(pathKey));
  return Object.entries(drafts)
    .filter(([key, raw]) => !valid.has(key) || parseNumber(raw) === null)
    .map(([key]) => key);
}

/** Edits whose value differs from the loaded balance. */
export function changedDrafts(balance: unknown, drafts: Record<string, string>): string[] {
  return Object.entries(drafts)
    .filter(([key, raw]) => {
      const path = JSON.parse(key) as BalancePath;
      const original = path.reduce<unknown>((node, seg) => (node as Record<string | number, unknown> | null)?.[seg], balance);
      const n = parseNumber(raw);
      return n === null || n !== original;
    })
    .map(([key]) => key);
}

/** "buildingSecondsPerLevel" → "Building seconds per level"; "IRON_MINE" → "Iron mine". */
export function humanize(key: string): string {
  const words = key
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

type LoadState = { kind: 'loading' } | { kind: 'forbidden'; signedOut: boolean } | { kind: 'error'; error: unknown } | { kind: 'ready' };
type PublishState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'conflict' } | { kind: 'error'; error: unknown } | { kind: 'published'; revision: number };

interface Props {
  /** Called after a successful publication, e.g. to reload the public catalogue. */
  onPublished: () => void;
  world?: World | null;
}

export function AdminView({ onPublished, world = null }: Props) {
  const { t, error } = useI18n();
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });
  const [envelope, setEnvelope] = useState<BalanceEnvelope | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [publish, setPublish] = useState<PublishState>({ kind: 'idle' });

  const fetchBalance = useCallback(async (keepDrafts: boolean) => {
    setLoad({ kind: 'loading' });
    try {
      const next = await api.adminBalance();
      setEnvelope(next);
      setLoad({ kind: 'ready' });
      setPublish({ kind: 'idle' });
      if (!keepDrafts) setDrafts({});
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) setLoad({ kind: 'forbidden', signedOut: err.status === 401 });
      else setLoad({ kind: 'error', error: err });
    }
  }, []);

  useEffect(() => {
    void fetchBalance(false);
  }, [fetchBalance]);

  const balance = envelope?.balance ?? null;
  const fieldCount = useMemo(() => (balance ? numberPaths(balance).length : 0), [balance]);
  const invalid = useMemo(() => (balance ? new Set(invalidDrafts(balance, drafts)) : new Set<string>()), [balance, drafts]);
  const changed = useMemo(() => (balance ? changedDrafts(balance, drafts) : []), [balance, drafts]);

  const setDraft = useCallback((key: string, raw: string) => {
    setDrafts((old) => ({ ...old, [key]: raw }));
    setPublish((p) => (p.kind === 'published' || p.kind === 'error' ? { kind: 'idle' } : p));
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!envelope || !balance || invalid.size > 0 || changed.length === 0 || publish.kind === 'saving') return;
    setPublish({ kind: 'saving' });
    try {
      const next = await api.publishBalance({ revision: envelope.revision, balance: applyDrafts(balance, drafts) as Record<string, unknown> });
      setEnvelope(next);
      setDrafts({});
      setPublish({ kind: 'published', revision: next.revision });
      onPublished();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setPublish({ kind: 'conflict' });
      else if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setPublish({ kind: 'idle' });
        setLoad({ kind: 'forbidden', signedOut: err.status === 401 });
      } else setPublish({ kind: 'error', error: err });
    }
  };

  const head = (
    <div className="page__head">
      <div>
        <h1 className="page__title">{t('admin.title')}</h1>
        <p className="page__sub">
          <span className="page__sub-note">{t('admin.subtitle')}</span>
        </p>
      </div>
      {envelope && <span className="admin-revision num">{t('admin.revision', { revision: envelope.revision })}</span>}
    </div>
  );

  if (load.kind === 'loading' && !envelope) return <div className="page">{head}<Loading label={t('admin.loading')} /></div>;
  if (load.kind === 'forbidden') {
    return (
      <div className="page">
        {head}
        <div className="error-block" role="alert">
          <UiIcon kind="lock" size={18} />
          <p>{t(load.signedOut ? 'admin.signedOut' : 'admin.forbidden')}</p>
        </div>
      </div>
    );
  }
  if (load.kind === 'error' && !envelope) return <div className="page">{head}<ErrorBlock message={error(load.error)} onRetry={() => void fetchBalance(false)} /></div>;
  if (!envelope || !balance) return null;

  const entries = Object.entries(balance);
  const general = entries.filter(([, v]) => v === null || typeof v !== 'object');
  const sections = entries.filter(([, v]) => v !== null && typeof v === 'object');
  const saving = publish.kind === 'saving';

  return (
    <div className="page page--admin">
      {head}
      <ManagementPanel />
      <SeasonPanel />
      <CountryRelationsPanel world={world} />
      <div className="admin-notice" role="note">
        <UiIcon kind="clock" size={16} />
        <p>{t('admin.notice')}</p>
      </div>
      {load.kind === 'error' && <ErrorBlock message={error(load.error)} onRetry={() => void fetchBalance(true)} />}
      <form className="admin-form" onSubmit={submit} noValidate>
        <fieldset className="admin-form__body" disabled={saving}>
          {general.length > 0 && (
            <section className="admin-section">
              <h2 className="admin-section__title">{t('admin.general')}</h2>
              <div className="admin-fields">
                {general.map(([k, v]) => (
                  <Field key={k} name={k} value={v} path={[k]} drafts={drafts} invalid={invalid} onChange={setDraft} />
                ))}
              </div>
            </section>
          )}
          {sections.map(([k, v]) => (
            <section key={k} className="admin-section">
              <h2 className="admin-section__title">
                <FieldLabel name={k} /> <code>{k}</code>
              </h2>
              {k === 'combat' && <p className="hint">{t('admin.combatNotice')}</p>}
              <Group value={v} path={[k]} drafts={drafts} invalid={invalid} onChange={setDraft} />
            </section>
          ))}
        </fieldset>
        <div className="admin-bar" aria-live="polite">
          <span className="admin-bar__status">
            {invalid.size > 0
              ? <span className="is-error">{t('admin.invalid', { count: invalid.size })}</span>
              : changed.length > 0
                ? t('admin.changed', { count: changed.length, total: fieldCount })
                : t('admin.noChanges', { total: fieldCount })}
          </span>
          {publish.kind === 'published' && (
            <span className="feedback feedback--ok" role="status">
              <UiIcon kind="check" size={15} /> {t('admin.published', { revision: publish.revision })}
            </span>
          )}
          {publish.kind === 'error' && (
            <span className="feedback feedback--error" role="alert">
              <UiIcon kind="warn" size={15} /> {error(publish.error)}
            </span>
          )}
          <button type="button" className="btn btn--ghost" disabled={saving || Object.keys(drafts).length === 0} onClick={() => setDrafts({})}>
            {t('admin.reset')}
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving || invalid.size > 0 || changed.length === 0}>
            {saving ? t('admin.publishing') : t('admin.publish', { revision: envelope.revision + 1 })}
          </button>
        </div>
        {publish.kind === 'conflict' && (
          <div className="admin-conflict" role="alert">
            <UiIcon kind="warn" size={16} />
            <p>{t('admin.conflict')}</p>
            <button type="button" className="btn btn--primary btn--small" onClick={() => void fetchBalance(true)}>
              {t('admin.reloadKeep')}
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => void fetchBalance(false)}>
              {t('admin.reloadDiscard')}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

function FieldLabel({ name }: { name: string }) {
  const { has, td } = useI18n();
  for (const key of [`admin.key.${name}`, `building.${name}`, `unit.${name}`, `res.${name}`]) {
    if (has(key)) return <>{td(key)}</>;
  }
  return <>{humanize(name)}</>;
}

/** Friendly heading for an array item (uses its type/id/name when present). */
function itemName(item: unknown, index: number): string {
  if (item && typeof item === 'object' && !Array.isArray(item)) {
    const o = item as Record<string, unknown>;
    const parts = ['type', 'id', 'name', 'tier'].filter((k) => typeof o[k] === 'string' || typeof o[k] === 'number').map((k) => String(o[k]));
    if (parts.length > 0) return `#${index + 1} · ${parts.join(' · ')}`;
  }
  return `#${index + 1}`;
}

interface FieldProps {
  path: BalancePath;
  drafts: Record<string, string>;
  invalid: Set<string>;
  onChange: (key: string, raw: string) => void;
}

function Group({ value, path, ...rest }: FieldProps & { value: unknown }) {
  const leaves: [string, unknown][] = [];
  const groups: [string, unknown][] = [];
  const items: [string, unknown][] = Array.isArray(value)
    ? value.map((v, i) => [String(i), v])
    : Object.entries(value as Record<string, unknown>);
  for (const entry of items) (entry[1] !== null && typeof entry[1] === 'object' ? groups : leaves).push(entry);
  return (
    <div className="admin-group">
      {leaves.length > 0 && (
        <div className="admin-fields">
          {leaves.map(([k, v]) => {
            const seg = Array.isArray(value) ? Number(k) : k;
            return <Field key={k} name={Array.isArray(value) ? `#${Number(k) + 1}` : k} value={v} path={[...path, seg]} {...rest} />;
          })}
        </div>
      )}
      {groups.map(([k, v]) => {
        const seg = Array.isArray(value) ? Number(k) : k;
        return (
          <fieldset key={k} className="admin-subgroup">
            <legend>{Array.isArray(value) ? itemName(v, Number(k)) : <><FieldLabel name={k} /> <code>{k}</code></>}</legend>
            <Group value={v} path={[...path, seg]} {...rest} />
          </fieldset>
        );
      })}
    </div>
  );
}

function Field({ name, value, path, drafts, invalid, onChange }: FieldProps & { name: string; value: unknown }) {
  const { t } = useI18n();
  const key = pathKey(path);
  const dotted = path.map((p) => (typeof p === 'number' ? `[${p}]` : p)).join('.').replace(/\.\[/g, '[');
  const label = name.startsWith('#') ? <>{name}</> : <FieldLabel name={name} />;
  if (typeof value !== 'number') {
    return (
      <div className="admin-field admin-field--readonly">
        <span className="admin-field__label">{label}</span>
        <output className="admin-field__value">{value === null ? '—' : String(value)}</output>
        <span className="admin-field__path"><code>{dotted}</code> · {t('admin.readonly')}</span>
      </div>
    );
  }
  const raw = drafts[key] ?? String(value);
  const bad = invalid.has(key);
  const edited = drafts[key] !== undefined && parseNumber(drafts[key]) !== value;
  const id = `admin-${key.replace(/[^a-zA-Z0-9]+/g, '-')}`;
  return (
    <div className={`admin-field${edited ? ' is-edited' : ''}`}>
      <label className="admin-field__label" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="input num"
        type="number"
        step="any"
        inputMode="decimal"
        value={raw}
        aria-invalid={bad}
        aria-describedby={`${id}-path`}
        onChange={(e) => onChange(key, e.target.value)}
      />
      <span className="admin-field__path" id={`${id}-path`}>
        <code>{dotted}</code>
        {edited && <> · {t('admin.was', { value: String(value) })}</>}
        {bad && <span className="is-error"> · {t('admin.notNumber')}</span>}
      </span>
    </div>
  );
}
