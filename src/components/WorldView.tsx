import { lazy, Suspense, useMemo, useState } from 'react';
import { api, type Catalog, type City, type Land, type Me, type World } from '../api';
import { useI18n } from '../i18n';
import { CityEmblem, UiIcon } from '../art/icons';
import { multiplierPercent, NEUTRAL_COLOR } from '../theme';
import { CostList, ErrorBlock, FeedbackLine, Loading, useFeedback } from './common';
import type { ActionResult } from '../useGame';
import { TroopMovements } from './TroopMovements';

type Filter = 'all' | 'friendly' | 'mine' | 'prime';

// PixiJS is heavy; load the map renderer on demand.
const WorldMap = lazy(() => import('./WorldMap').then((m) => ({ default: m.WorldMap })));

interface Props {
  world: World | null;
  worldError: unknown;
  onRetry: () => void;
  me: Me | null;
  catalog: Catalog | null;
  colors: Map<string, string>;
  landByCity: Map<string, Land>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onManageLand: (landId: string) => void;
  onOpenCity: () => void;
  act: (command: () => Promise<Me>) => Promise<ActionResult>;
  busy: boolean;
  authenticated: boolean;
  onSignIn: () => void;
}

export function WorldView(props: Props) {
  const { world, worldError, onRetry, colors, landByCity, selectedId, onSelect } = props;
  const { t, num, countryName } = useI18n();
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const myCityIds = useMemo(() => new Set(landByCity.keys()), [landByCity]);

  if (!world) {
    return (
      <div className="world-view world-view--empty">
        {worldError ? <ErrorBlock message={t('world.loadFailed')} onRetry={onRetry} /> : <Loading label={t('world.loading')} />}
      </div>
    );
  }

  const selectAndFocus = (id: string) => {
    onSelect(id);
    setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }));
  };

  return (
    <div className="world-view">
      <div className="world-view__map">
        {props.me && props.authenticated && <TroopMovements me={props.me} world={world} onOpenCity={onSelect} />}
        <Suspense fallback={<div className="world-map world-map--loading"><Loading label={t('world.loading')} /></div>}>
          <WorldMap world={world} colors={colors} selectedId={selectedId} myCityIds={myCityIds} onSelect={onSelect} focus={focus} />
        </Suspense>
        <div className="map-legend">
          <span className="map-legend__title">{t('world.legend')}</span>
          {world.countries.map((c) => (
            <span key={c.id} className="legend-item">
              <span className="swatch" style={{ background: colors.get(c.id) }} />
              <span>{countryName(c)}</span>
              <span className="legend-item__meta num">
                {t('world.legendCities', { count: c.cityCount })} · {t('world.players', { count: num(c.playerCount) })}
              </span>
            </span>
          ))}
          <span className="legend-item">
            <span className="swatch" style={{ background: NEUTRAL_COLOR }} />
            <span>{t('world.neutral')}</span>
          </span>
          <span className="map-legend__sep" aria-hidden="true" />
          <span className="legend-item legend-item--key">
            <svg width="70" height="24" viewBox="0 0 70 24" aria-hidden="true">
              <circle cx="8" cy="12" r="6" fill={NEUTRAL_COLOR} stroke="#2e261c" />
              <path d="M35 5 42 19H28Z" fill={NEUTRAL_COLOR} stroke="#2e261c" strokeLinejoin="round" />
              <rect x="54" y="5" width="14" height="14" fill={NEUTRAL_COLOR} stroke="#2e261c" />
            </svg>
            {t('world.multiplierKey')} 100 · 150 · 300%
          </span>
          {myCityIds.size > 0 && (
            <span className="legend-item legend-item--key">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M6 1 11 6 6 11 1 6z" fill="#f6edd6" stroke="#1f4a3d" strokeWidth="1.3" />
              </svg>
              {t('world.yourLand')}
            </span>
          )}
        </div>
      </div>
      <aside className="inspector" aria-label={t('city.owner')}>
        <CitySearch world={world} me={props.me} landByCity={landByCity} colors={colors} selectedId={selectedId} onPick={selectAndFocus} />
        {selectedId ? (
          <CityDetails key={selectedId} {...props} world={world} cityId={selectedId} onPick={selectAndFocus} />
        ) : (
          <p className="inspector__prompt">{t('world.selectPrompt')}</p>
        )}
      </aside>
    </div>
  );
}

