import { useState } from 'react';
import { api, UNIT_TIERS, UNIT_TYPES, type Catalog, type CatalogRules, type CatalogUnit, type City, type Job, type Land, type Me } from '../api';
import { useI18n } from '../i18n';
import { UiIcon, UnitIcon } from '../art/icons';
import { availableFor, canTrainTier, highestLevel, maxAffordable, shortfall, trainCost } from '../economy';
import { CostList, EmptyState, FeedbackLine, LandPicker, Loading, MissingText, useFeedback, useNow } from './common';
import { estimatedTrainSeconds, JobTimer, jobsOf, secondsLeft, trainingQueue, useDueNotifier } from './EconomyJobs';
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
  /** Called when a training countdown reaches zero so the parent can re-read /api/me. */
  onJobDue?: () => void;
}

export function BarracksView({ me, catalog, cities, land, onSelectLand, act, busy, onOpenWorld, onJobDue }: Props) {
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
  const jobs = jobsOf(me);
  const queuedOf = (type: string, tier: number) =>
    jobs.filter((j) => j.kind === 'TRAIN' && j.landId === land.id && j.type === type && j.tier === tier).reduce((sum, j) => sum + (j.count ?? 0), 0);
  const selected = unitFor(pick.type, pick.tier);
  const catalogTiers = [...new Set(catalog.units.map((u) => u.tier))].sort((a, b) => a - b);
  const tiers: readonly number[] = catalogTiers.length > 0 ? catalogTiers : UNIT_TIERS;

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
            {tiers.map((tier) => (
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
                {tiers.map((tier) => {
                  const unit = unitFor(type, tier);
                  const unlocked = !!unit && canTrainTier(land, unit);
                  const active = pick.type === type && pick.tier === tier;
                  const count = reserveOf(type, tier);
                  const queued = queuedOf(type, tier);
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
                      {queued > 0 && <span className="unit-cell__meta unit-cell__queued num">{t('barracks.inTraining', { count: num(queued) })}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <aside className="inspector inspector--train">
          {selected ? (
            <TrainPanel key={`${land.id}-${selected.type}-${selected.tier}`} me={me} land={land} unit={selected} act={act} busy={busy} reserve={reserveOf(selected.type, selected.tier)} rules={(catalog as Partial<Catalog>).rules ?? null} jobs={jobs} onJobDue={onJobDue} />
          ) : (
            <p className="inspector__prompt">{t('barracks.selectUnit')}</p>
          )}
        </aside>
      </div>
    </div>
  );
}

function TrainPanel({ me, land, unit, act, busy, reserve, rules, jobs, onJobDue }: { me: Me; land: Land; unit: CatalogUnit; act: Props['act']; busy: boolean; reserve: number; rules: CatalogRules | null; jobs: Job[]; onJobDue?: () => void }) {
  const { t, td, num, error, duration } = useI18n();
  const now = useNow();
  const queue = trainingQueue(jobs, land.id, unit.type);
  useDueNotifier(queue, now, onJobDue);
  const queueLeft = queue.reduce((max, j) => Math.max(max, secondsLeft(j, now)), 0);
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
    if (result.ok) {
      const batch = trainingQueue(jobsOf(result.me), land.id, unit.type).filter((j) => j.tier === unit.tier && j.count === count).pop();
      setFeedback({
        kind: 'ok',
        text: batch
          ? t('barracks.queued', { count: num(count), unit: td(`unit.${unit.type}.${unit.tier}`), time: duration(secondsLeft(batch, Date.now())) })
          : t('barracks.trained', { count: num(count), unit: td(`unit.${unit.type}.${unit.tier}`) }),
      });
    } else setFeedback({ kind: 'error', text: error(result.error) });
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
          {rules && validCount && (
            <p className="hint">
              {t('barracks.duration', { time: duration(estimatedTrainSeconds(rules, count)) })}
              {queueLeft > 0 && ` ${t('barracks.afterQueue', { unit: td(`unit.${unit.type}`), time: duration(queueLeft) })}`}
            </p>
          )}
          <button type="button" className="btn btn--primary btn--block" disabled={busy || !validCount || !!missing} onClick={train}>
            {t('barracks.train')} {validCount ? num(count) : ''}
          </button>
        </>
      )}
      <FeedbackLine feedback={feedback} onDismiss={() => setFeedback(null)} />
      {queue.length > 0 && (
        <section className="train-queue" aria-label={t('barracks.queueTitle', { unit: td(`unit.${unit.type}`) })}>
          <span className="section-label">{t('barracks.queueTitle', { unit: td(`unit.${unit.type}`) })}</span>
          <ol className="job-list">
            {queue.map((job) => (
              <li key={job.id} className="job job--train">
                <span className="job__icon" aria-hidden="true"><UnitIcon type={job.type ?? unit.type} tier={job.tier ?? 1} size={30} /></span>
                <div className="job__body">
                  <strong>{t('jobs.train', { count: num(job.count ?? 0), unit: td(`unit.${job.type}.${job.tier}`) })}</strong>
                  <JobTimer job={job} now={now} />
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
      <p className="hint">{t('barracks.timedNote')}</p>
    </div>
  );
}
