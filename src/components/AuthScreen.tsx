import { useId, useMemo, useState, type FormEvent } from 'react';
import type { World } from '../api';
import { useI18n } from '../i18n';
import { BrandMark, UiIcon } from '../art/icons';
import { countryColors, NEUTRAL_COLOR } from '../theme';
import { Loading } from './common';
import type { ActionResult } from '../useGame';

const USERNAME_RE = /^[A-Za-z0-9_]{3,24}$/;

function WorldPreview({ world }: { world: World }) {
  const colors = useMemo(() => countryColors(world.countries), [world.countries]);
  const byId = useMemo(() => new Map(world.cities.map((c) => [c.id, c])), [world.cities]);
  return (
    <svg className="world-preview" viewBox="0 0 1600 1000" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      <rect x="0" y="0" width="1600" height="1000" rx="18" fill="#efe3c6" />
      <rect x="10" y="10" width="1580" height="980" rx="12" fill="none" stroke="#8a7148" strokeOpacity="0.6" strokeWidth="3" />
      <g opacity="0.3">
        {world.cities.map((c) =>
          c.countryId ? <circle key={c.id} cx={c.x} cy={c.y} r="50" fill={colors.get(c.countryId) ?? NEUTRAL_COLOR} /> : null,
        )}
      </g>
      <g stroke="#6e5c40" strokeOpacity="0.45" strokeWidth="2.2">
        {world.routes.map((r, i) => {
          const a = byId.get(r.from);
          const b = byId.get(r.to);
          return a && b ? <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} /> : null;
        })}
      </g>
      {world.cities.map((c) => (
        <circle
          key={c.id}
          cx={c.x}
          cy={c.y}
          r={c.multiplier >= 3 ? 11 : c.multiplier >= 1.5 ? 8 : 6}
          fill={c.countryId ? colors.get(c.countryId) ?? NEUTRAL_COLOR : NEUTRAL_COLOR}
          stroke="#2e261c"
          strokeWidth={2}
        />
      ))}
    </svg>
  );
}

interface Props {
  world: World | null;
  worldError: unknown;
  busy: boolean;
  onLogin: (u: string, p: string) => Promise<ActionResult | { ok: true }>;
  onRegister: (u: string, p: string, countryId: string) => Promise<ActionResult | { ok: true }>;
  onGuest: () => void;
}

