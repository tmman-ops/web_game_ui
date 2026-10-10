import { useEffect, useState, type ReactNode } from 'react';
import type { City, Cost, Land, ResourceKey } from '../api';
import { RESOURCE_KEYS } from '../api';
import { useI18n, type MessageKey } from '../i18n';
import { ResourceIcon, UiIcon } from '../art/icons';
import { multiplierPercent } from '../theme';
import { shortfall } from '../economy';

export function resourceLabelKey(key: string): MessageKey {
  return (`res.${key}` as MessageKey);
}

export function CostList({ cost, available, compact = false }: { cost: Cost; available?: Cost; compact?: boolean }) {
  const { t, num } = useI18n();
  const keys = RESOURCE_KEYS.filter((k) => cost[k] > 0);
  if (keys.length === 0) return <span className="cost-list cost-list--free">—</span>;
  return (
    <ul className={`cost-list${compact ? ' cost-list--compact' : ''}`}>
      {keys.map((k) => {
        const short = available ? available[k] + 1e-9 < cost[k] : false;
        return (
          <li key={k} className={short ? 'is-short' : undefined} title={t(resourceLabelKey(k))}>
            <ResourceIcon kind={k} size={14} />
            <span className="sr-only">{t(resourceLabelKey(k))}</span>
            <span className="num">{num(Math.ceil(cost[k]))}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Explains what is missing to afford something, using translated resource names. */
export function MissingText({ cost, available }: { cost: Cost; available: Cost }) {
  const { t, num } = useI18n();
  const missing = shortfall(cost, available);
  if (!missing) return null;
  const list = (Object.keys(missing) as ResourceKey[])
    .map((k) => `${t(resourceLabelKey(k))} ${num(Math.ceil(missing[k] ?? 0))}`)
    .join(t('common.and'));
  return <p className="hint hint--warn">{t('slot.missing', { list })}</p>;
}

export type Feedback = { kind: 'ok' | 'error'; text: string } | null;

export function FeedbackLine({ feedback, onDismiss }: { feedback: Feedback; onDismiss?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="feedback-slot" aria-live="polite">
      {feedback && (
        <div className={`feedback feedback--${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'}>
          <UiIcon kind={feedback.kind === 'ok' ? 'check' : 'warn'} size={15} />
          <span>{feedback.text}</span>
          {onDismiss && (
            <button type="button" className="link-btn" onClick={onDismiss} aria-label={t('common.dismiss')}>
              <UiIcon kind="close" size={13} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Auto-clear success feedback after a few seconds. */
export function useFeedback(): [Feedback, (f: Feedback) => void] {
  const [feedback, setFeedback] = useState<Feedback>(null);
  useEffect(() => {
    if (feedback?.kind !== 'ok') return;
    const id = window.setTimeout(() => setFeedback(null), 5000);
    return () => window.clearTimeout(id);
  }, [feedback]);
  return [feedback, setFeedback];
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <svg width="64" height="40" viewBox="0 0 64 40" aria-hidden="true">
        <path d="M4 34 20 12l8 10 8-14 24 26z" fill="#e6d8b6" stroke="#8a7148" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M2 36h60" stroke="#8a7148" strokeWidth="1" />
      </svg>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="error-block" role="alert">
      <UiIcon kind="warn" size={18} />
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn--ghost" onClick={onRetry}>
          <UiIcon kind="refresh" size={14} /> {t('common.retry')}
        </button>
      )}
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div className="loading" role="status">
      <span className="loading__seal" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

/** Land switcher, rendered as a row of tabs (keyboard focusable buttons). */
export function LandPicker({
  lands,
  cities,
  selectedId,
  onSelect,
  max,
}: {
  lands: Land[];
  cities: Map<string, City>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  max: number | null;
}) {
  const { t, cityName } = useI18n();
  return (
    <div className="land-picker">
      <div className="land-picker__tabs" role="tablist" aria-label={t('lands.pick')}>
        {lands.map((land) => {
          const city = cities.get(land.cityId);
          const active = land.id === selectedId;
          return (
            <button
              key={land.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`land-tab${active ? ' is-active' : ''}`}
              onClick={() => onSelect(land.id)}
            >
              <span className="land-tab__name">{cityName(city)}</span>
              {city && <span className={`mult-tag mult-tag--${multiplierPercent(city.multiplier)}`}>{multiplierPercent(city.multiplier)}%</span>}
            </button>
          );
        })}
      </div>
      {max !== null && <span className="land-picker__count">{t('lands.count', { count: lands.length, max })}</span>}
    </div>
  );
}

export function StatBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <span className="stat-bar" aria-hidden="true">
      <span style={{ width: `${pct}%`, background: color }} />
    </span>
  );
}

/** Ticks once a second; used for cooldown displays only (never for balances). */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
