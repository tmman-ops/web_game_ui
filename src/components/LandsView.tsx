import { useEffect, useMemo, useState } from 'react';
import { api, request, LAND_RESOURCES, RESOURCE_KEYS, type Catalog, type CatalogBuilding, type CatalogRules, type City, type Job, type Land, type Me, type Route } from '../api';
import { useI18n } from '../i18n';
import { BuildingThumb } from '../art/buildings';
import { ResourceIcon, UnitIcon } from '../art/icons';
import { availableFor, buildCost, militaryMaxLevel, productionPerHour, shortfall, TECHNOLOGY } from '../economy';
import { multiplierPercent } from '../theme';
import { CostList, EmptyState, FeedbackLine, LandPicker, Loading, MissingText, resourceLabelKey, useFeedback, useNow } from './common';
import { COLS, LandBoard } from './LandBoard';
import { BarracksView } from './BarracksView';
import {
  buildJobFor,
  estimatedBuildSeconds,
  JobTimer,
  jobsOf,
  LandJobs,
  routeHops,
  secondsLeft,
  supplyTotal,
  transferFee,
  transferSeconds,
  type Supplies,
} from './EconomyJobs';
import type { ActionResult } from '../useGame';

interface Props {
  me: Me | null;
  catalog: Catalog | null;
  cities: Map<string, City>;
  land: Land | null;
  hidePicker?: boolean;
  onSelectLand: (id: string) => void;
  act: (command: () => Promise<Me>) => Promise<ActionResult>;
  busy: boolean;
  onOpenWorld: () => void;
  /** World routes, used to quote transfer travel time (shortest hop count). */
  routes?: Route[];
  /** Called when a job countdown reaches zero so the parent can re-read /api/me. */
  onJobDue?: () => void;
}

/** Rules may be absent while an older server is still deployed. */
function rulesOf(catalog: Catalog): CatalogRules | null {
  return (catalog as Partial<Catalog>).rules ?? null;
}

