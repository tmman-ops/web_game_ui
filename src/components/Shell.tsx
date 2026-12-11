import type { City, Land, Me, Session, World } from '../api';
import { LAND_RESOURCES } from '../api';
import { useI18n } from '../i18n';
import { BrandMark, NavIcon, ResourceIcon, UiIcon } from '../art/icons';
import { totalMoneyRate } from '../economy';
import { resourceLabelKey } from './common';

export type View = 'world' | 'lands' | 'profile' | 'barracks' | 'city' | 'sandbox' | 'admin' | 'players' | 'ai' | 'alliances' | 'reports' | 'allianceStatus' | 'rankings';

interface TopBarProps {
  session: Session;
  me: Me | null;
  land: Land | null;
  cities: Map<string, City>;
  offline: boolean;
  syncing: boolean;
  lastSync: number | null;
  busy: boolean;
  onRetry: () => void;
  onSignIn: () => void;
  onLogout: () => void;
  onSelectLand: (id: string) => void;
}

export function TopBar({ session, me, land, cities, offline, syncing, lastSync, busy, onRetry, onSignIn, onLogout, onSelectLand }: TopBarProps) {
  const { t, num, rate, cityName, toggleLocale, locale } = useI18n();
  const time = lastSync ? new Date(lastSync).toLocaleTimeString(locale === 'zh-Hant' ? 'zh-Hant-TW' : 'en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
  return (
    <header className="topbar">
      <div className="topbar__brand">
        <BrandMark size={30} />
        <span className="topbar__title">{t('brand.name')}</span>
        <span className="alpha-pill" title={t('alpha.later')}>
          {t('alpha.badge')}
        </span>
      </div>

      {me ? (
        <div className="resource-strip" aria-label={t('res.money')}>
          <div className="res res--money" title={t('res.playerWide')}>
            <ResourceIcon kind="money" size={22} />
            <div className="res__body">
              <span className="res__label">{t('res.money')}</span>
              <span className="res__value num">{num(me.player.money)}</span>
              <span className="res__rate num">+{t('res.perHour', { value: rate(totalMoneyRate(me)) })}</span>
            </div>
          </div>
          <span className="res-divider" aria-hidden="true" />
          {land ? (
            <>
              <div className="res res--land-select">
                <span className="res__label">{t('res.land')}</span>
                {me.lands.length > 1 ? (
                  <select className="select select--compact" value={land.id} onChange={(e) => onSelectLand(e.target.value)} aria-label={t('lands.pick')}>
                    {me.lands.map((l) => (
                      <option key={l.id} value={l.id}>
                        {cityName(cities.get(l.cityId))}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="res__city">{cityName(cities.get(land.cityId))}</span>
                )}
              </div>
              {LAND_RESOURCES.map((k) => {
                const full = land.capacity > 0 && land[k] >= land.capacity * 0.98;
                return (
                  <div key={k} className={`res${full ? ' is-full' : ''}`} title={t('res.landScoped', { city: cityName(cities.get(land.cityId)) })}>
                    <ResourceIcon kind={k} size={22} />
                    <div className="res__body">
                      <span className="res__label">{t(resourceLabelKey(k))}</span>
                      <span className="res__value num">
                        {num(land[k])}
                        <small> / {num(land.capacity)}</small>
                      </span>
                      <span className="res__rate num">+{t('res.perHour', { value: rate(land.production[k]) })}</span>
                    </div>
                  </div>
                );
              })}
            </>
          ) : (
            <span className="res__empty">{t('res.noLand')}</span>
          )}
        </div>
      ) : (
        <div className="resource-strip resource-strip--guest">
          <span>{session.authenticated ? t('common.loading') : t('auth.guestMode')}</span>
        </div>
      )}

      <div className="topbar__end">
        {session.authenticated && (
          <div className={`sync${offline ? ' sync--offline' : ''}`} role="status" aria-live="polite" title={offline ? undefined : t('res.updated', { time })}>
            {offline ? (
              <>
                <UiIcon kind="warn" size={14} />
                <span className="sync__text">{t('status.offline')}</span>
                <button type="button" className="link-btn" onClick={onRetry}>
                  {t('status.retry')}
                </button>
              </>
            ) : (
              <>
                <span className={`sync__dot${syncing ? ' is-busy' : ''}`} aria-hidden="true" />
                <span className="sync__text">{syncing ? t('status.syncing') : t('res.updated', { time })}</span>
              </>
            )}
          </div>
        )}
        <button type="button" className="btn btn--quiet lang-btn" onClick={toggleLocale} aria-label={t('lang.toggleLabel')} lang={locale === 'en' ? 'zh-Hant' : 'en'}>
          {t('lang.toggle')}
        </button>
        {session.authenticated ? (
          <div className="user-chip">
            <span className="user-chip__name" title={t('auth.signedInAs', { name: session.user?.username ?? '' })}>
              {session.user?.username}
            </span>
            <button type="button" className="btn btn--quiet" onClick={onLogout} disabled={busy}>
              {t('auth.signOut')}
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn--primary btn--small" onClick={onSignIn}>
            {t('auth.signIn')}
          </button>
        )}
      </div>
    </header>
  );
}

const NAV: View[] = ['world', 'lands', 'profile', 'players', 'alliances', 'rankings', 'reports', 'sandbox'];

export function Sidebar({ view, onNavigate, authenticated, admin, world, onSignIn }: { view: View; onNavigate: (v: View) => void; authenticated: boolean; admin?: boolean; world: World | null; onSignIn: () => void }) {
  const { t, date } = useI18n();
  return (
    <nav className="sidebar" aria-label={t('nav.label')}>
      <ul className="sidebar__nav">
        {(admin ? [...NAV, 'admin' as const, 'ai' as const, 'allianceStatus' as const] : NAV).map((v) => {
          const locked = !authenticated && v !== 'world';
          return (
            <li key={v}>
              <button
                type="button"
                className={`nav-item${view === v ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}
                aria-current={view === v ? 'page' : undefined}
                onClick={() => (locked ? onSignIn() : onNavigate(v))}
                title={locked ? t('city.reasonGuest') : undefined}
              >
                <NavIcon kind={v === 'profile' || v === 'admin' || v === 'players' || v === 'ai' || v === 'alliances' || v === 'reports' || v === 'allianceStatus' || v === 'rankings' ? 'leaders' : v === 'sandbox' ? 'barracks' : v === 'city' ? 'world' : v} />
                <span>{t(`nav.${v}`)}</span>
                {locked && <UiIcon kind="lock" size={12} className="nav-item__lock" />}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="sidebar__foot">
        <div className="alpha-note">
          <strong>{t('alpha.badge')}</strong>
          <p>{t('alpha.short')}</p>
          <p className="alpha-note__later">{t('alpha.later')}</p>
        </div>
        {world && (
          <div className="season-mini">
            <span className="season-mini__label">{t('world.season')}</span>
            <span className="season-mini__name">{world.season.name}</span>
            <span className="season-mini__date">{t('world.seasonEnds', { date: date(world.season.endsAt) })}</span>
          </div>
        )}
      </div>
    </nav>
  );
}