export function AuthScreen({ world, worldError, busy, onLogin, onRegister, onGuest }: Props) {
  const { t, error, toggleLocale, locale, countryName } = useI18n();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [countryId, setCountryId] = useState('');
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const uid = useId();

  const usernameValid = USERNAME_RE.test(username);
  const passwordValid = password.length >= 10 && password.length <= 128;
  const registering = mode === 'register';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setServerError(null);
    if (registering && (!usernameValid || !passwordValid)) return;
    if (!username || !password) return;
    if (registering && !countryId) {
      setServerError(locale === 'en' ? 'Choose your country on this server.' : '請選擇在此伺服器加入的國家。');
      return;
    }
    const result = await (registering ? onRegister(username, password, countryId) : onLogin(username, password));
    if (!result.ok) {
      setServerError(error((result as { error: unknown }).error));
    } else {
      setPassword('');
    }
  };

  const switchMode = (next: 'signin' | 'register') => {
    setMode(next);
    setServerError(null);
    setTouched(false);
  };

  return (
    <div className="auth">
      <section className="auth__atlas" aria-labelledby={`${uid}-brand`}>
        <div className="auth__brand">
          <BrandMark size={44} />
          <div>
            <h1 id={`${uid}-brand`}>{t('brand.name')}</h1>
            <p>{t('brand.tagline')}</p>
          </div>
        </div>
        <figure className="auth__preview">
          {world ? (
            <>
              <WorldPreview world={world} />
              <figcaption>
                <span>{t('auth.preview', { cities: world.cities.length, routes: world.routes.length })}</span>
                <span className="auth__countries">
                  {world.countries.map((c) => (
                    <span key={c.id} className="legend-item">
                      <span className="swatch" style={{ background: countryColors(world.countries).get(c.id) }} />
                      {countryName(c)}
                    </span>
                  ))}
                </span>
              </figcaption>
            </>
          ) : worldError ? (
            <p className="auth__preview-error">{t('world.loadFailed')}</p>
          ) : (
            <Loading label={t('auth.previewLoading')} />
          )}
        </figure>
        <div className="auth__scope">
          <div>
            <h2>{t('auth.whatsLive')}</h2>
            <ul className="tick-list">
              {(['auth.live1', 'auth.live2', 'auth.live3', 'auth.live4'] as const).map((k) => (
                <li key={k}>
                  <UiIcon kind="check" size={14} />
                  {t(k)}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2>{t('auth.later')}</h2>
            <ul className="tick-list tick-list--later">
              {(['auth.later1', 'auth.later2', 'auth.later3'] as const).map((k) => (
                <li key={k}>
                  <UiIcon kind="clock" size={14} />
                  {t(k)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="auth__panel">
        <div className="auth__panel-top">
          <span className="alpha-pill">{t('alpha.badge')}</span>
          <button type="button" className="btn btn--quiet lang-btn" onClick={toggleLocale} aria-label={t('lang.toggleLabel')} lang={locale === 'en' ? 'zh-Hant' : 'en'}>
            {t('lang.toggle')}
          </button>
        </div>
        <h2 className="auth__heading">{t('auth.heading')}</h2>
        <div className="segmented" role="tablist" aria-label={t('auth.signIn') + ' / ' + t('auth.register')}>
          <button type="button" role="tab" aria-selected={!registering} className={!registering ? 'is-active' : ''} onClick={() => switchMode('signin')}>
            {t('auth.signIn')}
          </button>
          <button type="button" role="tab" aria-selected={registering} className={registering ? 'is-active' : ''} onClick={() => switchMode('register')}>
            {t('auth.register')}
          </button>
        </div>
        <form className="auth__form" onSubmit={submit} noValidate>
          {registering && <label className="field">
            <span className="field__label">{locale === 'en' ? 'Choose your country' : '選擇國家'}</span>
            <select className="select" value={countryId} onChange={e => setCountryId(e.target.value)} required>
              <option value="">{locale === 'en' ? 'Select a country…' : '請選擇國家…'}</option>
              {world?.countries.filter(c => c.cityCount > 0).map(c => <option key={c.id} value={c.id}>{countryName(c)} · {c.playerCount}</option>)}
            </select>
            <span className="field__hint">{locale === 'en' ? 'One-time choice for this server. Existing characters keep their country.' : '每個伺服器首次加入時選擇；既有角色保留原國家。'}</span>
          </label>}
          <label className="field">
            <span className="field__label">{t('auth.username')}</span>
            <input
              className="input"
              name="username"
              autoComplete="username"
              value={username}
              maxLength={24}
              onChange={(e) => setUsername(e.target.value)}
              aria-invalid={touched && registering && !usernameValid}
              aria-describedby={`${uid}-uh`}
              required
            />
            <span id={`${uid}-uh`} className={`field__hint${touched && registering && !usernameValid ? ' is-error' : ''}`}>
              {touched && registering && !usernameValid ? t('auth.usernameInvalid') : t('auth.usernameHint')}
            </span>
          </label>
          <label className="field">
            <span className="field__label">{t('auth.password')}</span>
            <input
              className="input"
              type="password"
              name="password"
              autoComplete={registering ? 'new-password' : 'current-password'}
              value={password}
              maxLength={128}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={touched && registering && !passwordValid}
              aria-describedby={`${uid}-ph`}
              required
            />
            <span id={`${uid}-ph`} className={`field__hint${touched && registering && !passwordValid ? ' is-error' : ''}`}>
              {touched && registering && !passwordValid ? t('auth.passwordInvalid') : t('auth.passwordHint')}
            </span>
          </label>
          {registering && <p className="auth__note">{t('auth.registerNote')}</p>}
          <div aria-live="assertive">
            {serverError && (
              <p className="feedback feedback--error" role="alert">
                <UiIcon kind="warn" size={15} />
                <span>{serverError}</span>
              </p>
            )}
          </div>
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
            {busy ? t('auth.working') : registering ? t('auth.submitRegister') : t('auth.submitSignIn')}
          </button>
        </form>
        <button type="button" className="btn btn--ghost btn--block auth__guest" onClick={onGuest}>
          {t('auth.guest')}
          <UiIcon kind="arrow" size={14} />
        </button>
        <p className="auth__fineprint">{t('alpha.later')}</p>
      </section>
    </div>
  );
}