export function LandsView({ me, catalog, cities, land, onSelectLand, act, busy, onOpenWorld, routes, onJobDue, hidePicker }: Props) {
  const { t, cityName, locale } = useI18n();
  const [slot, setSlot] = useState<number | null>(null);
  const [trainingType, setTrainingType] = useState<string | null>(null);
  const [abandonError,setAbandonError]=useState('');
  const jobs = jobsOf(me);
  const pending = useMemo(() => {
    const map = new Map<number, number>();
    for (const j of jobs) if (j.kind === 'BUILD' && j.landId === land?.id && j.slot !== null) map.set(j.slot, j.targetLevel ?? 1);
    return map;
  }, [jobs, land?.id]);

  useEffect(() => {
    setSlot(null);
    setTrainingType(null);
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
            <span className="page__sub-note">{t('alpha.timed')}</span>
          </p>
        </div>
        {!hidePicker && <LandPicker lands={me.lands} cities={cities} selectedId={land.id} onSelect={onSelectLand} max={catalog.maxLands} />}
      </div>
        <section><button className="btn" disabled={busy||land.soldiers.some(s=>s.count>0)||jobs.some(j=>j.landId===land.id||j.targetLandId===land.id)} onClick={async()=>{
          if(!window.confirm(locale==='en'?'Abandon this land permanently? All buildings and stored resources will be lost.':'永久放棄此領地？所有建築及庫存資源將會消失。'))return;
          const result=await act(()=>request<Me>('POST',`/api/lands/${land.id}/abandon`));
          if(!result.ok)setAbandonError(locale==='en'?'Unable to abandon this land. Check soldiers, jobs and battles.':'無法放棄領地，請檢查預備兵、工作及戰鬥狀態。');
        }}>{locale==='en'?'Abandon land':'放棄領地'}</button>{abandonError&&<p role="alert">{abandonError}</p>}</section>
      <div className="lands-layout">
        <div className="lands-main">
          <div className="board-frame">
            <LandBoard land={land} cityLabel={cityName(city)} selectedSlot={slot} onSelect={slot => {
              setSlot(slot);
              const building = land.buildings.find(b => b.slot === slot);
              const unit = catalog.units.find(u => u.building === building?.type);
              if (unit) setTrainingType(unit.type);
              else if (building?.type === TECHNOLOGY) setTrainingType('');
            }} pending={pending} />
          </div>
          <LandSummary land={land} />
          <JobsSection me={me} landId={land.id} cities={cities} onDue={onJobDue} />
          {me.lands.length > 1 && <SupplyTransfer key={land.id} me={me} land={land} catalog={catalog} cities={cities} routes={routes} act={act} busy={busy} />}
        </div>
        <aside className="inspector inspector--slot">
          {slot === null ? (
            <p className="inspector__prompt">{t('slot.select')}</p>
          ) : (
            <SlotInspector key={`${land.id}-${slot}`} me={me} land={land} slot={slot} catalog={catalog} multiplier={multiplier} act={act} busy={busy} jobs={jobs} />
          )}
        </aside>
      </div>
      {trainingType !== null && <dialog className="city-work-dialog" aria-label={locale === 'en' ? 'City training' : '城內練兵'} ref={el => { if (el && !el.open) el.showModal(); }} onCancel={() => setTrainingType(null)}>
        <button className="btn" onClick={() => setTrainingType(null)}>{locale === 'en' ? 'Close · Building upgrades' : '關閉 · 升級建築'}</button>
        <BarracksView key={`${land.id}-${trainingType}`} me={me} catalog={catalog} cities={cities} land={land} trainingType={trainingType || undefined} onSelectLand={onSelectLand} act={act} busy={busy} onOpenWorld={onOpenWorld} onOpenLands={() => setTrainingType(null)} onJobDue={onJobDue} hidePicker />
      </dialog>}
    </div>
  );
}

function JobsSection({ me, landId, cities, onDue }: { me: Me; landId: string; cities: Map<string, City>; onDue?: () => void }) {
  const now = useNow();
  return <LandJobs me={me} landId={landId} cities={cities} now={now} onDue={onDue} />;
}

function SupplyTransfer({ me, land, catalog, cities, routes, act, busy }: Pick<Props, 'cities' | 'act' | 'busy' | 'routes'> & { me: Me; land: Land; catalog: Catalog }) {
  const { t, num, cityName, duration, error } = useI18n();
  const otherLands = me.lands.filter((l) => l.id !== land.id);
  const [targetId, setTargetId] = useState(otherLands[0]?.id ?? '');
  const [raw, setRaw] = useState<Record<keyof Supplies, string>>({ wood: '0', iron: '0', food: '0' });
  const [confirming, setConfirming] = useState(false);
  const [feedback, setFeedback] = useFeedback();
  const rules = rulesOf(catalog);
  const target = otherLands.find((l) => l.id === targetId);
  const amounts: Supplies = { wood: Number(raw.wood), iron: Number(raw.iron), food: Number(raw.food) };
  const wholeAmounts = LAND_RESOURCES.every((r) => raw[r].trim() !== '' && Number.isInteger(amounts[r]) && amounts[r] >= 0);
  const overSource = LAND_RESOURCES.filter((r) => wholeAmounts && amounts[r] > Math.floor(land[r] + 1e-9));
  const total = wholeAmounts ? supplyTotal(amounts) : 0;
  const fee = rules && wholeAmounts ? transferFee(rules, amounts) : null;
  const hops = routes && target ? routeHops(routes, land.cityId, target.cityId) : undefined;
  const seconds = rules && typeof hops === 'number' ? transferSeconds(rules, hops) : null;
  const shortMoney = fee !== null && fee > me.player.money + 1e-9;
  const overflow = target && wholeAmounts ? LAND_RESOURCES.some((r) => amounts[r] + target[r] > target.capacity) : false;
  const valid = !!target && wholeAmounts && total > 0 && overSource.length === 0 && fee !== null && !shortMoney && hops !== null;

  const edit = (update: () => void) => {
    update();
    setConfirming(false);
  };

  return (
    <section className="supply-panel">
      <h2 className="section-label">{t('supply.title')}</h2>
      <p className="hint">{t('supply.hint')}</p>
      <form className="supply-form" onSubmit={async (event) => {
        event.preventDefault();
        if (!valid || busy) return;
        if (!confirming) {
          setConfirming(true);
          return;
        }
        const result = await act(() => api.transfer(land.id, targetId, amounts));
        setConfirming(false);
        if (result.ok) {
          const job = jobsOf(result.me).find((j) => j.kind === 'TRANSFER' && j.landId === land.id && j.targetLandId === targetId);
          setFeedback({ kind: 'ok', text: job ? t('supply.queued', { time: duration(secondsLeft(job, Date.now())) }) : t('supply.sentConfirmed') });
          setRaw({ wood: '0', iron: '0', food: '0' });
        } else {
          setFeedback({ kind: 'error', text: error(result.error) });
        }
      }}>
        <label>{t('supply.to')}<select value={targetId} onChange={(e) => edit(() => setTargetId(e.target.value))}>
          {otherLands.map((l) => <option key={l.id} value={l.id}>{cityName(cities.get(l.cityId))}</option>)}
        </select></label>
        {LAND_RESOURCES.map((r) => <label key={r}>{t(resourceLabelKey(r))}<input type="number" min="0" step="1" inputMode="numeric"
          max={Math.max(0, Math.floor(land[r]))} aria-invalid={overSource.includes(r)}
          value={raw[r]} onChange={(e) => { const v = e.target.value; edit(() => setRaw((old) => ({ ...old, [r]: v }))); }} /></label>)}
        <button className="btn btn--primary" disabled={busy || !valid}>{confirming ? t('supply.confirm', { fee: num(fee ?? 0) }) : t('supply.review')}</button>
      </form>
      <div className={`transfer-quote${confirming ? ' is-confirming' : ''}`} aria-live="polite">
        <div className="transfer-quote__row">
          <span>{t('supply.fee')}</span>
          <strong className={`num${shortMoney ? ' is-short' : ''}`}>
            {fee === null ? '—' : t('supply.feeValue', { fee: num(fee), total: num(total), rate: rules?.transferMoneyPerResource ?? '?' })}
          </strong>
        </div>
        <div className="transfer-quote__row">
          <span>{t('supply.time')}</span>
          <strong className="num">
            {seconds !== null && typeof hops === 'number'
              ? t('supply.timeValue', { time: duration(seconds), hops })
              : hops === null
                ? t('supply.noRoute')
                : t('supply.timeServer')}
          </strong>
        </div>
        {shortMoney && <p className="hint hint--warn">{t('supply.noMoney', { fee: num(fee ?? 0), money: num(me.player.money) })}</p>}
        {overSource.length > 0 && <p className="hint hint--warn">{t('supply.overSource')}</p>}
        {!wholeAmounts && <p className="hint hint--warn">{t('supply.wholeNumbers')}</p>}
        {overflow && <p className="hint">{t('supply.mayWait')}</p>}
        {confirming && <p className="hint">{t('supply.confirmHint')} <button type="button" className="link-btn" onClick={() => setConfirming(false)}>{t('supply.cancel')}</button></p>}
      </div>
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
      // Barracks level only speeds training up; tiers 3+ additionally need the maximum level.
      const required = militaryMaxLevel(rulesOf(catalog));
      if (level === 0) return t('slot.trainsFirst', { unit: td(`unit.${unit.type}`), max: required });
      if (level >= def.maxLevel) return t('slot.trainsMax', { unit: td(`unit.${unit.type}`), cur: level, max: required });
      return t('slot.trains', { unit: td(`unit.${unit.type}`), cur: level, next: level + 1, max: required });
    }
    if (def.type === TECHNOLOGY) {
      if (level === 0) return t('slot.researchFirst');
      if (level >= def.maxLevel) return t('slot.researchMax', { cur: level });
      return t('slot.research', { cur: level, next: level + 1 });
    }
    return '';
  };
}

