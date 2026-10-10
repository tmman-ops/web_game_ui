import { useEffect, useState } from 'react';
import { api, LAND_RESOURCES, RESOURCE_KEYS, type Catalog, type CatalogBuilding, type City, type Land, type Me } from '../api';
import { useI18n } from '../i18n';
import { BuildingThumb } from '../art/buildings';
import { ResourceIcon, UnitIcon } from '../art/icons';
import { availableFor, buildCost, productionPerHour, shortfall } from '../economy';
import { multiplierPercent } from '../theme';
import { CostList, EmptyState, FeedbackLine, LandPicker, Loading, MissingText, resourceLabelKey, useFeedback } from './common';
import { LandBoard } from './LandBoard';
import type { ActionResult } from '../useGame';

interface Props {
  me: Me | null;
  catalog: Catalog | null;
  cities: Map<string, City>;
  land: Land | null;
  onSelectLand: (id: string) => void;
  act: (command: () => Promise<Me>) => Promise<ActionResult>;
  busy: boolean;
  onOpenWorld: () => void;
}

export function LandsView({ me, catalog, cities, land, onSelectLand, act, busy, onOpenWorld }: Props) {
  const { t, cityName } = useI18n();
  const [slot, setSlot] = useState<number | null>(null);

  useEffect(() => {
    setSlot(null);
  }, [land?.id]);

  if (!me || !catalog) return <div className="page"><Loading label={t('common.loading')} /></div>;

  if (me.lands.length === 0 || !land) {
    return (
      <div className="page">
        <h1 className="page__title">{t('lands.title')}</h1>
        <EmptyState
          title={t('lands.empty')}
          action={
            <button type="button" className="btn btn--primary" onClick={onOpenWorld}>
              {t('lands.toWorld')}
            </button>
          }
        >
          {t('lands.emptyHint')}
        </EmptyState>
      </div>
    );
  }

  const city = cities.get(land.cityId);
  const multiplier = city?.multiplier ?? 1;

  return (
    <div className="page page--lands">
      <div className="page__head">
        <div>
          <h1 className="page__title">{cityName(city)}</h1>
          <p className="page__sub">
            <span className={`mult-tag mult-tag--${multiplierPercent(multiplier)}`}>{t('lands.multiplier', { value: multiplierPercent(multiplier) })}</span>
            <span className="page__sub-note">{t('alpha.instant')}</span>
          </p>
        </div>
        <LandPicker lands={me.lands} cities={cities} selectedId={land.id} onSelect={onSelectLand} max={catalog.maxLands} />
      </div>
      <div className="lands-layout">
        <div className="lands-main">
          <div className="board-frame">
            <LandBoard land={land} cityLabel={cityName(city)} selectedSlot={slot} onSelect={setSlot} />
          </div>
          <LandSummary land={land} />
          {me.lands.length > 1 && <SupplyTransfer key={land.id} me={me} land={land} cities={cities} act={act} busy={busy} />}
        </div>
        <aside className="inspector inspector--slot">
          {slot === null ? (
            <p className="inspector__prompt">{t('slot.select')}</p>
          ) : (
            <SlotInspector key={`${land.id}-${slot}`} me={me} land={land} slot={slot} catalog={catalog} multiplier={multiplier} act={act} busy={busy} />
          )}
        </aside>
      </div>
    </div>
  );
}