function CitySearch({
  world,
  me,
  landByCity,
  colors,
  selectedId,
  onPick,
}: {
  world: World;
  me: Me | null;
  landByCity: Map<string, Land>;
  colors: Map<string, string>;
  selectedId: string | null;
  onPick: (id: string) => void;
}) {
  const { t, cityName, cityAltName, locale } = useI18n();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const collator = new Intl.Collator(locale === 'zh-Hant' ? 'zh-Hant-TW' : 'en');
    return world.cities
      .filter((c) => {
        if (filter === 'friendly' && (!me || c.countryId !== me.player.countryId)) return false;
        if (filter === 'mine' && !landByCity.has(c.id)) return false;
        if (filter === 'prime' && c.multiplier < 3) return false;
        if (!q) return true;
        return c.name.toLowerCase().includes(q) || c.nameZh.includes(query.trim());
      })
      .sort((a, b) => collator.compare(cityName(a), cityName(b)));
  }, [world.cities, query, filter, me, landByCity, cityName, locale]);

  const filters: Filter[] = me ? ['all', 'friendly', 'mine', 'prime'] : ['all', 'prime'];

  return (
    <div className={`city-search${selectedId ? ' city-search--compact' : ''}`}>
      <label className="search-field">
        <UiIcon kind="search" size={15} />
        <span className="sr-only">{t('world.search')}</span>
        <input
          className="input input--search"
          type="search"
          placeholder={t('world.searchPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) {
              e.preventDefault();
              onPick(results[0].id);
            }
          }}
        />
      </label>
      <div className="chip-row" role="group" aria-label={t('world.search')}>
        {filters.map((f) => (
          <button key={f} type="button" className={`chip${filter === f ? ' is-active' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {t(`world.filter.${f}`)}
          </button>
        ))}
        <span className="chip-row__count">{t('world.results', { count: results.length })}</span>
      </div>
      {results.length === 0 ? (
        <p className="hint">{t('world.noResults')}</p>
      ) : (
        <ul className="city-list" aria-label={t('world.search')}>
          {results.map((c) => (
            <li key={c.id}>
              <button type="button" className={`city-row${c.id === selectedId ? ' is-active' : ''}`} aria-current={c.id === selectedId ? 'true' : undefined} onClick={() => onPick(c.id)}>
                <span className="swatch" style={{ background: c.countryId ? colors.get(c.countryId) : NEUTRAL_COLOR }} />
                <span className="city-row__name">{cityName(c)}</span>
                <span className="city-row__alt">{cityAltName(c)}</span>
                {c.battleActive && <span role="img" aria-label={t('city.battleActive')} title={t('city.battleActive')}>🔥</span>}
                {landByCity.has(c.id) && <span className="tag tag--jade">{t('world.yourLand')}</span>}
                <span className={`mult-tag mult-tag--${multiplierPercent(c.multiplier)}`}>{multiplierPercent(c.multiplier)}%</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CityDetails({
  world,
  cityId,
  me,
  catalog,
  colors,
  landByCity,
  onSelect,
  onPick,
  onManageLand,
  onOpenCity,
  act,
  busy,
  authenticated,
  onSignIn,
}: Props & { world: World; cityId: string; onPick: (id: string) => void }) {
  const { t, num, cityName, cityAltName, countryName, error } = useI18n();
  const [feedback, setFeedback] = useFeedback();
  const city = world.cities.find((c) => c.id === cityId);
  const byId = useMemo(() => new Map(world.cities.map((c) => [c.id, c])), [world.cities]);
  if (!city) return null;
  const country = city.countryId ? world.countries.find((c) => c.id === city.countryId) ?? null : null;
  const color = city.countryId ? colors.get(city.countryId) ?? NEUTRAL_COLOR : NEUTRAL_COLOR;
  const neighbours = world.routes
    .map((r) => (r.from === city.id ? r.to : r.to === city.id ? r.from : null))
    .filter((id): id is string => !!id)
    .map((id) => byId.get(id))
    .filter((c): c is City => !!c);
  const myLand = landByCity.get(city.id);
  const friendly = !!me && city.countryId === me.player.countryId;
  const pct = multiplierPercent(city.multiplier);

  let reason: string | null = null;
  if (!authenticated) reason = t('city.reasonGuest');
  else if (!me || !catalog) reason = t('common.loading');
  else if (!city.countryId) reason = t('city.reasonNeutral');
  else if (!friendly) reason = t('city.reasonForeign');
  else if (me.lands.length >= catalog.maxLands) reason = t('city.reasonMax', { max: catalog.maxLands });
  else if (me.player.money < catalog.landCost) reason = t('city.reasonFunds');

  const establish = async () => {
    const result = await act(() => api.establishLand(city.id));
    if (result.ok) setFeedback({ kind: 'ok', text: t('city.establishedOk', { city: cityName(city) }) });
    else setFeedback({ kind: 'error', text: error(result.error) });
  };

  return (
    <section className="city-card" aria-labelledby={`city-${city.id}`}>
      <header className="city-card__head" style={{ ['--country' as string]: color }}>
        <CityEmblem color={color} multiplier={city.multiplier} size={78} />
        <div className="city-card__titles">
          <h2 id={`city-${city.id}`}>{cityName(city)}</h2>
          <span className="city-card__alt">{cityAltName(city)}</span>
        </div>
        <button type="button" className="icon-btn icon-btn--plain" onClick={() => onSelect(null)} aria-label={t('city.close')} title={t('city.close')}>
          <UiIcon kind="close" size={14} />
        </button>
      </header>
      <dl className="facts">
        <div>
          <dt>{t('city.owner')}</dt>
          <dd>
            <span className="swatch" style={{ background: color }} /> {countryName(country)}
            {friendly && <span className="tag tag--jade">{t('city.friendly')}</span>}
          </dd>
        </div>
        {city.initial && (
          <div>
            <dt>{t('city.initial')}</dt>
            <dd>{t('common.yes')}</dd>
          </div>
        )}
        {!city.countryId && (
          <div>
            <dt>{t('city.garrison')}</dt>
            <dd className="num">{t('city.garrisonValue', { count: num(city.neutralSoldiers) })}</dd>
          </div>
        )}
      </dl>
      <div className="bonus">
        <span className="section-label">{t('city.productivity')}</span>
        <div className="bonus__scale" role="img" aria-label={`${t('city.productivity')} ${pct}%`}>
          {[100, 150, 300].map((v) => (
            <span key={v} className={v === pct ? 'is-active' : ''}>
              {v}%
            </span>
          ))}
        </div>
        <p className="hint">{t('city.productivityNote')}</p>
      </div>

      <div className="land-action">
        <button type="button" className="btn btn--block" onClick={onOpenCity}>{t('nav.city')} · 20 × 20</button>
        {myLand ? (
          <>
            <p className="land-action__own">
              <UiIcon kind="check" size={14} /> {t('city.yourLand')}
            </p>
            <button type="button" className="btn btn--primary btn--block" onClick={() => onManageLand(myLand.id)}>
              {t('city.manage')} <UiIcon kind="arrow" size={14} />
            </button>
          </>
        ) : (
          <>
            {catalog && (
              <div className="land-action__cost">
                <span className="section-label">{t('city.establishCost')}</span>
                <CostList cost={{ money: catalog.landCost, wood: 0, iron: 0, food: 0 }} available={me ? { money: me.player.money, wood: 0, iron: 0, food: 0 } : undefined} />
              </div>
            )}
            {!authenticated ? (
              <button type="button" className="btn btn--ghost btn--block" onClick={onSignIn}>
                {t('auth.signIn')}
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--block" disabled={!!reason || busy} onClick={establish} aria-describedby={reason ? `reason-${city.id}` : undefined}>
                {t('city.establish')}
              </button>
            )}
            {reason ? (
              <p id={`reason-${city.id}`} className="hint hint--warn">
                {reason}
              </p>
            ) : (
              <p className="hint">{t('city.establishNew')}</p>
            )}
          </>
        )}
        <FeedbackLine feedback={feedback} onDismiss={() => setFeedback(null)} />
      </div>

      <div className="routes">
        <span className="section-label">{t('city.routes', { count: neighbours.length })}</span>
        {neighbours.length === 0 ? (
          <p className="hint">{t('city.noRoutes')}</p>
        ) : (
          <ul className="route-list">
            {neighbours.map((n) => (
              <li key={n.id}>
                <button type="button" className="route-btn" onClick={() => onPick(n.id)}>
                  <span className="swatch" style={{ background: n.countryId ? colors.get(n.countryId) : NEUTRAL_COLOR }} />
                  {cityName(n)}
                  <span className={`mult-tag mult-tag--${multiplierPercent(n.multiplier)}`}>{multiplierPercent(n.multiplier)}%</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