function SlotInspector({ me, land, slot, catalog, multiplier, act, busy, jobs }: { me: Me; land: Land; slot: number; catalog: Catalog; multiplier: number; act: Props['act']; busy: boolean; jobs: Job[] }) {
  const { t, td, error, duration } = useI18n();
  const now = useNow();
  const [feedback, setFeedback] = useFeedback();
  const effectText = useEffectText(catalog);
  const rules = rulesOf(catalog);
  const building = land.buildings.find((b) => b.slot === slot);
  const job = buildJobFor(jobs, land.id, slot);
  const available = availableFor(me, land);
  const r = Math.floor(slot / COLS) + 1;
  const c = (slot % COLS) + 1;
  const activePlots = jobs.filter((j) => j.kind === 'BUILD' && j.landId === land.id).length;
  const eta = (level: number) => (rules ? t('slot.duration', { time: duration(estimatedBuildSeconds(rules, level)) }) : null);

  const run = async (type: string, targetLevel: number) => {
    const result = await act(() => api.build(land.id, slot, type));
    if (result.ok) {
      const queued = buildJobFor(jobsOf(result.me), land.id, slot);
      if (queued) {
        setFeedback({
          kind: 'ok',
          text: t('slot.queued', { building: td(`building.${type}`), level: queued.targetLevel ?? targetLevel, time: duration(secondsLeft(queued, Date.now())) }),
        });
      } else {
        // The server reported the build as already complete (no job returned).
        const updated = result.me.lands.find((l) => l.id === land.id)?.buildings.find((b) => b.slot === slot);
        setFeedback({ kind: 'ok', text: updated ? t('slot.built', { building: td(`building.${type}`), level: updated.level }) : t('slot.sent') });
      }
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

  const jobBox = job && (
    <div className="upgrade-box upgrade-box--queued">
      <span className="section-label">{t('slot.inProgress')}</span>
      <strong>{t((job.targetLevel ?? 1) <= 1 && !building ? 'jobs.build' : 'jobs.upgrade', { building: td(`building.${job.type ?? building?.type}`), level: job.targetLevel ?? '?' })}</strong>
      <JobTimer job={job} now={now} />
      <p className="hint">{t('slot.queuedNote')}</p>
    </div>
  );

  const concurrency = <p className="hint">{t('slot.concurrency', { count: activePlots })}</p>;

  if (building) {
    const def = catalog.buildings.find((b) => b.type === building.type);
    const maxed = !!def && building.level >= def.maxLevel;
    const cost = def && !maxed ? buildCost(def, building.level + 1) : null;
    const missing = cost ? shortfall(cost, available) : null;
    const queuedLevel = job?.targetLevel ?? null;
    return (
      <div className="slot-inspector">
        {header}
        <div className="slot-hero">
          <BuildingThumb type={building.type} level={building.level} size={120} />
          <div>
            <h2>{td(`building.${building.type}`)}</h2>
            <p className="slot-level">{t('slot.level', { level: building.level, max: def?.maxLevel ?? '?' })}</p>
            {queuedLevel !== null && <p className="slot-level slot-level--queued">{t('lands.queuedTo', { level: queuedLevel })}</p>}
            {def && (
              <div className="level-pips" aria-hidden="true">
                {Array.from({ length: def.maxLevel }, (_, i) => (
                  <span key={i} className={i < building.level ? 'on' : queuedLevel !== null && i < queuedLevel ? 'queued' : ''} />
                ))}
              </div>
            )}
          </div>
        </div>
        {def && <p className="effect">{effectText(def, building.level, multiplier)}</p>}
        {jobBox ? (
          jobBox
        ) : maxed ? (
          <p className="hint">{t('slot.maxed')}</p>
        ) : (
          cost &&
          def && (
            <div className="upgrade-box">
              <span className="section-label">{t('slot.cost')}</span>
              <CostList cost={cost} available={available} />
              <MissingText cost={cost} available={available} />
              {eta(building.level + 1) && <p className="hint">{eta(building.level + 1)}</p>}
              <button type="button" className="btn btn--primary btn--block" disabled={busy || !!missing} onClick={() => run(building.type, building.level + 1)}>
                {t('slot.upgrade', { level: building.level + 1 })}
              </button>
            </div>
          )
        )}
        {concurrency}
        <FeedbackLine feedback={feedback} onDismiss={() => setFeedback(null)} />
      </div>
    );
  }

  if (jobBox) {
    return (
      <div className="slot-inspector">
        {header}
        <div className="slot-hero">
          <BuildingThumb type={job?.type ?? ''} level={1} size={120} />
          <div>
            <h2>{td(`building.${job?.type}`)}</h2>
            <p className="slot-level slot-level--queued">{t('slot.underConstruction')}</p>
          </div>
        </div>
        {jobBox}
        {concurrency}
        <FeedbackLine feedback={feedback} onDismiss={() => setFeedback(null)} />
      </div>
    );
  }

  return (
    <div className="slot-inspector">
      {header}
      <h2 className="slot-title">{t('slot.choose')}</h2>
      {concurrency}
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
                <span className="build-option__effect">{t('slot.maxLevel', { max: def.maxLevel })}{eta(1) ? ` · ${eta(1)}` : ''}</span>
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
