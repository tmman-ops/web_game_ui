import { useState } from 'react';
import { api, UNIT_TIERS, UNIT_TYPES, type Catalog, type CatalogUnit, type City, type Land, type Me } from '../api';
import { useI18n } from '../i18n';
import { UiIcon, UnitIcon } from '../art/icons';
import { availableFor, canTrainTier, highestLevel, maxAffordable, shortfall, trainCost } from '../economy';
import { CostList, EmptyState, FeedbackLine, LandPicker, Loading, MissingText, useFeedback } from './common';
import type { ActionResult } from '../useGame';

const MAX_COUNT = 1000;
const COUNTERS: Record<string, string> = { INFANTRY: 'ARCHER', CAVALRY: 'INFANTRY', ARCHER: 'CAVALRY' };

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

export function BarracksView({ me, catalog, cities, land, onSelectLand, act, busy, onOpenWorld }: Props) {
  const { t, td, num } = useI18n();
  const [pick, setPick] = useState<{ type: string; tier: number }>({ type: 'INFANTRY', tier: 1 });

  if (!me || !catalog) return <div className="page"><Loading label={t('common.loading')} /></div>;
  if (!land) {
    return (
      <div className="page">
        <h1 className="page__title">{t('barracks.title')}</h1>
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

  const unitFor = (type: string, tier: number) => catalog.units.find((u) => u.type === type && u.tier === tier);
  const reserveOf = (type: string, tier: number) => land.soldiers.find((s) => s.type === type && s.tier === tier)?.count ?? 0;
  const selected = unitFor(pick.type, pick.tier);

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1 className="page__title">{t('barracks.title')}</h1>
          <p className="page__sub">
            <span className="page__sub-note">{t('alpha.reserve')}</span>
          </p>
        </div>
        <LandPicker lands={me.lands} cities={cities} selectedId={land.id} onSelect={onSelectLand} max={null} />
      </div>
      <div className="barracks-layout">
        <div className="unit-matrix" role="grid" aria-label={t('barracks.title')}>
          <div className="unit-matrix__row unit-matrix__row--head" role="row">
            <span role="columnheader" />
            {UNIT_TIERS.map((tier) => (
              <span key={tier} role="columnheader" className="unit-matrix__tier">
                {t('unit.tier', { tier })}
              </span>
            ))}
          </div>
          {UNIT_TYPES.map((type) => {
            const building = unitFor(type, 1)?.building ?? '';
            const level = building ? highestLevel(land, building) : 0;
            return (
              <div key={type} className="unit-matrix__row" role="row">
                <div className="unit-matrix__type" role="rowheader">
                  <strong>{td(`unit.${type}`)}</strong>
                  <span>
                    {td(`building.${building}`)} · {level > 0 ? t('lands.lv', { level }) : '—'}
                  </span>
                </div>
                {UNIT_TIERS.map((tier) => {
                  const unit = unitFor(type, tier);
                  const unlocked = !!unit && canTrainTier(land, unit);
                  const active = pick.type === type && pick.tier === tier;
                  const count = reserveOf(type, tier);
                  return (
                    <button
                      key={tier}
                      type="button"
                      role="gridcell"
                      aria-selected={active}
                      className={`unit-cell${active ? ' is-active' : ''}${unlocked ? '' : ' is-locked'}`}
                      onClick={() => setPick({ type, tier })}
                      disabled={!unit}
                    >
                      <UnitIcon type={type} tier={tier} size={44} />
                      <span className="unit-cell__name">{td(`unit.${type}.${tier}`)}</span>
                      {unlocked ? (
                        <span className="unit-cell__meta num">{t('barracks.inReserve', { count: num(count) })}</span>
                      ) : (
                        <span className="unit-cell__meta unit-cell__meta--locked">
                          <UiIcon kind="lock" size={11} /> {t('barracks.locked', { building: td(`building.${building}`), tier })}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <aside className="inspector inspector--train">
          {selected ? (
            <TrainPanel key={`${land.id}-${selected.type}-${selected.tier}`} me={me} land={land} unit={selected} act={act} busy={busy} reserve={reserveOf(selected.type, selected.tier)} />
          ) : (
            <p className="inspector__prompt">{t('barracks.selectUnit')}</p>
          )}
        </aside>
      </div>
    </div>
  );
}

function TrainPanel({ me, land, unit, act, busy, reserve }: { me: Me; land: Land; unit: CatalogUnit; act: Props['act']; busy: boolean; reserve: number }) {
  const { t, td, num, error } = useI18n();
  const [raw, setRaw] = useState('10');
  const [feedback, setFeedback] = useFeedback();
  const available = availableFor(me, land);
  const count = Number(raw);
  const validCount = Number.isInteger(count) && count >= 1 && count <= MAX_COUNT;
  const unlocked = canTrainTier(land, unit);
  const current = highestLevel(land, unit.building);
  const total = trainCost(unit, validCount ? count : 0);
  const missing = validCount ? shortfall(total, available) : null;
  const maxCount = maxAffordable(unit.cost, available, MAX_COUNT);

  const train = async () => {
    const result = await act(() => api.train(land.id, unit.type, unit.tier, count));
    if (result.ok) setFeedback({ kind: 'ok', text: t('barracks.trained', { count: num(count), unit: td(`unit.${unit.type}.${unit.tier}`) }) });
    else setFeedback({ kind: 'error', text: error(result.error) });
  };

  return (
    <div className="train-panel">
      <div className="train-panel__hero">
        <UnitIcon type={unit.type} tier={unit.tier} size={84} title={td(`unit.${unit.type}.${unit.tier}`)} />
        <div>
          <span className="section-label">
            {td(`unit.${unit.type}`)} · {t('unit.tier', { tier: unit.tier })}
          </span>
          <h2>{td(`unit.${unit.type}.${unit.tier}`)}</h2>
          <p className="train-panel__stats">
            <span>{t('barracks.movement', { value: unit.movement })}</span>
            <span>{t('barracks.range', { value: unit.range })}</span>
          </p>
          {COUNTERS[unit.type] && <p className="hint">{t('barracks.counters', { unit: td(`unit.${COUNTERS[unit.type]}`) })}</p>}
        </div>
      </div>
      <p className="train-panel__reserve num">{t('barracks.inReserve', { count: num(reserve) })}</p>
      <div className="train-panel__row">
        <span className="section-label">{t('barracks.perSoldier')}</span>
        <CostList cost={unit.cost} compact />
      </div>
      {!unlocked ? (
        <p className="hint hint--warn">
          <UiIcon kind="lock" size={13} /> {t('barracks.lockedNow', { building: td(`building.${unit.building}`), tier: unit.tier, current })}
        </p>
      ) : (
        <>
          <label className="field">
            <span className="field__label">{t('barracks.count')}</span>
            <div className="count-input">
              <input
                className="input num"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_COUNT}
                step={1}
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                aria-invalid={!validCount}
              />
              {[1, 10, 100].map((n) => (
                <button key={n} type="button" className="chip" onClick={() => setRaw(String(n))}>
                  {n}
                </button>
              ))}
              <button type="button" className="chip" onClick={() => setRaw(String(Math.max(1, maxCount)))} disabled={maxCount < 1}>
                {t('barracks.max')} {maxCount > 0 ? num(maxCount) : ''}
              </button>
            </div>
            {!validCount && <span className="field__hint is-error">{t('barracks.countInvalid')}</span>}
          </label>
          <div className="train-panel__row">
            <span className="section-label">{t('barracks.total')}</span>
            <CostList cost={total} available={available} />
          </div>
          {validCount && <MissingText cost={total} available={available} />}
          <button type="button" className="btn btn--primary btn--block" disabled={busy || !validCount || !!missing} onClick={train}>
            {t('barracks.train')} {validCount ? num(count) : ''}
          </button>
        </>
      )}
      <FeedbackLine feedback={feedback} onDismiss={() => setFeedback(null)} />
      <p className="hint">{t('alpha.instant')}</p>
    </div>
  );
}