function SupplyTransfer({ me, land, cities, act, busy }: Pick<Props, 'cities' | 'act' | 'busy'> & { me: Me; land: Land }) {
  const { t, cityName, error } = useI18n();
  const otherLands = me.lands.filter((l) => l.id !== land.id);
  const [targetId, setTargetId] = useState(otherLands[0]?.id ?? '');
  const [amounts, setAmounts] = useState({ wood: 0, iron: 0, food: 0 });
  const [feedback, setFeedback] = useFeedback();
  const target = otherLands.find((l) => l.id === targetId);
  const valid = target && LAND_RESOURCES.every((r) => Number.isInteger(amounts[r]) && amounts[r] >= 0
    && amounts[r] <= land[r] && amounts[r] + target[r] <= target.capacity)
    && LAND_RESOURCES.some((r) => amounts[r] > 0);
  return (
    <section className="supply-panel">
      <h2 className="section-label">{t('supply.title')}</h2>
      <p className="hint">{t('supply.hint')}</p>
      <form className="supply-form" onSubmit={async (event) => {
        event.preventDefault();
        if (!valid || busy) return;
        const result = await act(() => api.transfer(land.id, targetId, amounts));
        setFeedback(result.ok ? { kind: 'ok', text: t('supply.sent') } : { kind: 'error', text: error(result.error) });
        if (result.ok) setAmounts({ wood: 0, iron: 0, food: 0 });
      }}>
        <label>{t('supply.to')}<select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
          {otherLands.map((l) => <option key={l.id} value={l.id}>{cityName(cities.get(l.cityId))}</option>)}
        </select></label>
        {LAND_RESOURCES.map((r) => <label key={r}>{t(resourceLabelKey(r))}<input type="number" min="0" step="1"
          max={Math.max(0, Math.floor(Math.min(land[r], (target?.capacity ?? 0) - (target?.[r] ?? 0))))}
          value={amounts[r]} onChange={(e) => setAmounts((old) => ({ ...old, [r]: Number(e.target.value) }))} /></label>)}
        <button className="btn btn--primary" disabled={busy || !valid}>{t('supply.send')}</button>
      </form>
      <FeedbackLine feedback={feedback} />
    </section>
  );
}

