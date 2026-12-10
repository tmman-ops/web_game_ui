import { useState } from 'react';
import { api, UNIT_TIERS, UNIT_TYPES, type Catalog, type CatalogRules, type CatalogUnit, type City, type Job, type Land, type Me } from '../api';
import { useI18n } from '../i18n';
import { UiIcon, UnitIcon } from '../art/icons';
import { BuildingThumb } from '../art/buildings';
import {
  availableFor,
  ELITE_TIER,
  highestLevel,
  inventionSeconds,
  inventionTier,
  isInvented,
  maxAffordable,
  militaryMaxLevel,
  shortfall,
  TECHNOLOGY,
  trainCost,
  trainingBlock,
  trainingSeconds,
  trainingTimeFactor,
} from '../economy';
import { CostList, EmptyState, FeedbackLine, LandPicker, Loading, MissingText, useFeedback, useNow } from './common';
import { inventJobFor, inventJobs, JobTimer, jobsOf, secondsLeft, trainingQueue, useDueNotifier } from './EconomyJobs';
import type { ActionResult } from '../useGame';

const MAX_COUNT = 1000;
const COUNTERS: Record<string, string> = { INFANTRY: 'ARCHER', CAVALRY: 'INFANTRY', ARCHER: 'CAVALRY' };

interface Props {
  trainingType?: string;
  hidePicker?: boolean;
  me: Me | null;
  catalog: Catalog | null;
  cities: Map<string, City>;
  land: Land | null;
  onSelectLand: (id: string) => void;
  act: (command: () => Promise<Me>) => Promise<ActionResult>;
  busy: boolean;
  onOpenWorld: () => void;
  /** Opens My lands so the player can build a Technology academy. */
  onOpenLands?: () => void;
  /** Called when a training or research countdown reaches zero so the parent can re-read /api/me. */
  onJobDue?: () => void;
}

/** Rules may be absent while an older server is still deployed. */
function rulesOf(catalog: Catalog): CatalogRules | null {
  return (catalog as Partial<Catalog>).rules ?? null;
}

