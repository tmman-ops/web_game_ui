// Timed economy jobs (construction, training, supply transfers).
// Everything here is display-only: timings come from server UTC timestamps and a job
// that reaches zero is shown as "awaiting server confirmation" until the next /api/me
// response removes it. Nothing in this module fabricates completed game state.
import { useEffect, useRef } from 'react';
import { LAND_RESOURCES, type CatalogRules, type City, type Job, type Me, type Route } from '../api';
import { useI18n } from '../i18n';
import { ResourceIcon, UiIcon, UnitIcon } from '../art/icons';
import { BuildingThumb } from '../art/buildings';
import { resourceLabelKey } from './common';

export type Supplies = { wood: number; iron: number; food: number };

/** Jobs from a Me payload; tolerates servers that have not started sending the field. */
export function jobsOf(me: Pick<Me, 'jobs'> | null | undefined): Job[] {
  return Array.isArray(me?.jobs) ? me.jobs : [];
}

function parseMs(iso: string): number | null {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/** Whole seconds until the server says the job finishes (0 when due or unreadable). */
export function secondsLeft(job: Pick<Job, 'finishesAt'>, nowMs: number): number {
  const end = parseMs(job.finishesAt);
  if (end === null) return 0;
  return Math.max(0, Math.ceil((end - nowMs) / 1000));
}

/** Seconds until a queued job begins (0 when it has already started). */
export function secondsUntilStart(job: Pick<Job, 'startedAt'>, nowMs: number): number {
  const start = parseMs(job.startedAt);
  if (start === null) return 0;
  return Math.max(0, Math.ceil((start - nowMs) / 1000));
}

/** Fraction 0..1 of elapsed time between the server's start and finish timestamps. */
export function jobProgress(job: Pick<Job, 'startedAt' | 'finishesAt'>, nowMs: number): number {
  const start = parseMs(job.startedAt);
  const end = parseMs(job.finishesAt);
  if (start === null || end === null) return 0;
  if (end <= start) return nowMs >= end ? 1 : 0;
  return Math.min(1, Math.max(0, (nowMs - start) / (end - start)));
}

/** The single construction job occupying a plot, if any. */
export function buildJobFor(jobs: Job[], landId: string, slot: number): Job | undefined {
  return jobs.find((j) => j.kind === 'BUILD' && j.landId === landId && j.slot === slot);
}

/** Training batches for one land and unit type, in the server's serial order. */
export function trainingQueue(jobs: Job[], landId: string, type: string): Job[] {
  return jobs
    .filter((j) => j.kind === 'TRAIN' && j.landId === landId && j.type === type)
    .sort((a, b) => (parseMs(a.finishesAt) ?? 0) - (parseMs(b.finishesAt) ?? 0));
}

/** The research job for one soldier type and tier on a land, if queued. */
export function inventJobFor(jobs: Job[], landId: string, type: string, tier: number): Job | undefined {
  return jobs.find((j) => j.kind === 'INVENT' && j.landId === landId && j.type === type && j.tier === tier);
}

/** Research jobs on a land, soonest first. */
export function inventJobs(jobs: Job[], landId: string): Job[] {
  return jobs
    .filter((j) => j.kind === 'INVENT' && j.landId === landId)
    .sort((a, b) => (parseMs(a.finishesAt) ?? 0) - (parseMs(b.finishesAt) ?? 0));
}

/** Jobs that concern a land: its own work plus supplies leaving or arriving. */
export function jobsForLand(jobs: Job[], landId: string): Job[] {
  return jobs
    .filter((j) => j.landId === landId || j.targetLandId === landId)
    .sort((a, b) => (parseMs(a.finishesAt) ?? 0) - (parseMs(b.finishesAt) ?? 0));
}

/** Shortest number of route hops between two cities (routes are two-way); null if unreachable. */
export function routeHops(routes: Route[], fromCityId: string, toCityId: string): number | null {
  if (fromCityId === toCityId) return 0;
  const adjacency = new Map<string, string[]>();
  const link = (a: string, b: string) => {
    const list = adjacency.get(a);
    if (list) list.push(b);
    else adjacency.set(a, [b]);
  };
  for (const r of routes) {
    link(r.from, r.to);
    link(r.to, r.from);
  }
  const seen = new Set([fromCityId]);
  let frontier = [fromCityId];
  for (let hops = 1; frontier.length > 0; hops += 1) {
    const next: string[] = [];
    for (const city of frontier) {
      for (const n of adjacency.get(city) ?? []) {
        if (n === toCityId) return hops;
        if (!seen.has(n)) {
          seen.add(n);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return null;
}

export function supplyTotal(s: Supplies): number {
  return s.wood + s.iron + s.food;
}

/** Published transfer fee: ceil((wood + iron + food) × transferMoneyPerResource). */
export function transferFee(rules: Pick<CatalogRules, 'transferMoneyPerResource'>, supplies: Supplies): number {
  return Math.max(0, Math.ceil(supplyTotal(supplies) * rules.transferMoneyPerResource - 1e-9));
}

/** Published transfer duration: route hops × transferSecondsPerRoute. */
export function transferSeconds(rules: Pick<CatalogRules, 'transferSecondsPerRoute'>, hops: number): number {
  return hops * rules.transferSecondsPerRoute;
}

/** Estimate shown before queueing a build; the server's finishesAt is authoritative. */
export function estimatedBuildSeconds(rules: Pick<CatalogRules, 'buildingSecondsPerLevel'>, targetLevel: number): number {
  return targetLevel * rules.buildingSecondsPerLevel;
}


/** Calls `onDue` once for each job whose countdown reaches zero (e.g. to refresh /api/me). */
export function useDueNotifier(jobs: Job[], nowMs: number, onDue: (() => void) | undefined): void {
  const notified = useRef(new Set<string>());
  useEffect(() => {
    if (!onDue) return;
    let fire = false;
    for (const job of jobs) {
      if (job.status === 'PENDING' && secondsLeft(job, nowMs) === 0 && !notified.current.has(job.id)) {
        notified.current.add(job.id);
        fire = true;
      }
    }
    if (fire) onDue();
  }, [jobs, nowMs, onDue]);
}

/** Progress bar + countdown for one job. */
export function JobTimer({ job, now }: { job: Job; now: number }) {
  const { t, duration } = useI18n();
  if (job.status === 'WAITING_STORAGE') {
    return (
      <div className="job-timer job-timer--waiting">
        <span className="job-bar" aria-hidden="true"><span style={{ width: '100%' }} /></span>
        <span className="job-timer__text">{t('jobs.waitingStorage')}</span>
      </div>
    );
  }
  const toStart = secondsUntilStart(job, now);
  const left = secondsLeft(job, now);
  const pct = Math.round(jobProgress(job, now) * 100);
  let text: string;
  if (toStart > 0) text = t('jobs.startsIn', { time: duration(toStart) });
  else if (left > 0) text = t('jobs.remaining', { time: duration(left) });
  else text = t('jobs.awaiting');
  return (
    <div className={`job-timer${left === 0 ? ' job-timer--due' : ''}`}>
      <span className="job-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={text}>
        <span style={{ width: `${pct}%` }} />
      </span>
      <span className="job-timer__text num">{text}</span>
    </div>
  );
}

function CargoList({ job }: { job: Job }) {
  const { t, num } = useI18n();
  return (
    <ul className="cost-list cost-list--compact">
      {LAND_RESOURCES.filter((r) => job[r] > 0).map((r) => (
        <li key={r} title={t(resourceLabelKey(r))}>
          <ResourceIcon kind={r} size={14} />
          <span className="sr-only">{t(resourceLabelKey(r))}</span>
          <span className="num">{num(job[r])}</span>
        </li>
      ))}
    </ul>
  );
}

/** Lists every job touching a land, including supplies arriving from elsewhere. */
export function LandJobs({ me, landId, cities, now, onDue }: { me: Me; landId: string; cities: Map<string, City>; now: number; onDue?: () => void }) {
  const { t, td, num, cityName } = useI18n();
  const all = jobsOf(me);
  const jobs = jobsForLand(all, landId);
  useDueNotifier(jobs, now, onDue);
  const cityOfLand = (id: string | null) => cities.get(me.lands.find((l) => l.id === id)?.cityId ?? '');
  return (
    <section className="jobs-panel" aria-labelledby={`jobs-${landId}`}>
      <h2 className="section-label" id={`jobs-${landId}`}>{t('jobs.title', { count: jobs.length })}</h2>
      {jobs.length === 0 ? (
        <p className="hint">{t('jobs.none')}</p>
      ) : (
        <ul className="job-list">
          {jobs.map((job) => {
            let icon = null;
            let title = '';
            let detail = '';
            if (job.kind === 'BUILD') {
              icon = <BuildingThumb type={job.type ?? ''} level={job.targetLevel ?? 1} size={40} />;
              title = t((job.targetLevel ?? 1) <= 1 ? 'jobs.build' : 'jobs.upgrade', {
                building: td(`building.${job.type}`),
                level: job.targetLevel ?? '?',
              });
              detail = t('lands.plot', { n: (job.slot ?? 0) + 1 });
            } else if (job.kind === 'TRAIN') {
              icon = <UnitIcon type={job.type ?? ''} tier={job.tier ?? 1} size={34} />;
              title = t('jobs.train', { count: num(job.count ?? 0), unit: td(`unit.${job.type}.${job.tier}`) });
            } else if (job.kind === 'INVENT') {
              icon = <BuildingThumb type="TECHNOLOGY" level={1} size={40} />;
              title = t('jobs.invent', { unit: td(`unit.${job.type}.${job.tier}`), tier: job.tier ?? '?' });
              detail = t('jobs.inventDetail', { unit: td(`unit.${job.type}`) });
            } else {
              const outgoing = job.landId === landId;
              title = outgoing
                ? t('jobs.transferOut', { city: cityName(cityOfLand(job.targetLandId)) })
                : t('jobs.transferIn', { city: cityName(cityOfLand(job.landId)) });
              detail = outgoing && job.moneyCost > 0 ? t('jobs.feePaid', { fee: num(job.moneyCost) }) : '';
            }
            return (
              <li key={job.id} className={`job job--${job.kind.toLowerCase()}`}>
                <span className="job__icon" aria-hidden="true">{icon ?? <UiIcon kind="arrow" size={22} />}</span>
                <div className="job__body">
                  <strong>{title}</strong>
                  {(detail || job.kind === 'TRANSFER') && (
                    <span className="job__detail">
                      {detail}
                      {job.kind === 'TRANSFER' && <CargoList job={job} />}
                    </span>
                  )}
                  <JobTimer job={job} now={now} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