function LandSummary({ land }: { land: Land }) {
  const { t, num, rate, td } = useI18n();
  const reserves = land.soldiers.filter((s) => s.count > 0);
  return (
    <div className="land-summary">
      <section>
        <h2 className="section-label">{t('lands.storage')}</h2>
        <ul className="meters">
          {LAND_RESOURCES.map((k) => {
            const pct = land.capacity > 0 ? Math.min(100, (land[k] / land.capacity) * 100) : 0;
            return (
              <li key={k}>
                <ResourceIcon kind={k} size={16} />
                <span className="meters__label">{t(resourceLabelKey(k))}</span>
                <span className="meter" role="meter" aria-valuemin={0} aria-valuemax={land.capacity} aria-valuenow={Math.floor(land[k])} aria-label={t(resourceLabelKey(k))}>
                  <span style={{ width: `${pct}%` }} className={pct >= 98 ? 'is-full' : undefined} />
                </span>
                <span className="meters__value num">{t('res.ofCapacity', { value: num(land[k]), cap: num(land.capacity) })}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h2 className="section-label">{t('lands.production')}</h2>
        <ul className="rates">
          {RESOURCE_KEYS.map((k) => (
            <li key={k}>
              <ResourceIcon kind={k} size={16} />
              <span>{t(resourceLabelKey(k))}</span>
              <span className="num">+{rate(land.production[k])}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="section-label">{t('lands.reserves')}</h2>
        {reserves.length === 0 ? (
          <p className="hint">{t('lands.noReserves')}</p>
        ) : (
          <ul className="reserve-mini">
            {reserves.map((s) => (
              <li key={`${s.type}-${s.tier}`} title={`${td(`unit.${s.type}.${s.tier}`)} · ${t('unit.tier', { tier: s.tier })}`}>
                <UnitIcon type={s.type} tier={s.tier} size={26} />
                <span className="num">{num(s.count)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function useEffectText(catalog: Catalog) {
  const { t, td, rate, num } = useI18n();
  return (def: CatalogBuilding, level: number, multiplier: number): string => {
    if (def.resource) {
      const res = t(resourceLabelKey(def.resource));
      if (level === 0) return t('slot.produces', { resource: res, rate: rate(productionPerHour(def, 1, multiplier)) });
      if (level >= def.maxLevel) return t('slot.produces', { resource: res, rate: rate(productionPerHour(def, level, multiplier)) });
      return t('slot.producesNext', {
        resource: res,
        cur: rate(productionPerHour(def, level, multiplier)),
        next: rate(productionPerHour(def, level + 1, multiplier)),
      });
    }
    if (def.type === 'WAREHOUSE') {
      if (level === 0) return t('slot.storage', { value: num(catalog.warehouseCapacityPerLevel) });
      if (level >= def.maxLevel) return t('slot.storage', { value: num(catalog.warehouseCapacityPerLevel) });
      return t('slot.storageNow', { cur: num(catalog.warehouseCapacityPerLevel * level), next: num(catalog.warehouseCapacityPerLevel * (level + 1)) });
    }
    const unit = catalog.units.find((u) => u.building === def.type);
    if (unit) {
      const maxTier = Math.max(...catalog.units.filter((u) => u.building === def.type).map((u) => u.tier));
      if (level === 0) return t('slot.trainsFirst', { unit: td(`unit.${unit.type}`) });
      return t('slot.trains', { unit: td(`unit.${unit.type}`), tier: Math.min(maxTier, level) });
    }
    return '';
  };
}

function SlotInspector({ me, land, slot, catalog, multiplier, act, busy }: { me: Me; land: Land; slot: number; catalog: Catalog; multiplier: number; act: Props['act']; busy: boolean }) {
  const { t, td, error } = useI18n();
  const [feedback, setFeedback] = useFeedback();
  const effectText = useEffectText(catalog);
  const building = land.buildings.find((b) => b.slot === slot);
  const available = availableFor(me, land);
  const r = Math.floor(slot / 4) + 1;
  const c = (slot % 4) + 1;

  const run = async (type: string, targetLevel: number) => {
    const result = await act(() => api.build(land.id, slot, type));
    if (result.ok) {
      const updated = result.me.lands.find((l) => l.id === land.id)?.buildings.find((b) => b.slot === slot);
      setFeedback({ kind: 'ok', text: t('slot.built', { building: td(`building.${type}`), level: updated?.level ?? targetLevel }) });
    } else {
      setFeedback({ kind: 'error', text: error(result.error) });
    }
  };

  const header = (
    <header className="slot-head">
      <span className="section-label">
        {t('lands.plot', { n: slot + 1 })} · {t('lands.plotPos', { r, c })}
      </span>
    </header>
  );

  if (building) {
    const def = catalog.buildings.find((b) => b.type === building.type);
    const maxed = !!def && building.level >= def.maxLevel;
    const cost = def && !maxed ? buildCost(def, building.level + 1) : null;
    const missing = cost ? shortfall(cost, available) : null;
    return (
      <div className="slot-inspector">
        {header}
        <div className="slot-hero">
          <BuildingThumb type={building.type} level={building.level} size={120} />
          <div>
            <h2>{td(`building.${building.type}`)}</h2>
            <p className="slot-level">{t('slot.level', { level: building.level, max: def?.maxLevel ?? '?' })}</p>
            {def && <div className="level-pips" aria-hidden="true">{Array.from({ length: def.maxLevel }, (_, i) => <span key={i} className={i < building.level ? 'on' : ''} />)}</div>}
          </div>
        </div>
        {def && <p className="effect">{effectText(def, building.level, multiplier)}</p>}
        {maxed ? (
          <p className="hint">{t('slot.maxed')}</p>
        ) : (
          cost &&
          def && (
            <div className="upgrade-box">
              <span className="section-label">{t('slot.cost')}</span>
              <CostList cost={cost} available={available} />
              <MissingText cost={cost} available={available} />
              <button type="button" className="btn btn--primary btn--block" disabled={busy || !!missing} onClick={() => run(building.type, building.level + 1)}>
                {t('slot.upgrade', { level: building.level + 1 })}
              </button>
            </div>
          )
        )}
        <FeedbackLine feedback={feedback} onDismiss={() => setFeedback(null)} />
      </div>
    );
  }

  return (
    <div className="slot-inspector">
      {header}
      <h2 className="slot-title">{t('slot.choose')}</h2>
      <FeedbackLine feedback={feedback} onDismiss={() => setFeedback(null)} />
      <ul className="build-list">
        {catalog.buildings.map((def) => {
          const cost = buildCost(def, 1);
          const missing = shortfall(cost, available);
          return (
            <li key={def.type} className={`build-option${missing ? ' is-unaffordable' : ''}`}>
              <BuildingThumb type={def.type} level={1} size={64} />
              <div className="build-option__body">
                <strong>{td(`building.${def.type}`)}</strong>
                <span className="build-option__effect">{effectText(def, 0, multiplier)}</span>
                <CostList cost={cost} available={available} compact />
              </div>
              <button
                type="button"
                className="btn btn--primary btn--small"
                disabled={busy || !!missing}
                onClick={() => run(def.type, 1)}
                aria-label={`${t('slot.build')} ${td(`building.${def.type}`)}`}
                title={missing ? t('slot.missing', { list: Object.keys(missing).map((k) => t(resourceLabelKey(k))).join(t('common.and')) }) : undefined}
              >
                {t('slot.build')}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