export function BarracksView({ me, catalog, cities, land, onSelectLand, act, busy, onOpenWorld, onOpenLands, onJobDue, trainingType, hidePicker }: Props) {
  const { t, td, num, duration, cityName } = useI18n();
  const now = useNow();
  const [pick, setPick] = useState<{ type: string; tier: number }>({ type: trainingType ?? 'INFANTRY', tier: 1 });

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

  const rules = rulesOf(catalog);
  const unitFor = (type: string, tier: number) => catalog.units.find((u) => u.type === type && u.tier === tier);
  const reserveOf = (type: string, tier: number) => land.soldiers.find((s) => s.type === type && s.tier === tier)?.count ?? 0;
  const jobs = jobsOf(me);
  const queuedOf = (type: string, tier: number) =>
    jobs.filter((j) => j.kind === 'TRAIN' && j.landId === land.id && j.type === type && j.tier === tier).reduce((sum, j) => sum + (j.count ?? 0), 0);
  const selected = unitFor(pick.type, pick.tier);
  const catalogTiers = [...new Set(catalog.units.map((u) => u.tier))].sort((a, b) => a - b);
  const tiers: readonly number[] = catalogTiers.length > 0 ? catalogTiers : UNIT_TIERS;
  const maxLevel = militaryMaxLevel(rules);

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1 className="page__title">{cityName(cities.get(land.cityId))} · {trainingType ? td(`building.${unitFor(trainingType, 1)?.building}`) : t('barracks.title')}</h1>
          <p className="page__sub">
            <span className="page__sub-note">{t('alpha.reserve')}</span>
          </p>
        </div>
        {!hidePicker && <LandPicker lands={me.lands} cities={cities} selectedId={land.id} onSelect={onSelectLand} max={null} />}
      </div>
      <ResearchStrip catalog={catalog} land={land} jobs={jobs} now={now} tiers={tiers} onOpenLands={onOpenLands} onJobDue={onJobDue} />
      <div className="barracks-layout">
        <div className="unit-matrix" role="grid" aria-label={t('barracks.title')}>
          <div className="unit-matrix__row unit-matrix__row--head" role="row">
            <span role="columnheader" />
            {tiers.map((tier) => (
              <span key={tier} role="columnheader" className="unit-matrix__tier">
                {t('unit.tier', { tier })}
                <small className="unit-matrix__factor">{t('barracks.factorShort', { factor: trainingTimeFactor(rules, tier) })}</small>
              </span>
            ))}
          </div>
          {UNIT_TYPES.filter(type => !trainingType || trainingType === type).map((type) => {
            const building = unitFor(type, 1)?.building ?? '';
            const level = building ? highestLevel(land, building) : 0;
            return (
              <div key={type} className="unit-matrix__row" role="row">
                <div className="unit-matrix__type" role="rowheader">
                  <strong>{td(`unit.${type}`)}</strong>
                  <span>
                    {td(`building.${building}`)} · {level > 0 ? t('lands.lv', { level }) : '—'}
                  </span>
                  {level > 0 && <span className="unit-matrix__speed">{t('barracks.speedShort', { level })}</span>}
                </div>
                {tiers.map((tier) => {
                  const unit = unitFor(type, tier);
                  const block = unit ? trainingBlock(land, unit, rules) : null;
                  const unlocked = !!unit && block === null;
                  const researching = inventJobFor(jobs, land.id, type, tier);
                  const active = pick.type === type && pick.tier === tier;
                  const count = reserveOf(type, tier);
                  const queued = queuedOf(type, tier);
                  let status;
                  if (unlocked) {
                    status = <span className="unit-cell__meta num">{t('barracks.inReserve', { count: num(count) })}</span>;
                  } else if (researching) {
                    status = (
                      <span className="unit-cell__meta unit-cell__meta--research num">
                        <UiIcon kind="clock" size={11} /> {t('barracks.researching', { time: duration(secondsLeft(researching, now)) })}
                      </span>
                    );
                  } else {
                    const text =
                      block === 'BARRACKS_REQUIRED'
                        ? t('barracks.needBarracks', { building: td(`building.${building}`) })
                        : block === 'BARRACKS_MAX_LEVEL_REQUIRED'
                          ? t('barracks.locked', { building: td(`building.${building}`), level: maxLevel })
                          : t('barracks.needResearch');
                    status = (
                      <span className="unit-cell__meta unit-cell__meta--locked">
                        <UiIcon kind="lock" size={11} /> {text}
                      </span>
                    );
                  }
                  return (
                    <button
                      key={tier}
                      type="button"
                      role="gridcell"
                      aria-selected={active}
                      className={`unit-cell${active ? ' is-active' : ''}${unlocked ? '' : ' is-locked'}${researching && !unlocked ? ' is-researching' : ''}`}
                      onClick={() => setPick({ type, tier })}
                      disabled={!unit}
                    >
                      <UnitIcon type={type} tier={tier} size={44} />
                      <span className="unit-cell__name">{td(`unit.${type}.${tier}`)}</span>
                      {status}
                      {tier > 1 && unit && isInvented(land, type, tier) && block !== null && (
                        <span className="unit-cell__meta unit-cell__researched">
                          <UiIcon kind="check" size={11} /> {t('barracks.researchedShort')}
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
            <TrainPanel key={`${land.id}-${selected.type}-${selected.tier}`} me={me} land={land} unit={selected} catalog={catalog} act={act} busy={busy} reserve={reserveOf(selected.type, selected.tier)} rules={rules} jobs={jobs} now={now} onJobDue={onJobDue} onOpenLands={onOpenLands} />
          ) : (
            <p className="inspector__prompt">{t('barracks.selectUnit')}</p>
          )}
        </aside>
      </div>
    </div>
  );
}

/** The land's Technology academy: level, research speed, published prices, and active research. */
function ResearchStrip({ catalog, land, jobs, now, tiers, onOpenLands, onJobDue }: { catalog: Catalog; land: Land; jobs: Job[]; now: number; tiers: readonly number[]; onOpenLands?: () => void; onJobDue?: () => void }) {
  const { t, td, duration } = useI18n();
  const techLevel = highestLevel(land, TECHNOLOGY);
  const active = inventJobs(jobs, land.id);
  useDueNotifier(active, now, onJobDue);
  const researchTiers = tiers.filter((tier) => tier > 1);
  return (
    <section className="research-strip" aria-labelledby={`research-${land.id}`}>
      <div className="research-strip__hall">
        <BuildingThumb type={TECHNOLOGY} level={Math.max(1, techLevel)} size={72} />
        <div>
          <h2 className="section-label" id={`research-${land.id}`}>{t('research.title')}</h2>
          {techLevel > 0 ? (
            <>
              <strong className="research-strip__name">{t('research.hall', { building: td(`building.${TECHNOLOGY}`), level: techLevel })}</strong>
              <p className="hint">{t('research.speed', { level: techLevel })}</p>
            </>
          ) : (
            <>
              <strong className="research-strip__name">{t('research.noHallTitle', { building: td(`building.${TECHNOLOGY}`) })}</strong>
              <p className="hint hint--warn">{t('research.noHall', { building: td(`building.${TECHNOLOGY}`) })}</p>
              {onOpenLands && (
                <button type="button" className="btn btn--small" onClick={onOpenLands}>
                  {t('research.toLands')}
                </button>
              )}
            </>
          )}
        </div>
      </div>
      <div className="research-strip__prices">
        <span className="section-label">{t('research.prices')}</span>
        {catalog.invention ? (
          <ul className="research-prices">
            {researchTiers.map((tier) => {
              const def = inventionTier(catalog, tier);
              if (!def) return null;
              const seconds = inventionSeconds(def, techLevel);
              return (
                <li key={tier}>
                  <strong>{t('unit.tier', { tier })}</strong>
                  <CostList cost={def.cost} compact />
                  <span className="num research-prices__time">
                    <UiIcon kind="clock" size={11} /> {seconds !== null ? duration(seconds) : t('research.baseTime', { time: duration(def.seconds) })}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="hint">{t('research.unpublished')}</p>
        )}
        <p className="hint">{t('research.note')}</p>
      </div>
      {active.length > 0 && (
        <div className="research-strip__active">
          <span className="section-label">{t('research.active', { count: active.length })}</span>
          <ol className="job-list">
            {active.map((job) => (
              <li key={job.id} className="job job--invent">
                <span className="job__icon" aria-hidden="true"><UnitIcon type={job.type ?? ''} tier={job.tier ?? 2} size={30} /></span>
                <div className="job__body">
                  <strong>{t('jobs.invent', { unit: td(`unit.${job.type}.${job.tier}`), tier: job.tier ?? '?' })}</strong>
                  <JobTimer job={job} now={now} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function ResearchBox({ me, land, unit, catalog, act, busy, jobs, now, onOpenLands }: { me: Me; land: Land; unit: CatalogUnit; catalog: Catalog; act: Props['act']; busy: boolean; jobs: Job[]; now: number; onOpenLands?: () => void }) {
  const { t, td, error, duration } = useI18n();
  const [feedback, setFeedback] = useFeedback();
  const name = td(`unit.${unit.type}.${unit.tier}`);
  const job = inventJobFor(jobs, land.id, unit.type, unit.tier);
  const techLevel = highestLevel(land, TECHNOLOGY);
  const def = inventionTier(catalog, unit.tier);
  const available = availableFor(me, land);
  const missing = def ? shortfall(def.cost, available) : null;
  const seconds = def ? inventionSeconds(def, techLevel) : null;

  const research = async () => {
    const result = await act(() => api.invent(land.id, unit.type, unit.tier));
    if (result.ok) {
      const queued = inventJobFor(jobsOf(result.me), land.id, unit.type, unit.tier);
      const updated = result.me.lands.find((l) => l.id === land.id);
      setFeedback({
        kind: 'ok',
        text: queued
          ? t('research.queued', { unit: name, time: duration(secondsLeft(queued, Date.now())) })
          : updated && isInvented(updated, unit.type, unit.tier)
            ? t('research.done', { unit: name })
            : t('slot.sent'),
      });
    } else setFeedback({ kind: 'error', text: error(result.error) });
  };

  return (
    <div className={`upgrade-box research-box${job ? ' upgrade-box--queued' : ''}`}>
      <span className="section-label">{t('research.boxTitle', { tier: unit.tier })}</span>
      {job ? (
        <>
          <strong>{t('jobs.invent', { unit: name, tier: unit.tier })}</strong>
          <JobTimer job={job} now={now} />
          <p className="hint">{t('research.queuedNote')}</p>
        </>
      ) : !def ? (
        <p className="hint">{t('research.unpublished')}</p>
      ) : (
        <>
          <CostList cost={def.cost} available={available} />
          <MissingText cost={def.cost} available={available} />
          {seconds !== null ? (
            <p className="hint">{t('research.time', { time: duration(seconds), base: duration(def.seconds), level: techLevel })}</p>
          ) : (
            <p className="hint hint--warn">
              {t('research.noHall', { building: td(`building.${TECHNOLOGY}`) })}{' '}
              {onOpenLands && (
                <button type="button" className="link-btn" onClick={onOpenLands}>
                  {t('research.toLands')}
                </button>
              )}
            </p>
          )}
          <button type="button" className="btn btn--primary btn--block" disabled={busy || techLevel <= 0 || !!missing} onClick={research}>
            {t('research.button', { tier: unit.tier, unit: td(`unit.${unit.type}`) })}
          </button>
        </>
      )}
      <FeedbackLine feedback={feedback} onDismiss={() => setFeedback(null)} />
    </div>
  );
}

function Requirement({ ok, children }: { ok: boolean; children: string }) {
  return (
    <li className={ok ? 'is-met' : 'is-unmet'}>
      <UiIcon kind={ok ? 'check' : 'lock'} size={12} />
      <span>{children}</span>
    </li>
  );
}

function TrainPanel({ me, land, unit, catalog, act, busy, reserve, rules, jobs, now, onJobDue, onOpenLands }: { me: Me; land: Land; unit: CatalogUnit; catalog: Catalog; act: Props['act']; busy: boolean; reserve: number; rules: CatalogRules | null; jobs: Job[]; now: number; onJobDue?: () => void; onOpenLands?: () => void }) {
  const { t, td, num, error, duration } = useI18n();
  const queue = trainingQueue(jobs, land.id, unit.type);
  useDueNotifier(queue, now, onJobDue);
  const queueLeft = queue.reduce((max, j) => Math.max(max, secondsLeft(j, now)), 0);
  const [raw, setRaw] = useState('10');
  const [feedback, setFeedback] = useFeedback();
  const available = availableFor(me, land);
  const count = Number(raw);
  const validCount = Number.isInteger(count) && count >= 1 && count <= MAX_COUNT;
  const block = trainingBlock(land, unit, rules);
  const current = highestLevel(land, unit.building);
  const maxLevel = militaryMaxLevel(rules);
  const invented = isInvented(land, unit.type, unit.tier);
  const factor = trainingTimeFactor(rules, unit.tier);
  const total = trainCost(unit, validCount ? count : 0);
  const missing = validCount ? shortfall(total, available) : null;
  const maxCount = maxAffordable(unit.cost, available, MAX_COUNT);
  const building = td(`building.${unit.building}`);
  const seconds = rules && validCount ? trainingSeconds(rules, unit.tier, count, current) : null;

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
      <p className="hint">
        {current > 0
          ? t('barracks.speed', { factor, building, level: current })
          : t('barracks.speedNone', { factor })}
      </p>
      {block !== null && (
        <>
          <ul className="requirements" aria-label={t('barracks.requirements')}>
            <Requirement ok={current > 0}>{t('barracks.reqBarracks', { building })}</Requirement>
            {unit.tier >= ELITE_TIER && <Requirement ok={current >= maxLevel}>{t('barracks.reqLevel', { building, level: maxLevel, current })}</Requirement>}
            {unit.tier > 1 && <Requirement ok={invented}>{t('barracks.reqResearch', { tier: unit.tier })}</Requirement>}
          </ul>
          <p className="hint hint--warn">
            <UiIcon kind="lock" size={13} />{' '}
            {block === 'BARRACKS_REQUIRED'
              ? t('barracks.blockBarracks', { building })
              : block === 'BARRACKS_MAX_LEVEL_REQUIRED'
                ? t('barracks.blockLevel', { tier: unit.tier, building, level: maxLevel, current })
                : t('barracks.blockResearch', { tier: unit.tier, building: td(`building.${TECHNOLOGY}`) })}
          </p>
        </>
      )}
      {unit.tier > 1 && !invented && <ResearchBox me={me} land={land} unit={unit} catalog={catalog} act={act} busy={busy} jobs={jobs} now={now} onOpenLands={onOpenLands} />}
      {block === null && (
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
          {seconds !== null && (
            <p className="hint">
              {t('barracks.duration', { time: duration(seconds) })}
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
