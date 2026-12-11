// Reusable 20×20 battlefield. Pure presentation: armies, gates and an optional
// animation cue come in via props; clicks/keyboard activation go out.
// Used by the mock combat sandbox and intended for the real city idle view.

import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { totalSoldiers } from '../battle/presentation';
import { useBattleLabels } from '../battle/labels';
import { DEFAULT_GATES } from '../battle/scenario';
import { ChibiSoldier, CityIcon, GateIcon } from '../battle/sprites';
import {
  CITY_CENTER,
  GRID_SIZE,
  type Army,
  type CountryLike,
  type Gate,
  type GridCell,
  type Tier,
} from '../battle/types';
import '../battle.css';

export interface BattleAnimation {
  /** Unique per cue (e.g. the engine event seq); restarts CSS animations. */
  seq: number;
  kind: 'attack' | 'move' | 'focus' | 'turn' | 'destroyed';
  armyId: string;
  targetId?: string;
  /** Acting slot tier for attacks, so the sprite shows the slot that attacks. */
  tier?: Tier;
  slotIndex?: number;
  path?: readonly GridCell[];
  kills?: number;
  /** Real (already playback-scaled) duration of this cue in ms. */
  durationMs: number;
}

export interface BattleGridProps {
  armies: readonly Army[];
  viewerPlayerId?: string;
  countries?: readonly CountryLike[];
  /** Perimeter route gates. Defaults to DEFAULT_GATES; pass [] for none. */
  gates?: readonly Gate[];
  selectedArmyId?: string | null;
  onCellClick?: (cell: GridCell, armiesAtCell: Army[]) => void;
  /** When provided, activating a cell selects (and cycles through) its armies. */
  onSelectArmy?: (armyId: string) => void;
  animation?: BattleAnimation | null;
  /** Freezes running CSS animations. */
  paused?: boolean;
  /** Duration of one cell of movement in ms (CSS transition). Default 500 (2 cells/s). */
  moveMs?: number;
  /** Cells to outline, e.g. a pending spawn position. */
  highlightCells?: readonly GridCell[];
  cityName?: string;
  className?: string;
}

const cellKey = (x: number, y: number) => `${x},${y}`;

function shortCount(n: number, chinese: boolean): string {
  if (chinese && n >= 10_000) return `${(n / 10_000).toFixed(1).replace(/\.0$/, '')}萬`;
  if (chinese) return String(n);
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

function frontTier(army: Army): Tier {
  return army.slots.find((s) => s.count > 0)?.tier ?? 1;
}

interface Stack {
  key: string;
  x: number;
  y: number;
  armies: Army[];
  rep: Army;
}

export function BattleGrid({
  armies,
  viewerPlayerId,
  countries = [],
  gates = DEFAULT_GATES,
  selectedArmyId = null,
  onCellClick,
  onSelectArmy,
  animation = null,
  paused = false,
  moveMs = 500,
  highlightCells = [],
  cityName,
  className,
}: BattleGridProps) {
  const L = useBattleLabels();
  const [focus, setFocus] = useState<GridCell>({ x: CITY_CENTER.x, y: CITY_CENTER.y });
  const cellRefs = useRef<(HTMLDivElement | null)[]>([]);

  const countryById = useMemo(() => new Map(countries.map((c) => [c.id, c])), [countries]);
  const byId = useMemo(() => new Map(armies.map((a) => [a.id, a])), [armies]);

  const { byCell, stacks } = useMemo(() => {
    const byCell = new Map<string, Army[]>();
    const groups = new Map<string, Army[]>();
    for (const a of armies) {
      const ck = cellKey(a.x, a.y);
      byCell.set(ck, [...(byCell.get(ck) ?? []), a]);
      // Moving armies keep their own count, even when the server snapshot puts them at an occupied destination.
      const moving = animation?.kind === 'move' && animation.armyId === a.id;
      const gk = moving ? `moving:${a.id}` : `${ck}|${a.countryId}|${viewerPlayerId && a.ownerId === viewerPlayerId ? 'own' : 'other'}`;
      groups.set(gk, [...(groups.get(gk) ?? []), a]);
    }
    const prefer = [animation?.armyId, animation?.targetId, selectedArmyId];
    const stacks: Stack[] = [...groups.entries()].map(([key, list]) => {
      const rep = prefer.map((id) => list.find((a) => a.id === id)).find(Boolean) ?? list[0];
      return { key, x: rep.x, y: rep.y, armies: list, rep };
    });
    return { byCell, stacks };
  }, [armies, animation, selectedArmyId, viewerPlayerId]);

  const gateByCell = useMemo(() => new Map(gates.map((g) => [cellKey(g.x, g.y), g])), [gates]);
  const highlighted = useMemo(() => new Set(highlightCells.map((c) => cellKey(c.x, c.y))), [highlightCells]);
  const selected = selectedArmyId ? byId.get(selectedArmyId) : undefined;
  const selectedStack = selected ? stacks.find((s) => s.armies.some((a) => a.id === selected.id)) : undefined;

  const countryName = (id: string) => L.country(countryById.get(id)) || id;
  const describeArmy = (a: Army) =>
    a.strengthHidden ? `${L.armyName(a)} (${countryName(a.countryId)}, ${L.troop(a.type)}, ?)` : `${L.armyName(a)} (${countryName(a.countryId)}, ${L.troop(a.type)}, ${L.num(totalSoldiers(a))} ${L.t('soldiers')}${
      a.foodDepleted ? `, ${L.t('noFood')}` : ''
    }); ${L.t('slotsShort')}: ${Array.from({ length: 5 }, (_, i) => a.slots[i]?.count ?? 0).join(' / ')}`;

  function activate(x: number, y: number) {
    const here = byCell.get(cellKey(x, y)) ?? [];
    onCellClick?.({ x, y }, here);
    if (onSelectArmy && here.length > 0) {
      const idx = here.findIndex((a) => a.id === selectedArmyId);
      onSelectArmy(here[(idx + 1) % here.length].id);
    }
  }

  function moveFocus(x: number, y: number) {
    const nx = Math.max(0, Math.min(GRID_SIZE - 1, x));
    const ny = Math.max(0, Math.min(GRID_SIZE - 1, y));
    setFocus({ x: nx, y: ny });
    cellRefs.current[ny * GRID_SIZE + nx]?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const { x, y } = focus;
    const last = GRID_SIZE - 1;
    const moves: Record<string, GridCell> = {
      ArrowLeft: { x: x - 1, y },
      ArrowRight: { x: x + 1, y },
      ArrowUp: { x, y: y - 1 },
      ArrowDown: { x, y: y + 1 },
      Home: e.ctrlKey ? { x: 0, y: 0 } : { x: 0, y },
      End: e.ctrlKey ? { x: last, y: last } : { x: last, y },
      PageUp: { x, y: 0 },
      PageDown: { x, y: last },
    };
    const target = moves[e.key];
    if (target) {
      e.preventDefault();
      moveFocus(target.x, target.y);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activate(x, y);
    }
  }

  const attacker = animation?.kind === 'attack' ? byId.get(animation.armyId) : undefined;
  const target = animation?.kind === 'attack' && animation.targetId ? byId.get(animation.targetId) : undefined;
  const style = {
    '--atk-ms': `${animation?.kind === 'attack' ? animation.durationMs : 2000}ms`,
    '--cue-ms': `${animation?.durationMs ?? 1000}ms`,
    '--move-ms': `${moveMs}ms`,
  } as CSSProperties;

  const axis = Array.from({ length: GRID_SIZE }, (_, i) => i);
  const cityTitle = cityName ? `${L.t('city')}: ${cityName}` : L.t('city');

  return (
    <div className={`bgrid${animation?.kind === 'move' ? ' bgrid--moving' : ''}${paused ? ' bgrid--paused' : ''}${className ? ` ${className}` : ''}`} style={style}>
      <div className="bgrid__frame">
        <div className="bgrid__corner" aria-hidden="true" />
        <div className="bgrid__axis bgrid__axis--x" aria-hidden="true">
          {axis.map((i) => (
            <span key={i}>{i}</span>
          ))}
        </div>
        <div className="bgrid__axis bgrid__axis--y" aria-hidden="true">
          {axis.map((i) => (
            <span key={i}>{i}</span>
          ))}
        </div>
        <div
          className="bgrid__board"
          role="grid"
          aria-label={L.t('gridLabel')}
          aria-rowcount={GRID_SIZE}
          aria-colcount={GRID_SIZE}
          onKeyDown={onKeyDown}
        >
          {axis.map((y) => (
            <div role="row" className="bgrid__row" key={y} aria-rowindex={y + 1}>
              {axis.map((x) => {
                const ck = cellKey(x, y);
                const here = byCell.get(ck) ?? [];
                const gate = gateByCell.get(ck);
                const isCity = x === CITY_CENTER.x && y === CITY_CENTER.y;
                const parts = [L.t('cell', { x, y })];
                if (isCity) parts.push(cityTitle);
                if (gate) parts.push(L.gate(gate));
                parts.push(here.length ? here.map(describeArmy).join('; ') : L.t('empty'));
                const isSel = here.some((a) => a.id === selectedArmyId);
                return (
                  <div
                    key={x}
                    ref={(el) => {
                      cellRefs.current[y * GRID_SIZE + x] = el;
                    }}
                    role="gridcell"
                    aria-colindex={x + 1}
                    aria-selected={isSel}
                    aria-label={parts.join('. ')}
                    tabIndex={focus.x === x && focus.y === y ? 0 : -1}
                    className={`bgrid__cell${(x + y) % 2 ? ' bgrid__cell--alt' : ''}${
                      highlighted.has(ck) ? ' bgrid__cell--hl' : ''
                    }${isSel ? ' bgrid__cell--sel' : ''}`}
                    onClick={() => {
                      setFocus({ x, y });
                      activate(x, y);
                    }}
                    onFocus={() => {
                      if (focus.x !== x || focus.y !== y) setFocus({ x, y });
                    }}
                  />
                );
              })}
            </div>
          ))}

          <div className="bgrid__layer" aria-hidden="true">
            <div className="bgrid__city" style={{ '--x': CITY_CENTER.x, '--y': CITY_CENTER.y } as CSSProperties}>
              <CityIcon />
            </div>
            {gates.map((g) => (
              <div key={g.id} className="bgate" style={{ '--x': g.x, '--y': g.y } as CSSProperties} title={L.gate(g)}>
                <GateIcon />
              </div>
            ))}
            {stacks.map((stack) => (
              <Unit
                key={stack.rep.id}
                stack={stack}
                animation={animation}
                attacker={attacker}
                target={target}
                selected={selectedStack?.key === stack.key}
                own={!!viewerPlayerId && stack.rep.ownerId === viewerPlayerId}
              />
            ))}
            {attacker && target && attacker.type === 'ARCHER' && (
              <div
                key={`proj-${animation!.seq}`}
                className="bproj"
                style={
                  {
                    '--fx': attacker.x,
                    '--fy': attacker.y,
                    '--tx': target.x,
                    '--ty': target.y,
                    '--ang': `${Math.atan2(target.y - attacker.y, target.x - attacker.x)}rad`,
                  } as CSSProperties
                }
              >
                <svg viewBox="0 0 24 6">
                  <line x1={1} y1={3} x2={19} y2={3} stroke="#6b4a2a" strokeWidth={1.4} />
                  <path d="M18 0.8 L23.5 3 L18 5.2 Z" fill="#7d8790" />
                  <path d="M1 3 L-1 0.5 M1 3 L-1 5.5" stroke="#f4ecd9" strokeWidth={1.2} />
                </svg>
              </div>
            )}
          </div>
        </div>
      </div>

      {selectedStack && selectedStack.armies.length > 1 && (
        <div className="bgrid__stack" role="group" aria-label={L.t('stackAt', { x: selectedStack.x, y: selectedStack.y })}>
          <span className="bgrid__stack-title">{L.t('stackAt', { x: selectedStack.x, y: selectedStack.y })}</span>
          {selectedStack.armies.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`bgrid__stack-btn${a.id === selectedArmyId ? ' is-active' : ''}`}
              aria-pressed={a.id === selectedArmyId}
              onClick={() => onSelectArmy?.(a.id)}
              disabled={!onSelectArmy}
            >
              <span className="bgrid__swatch" style={{ background: a.color }} />
              {L.armyName(a)} · {L.troop(a.type)} · {a.strengthHidden ? '?' : L.num(totalSoldiers(a))}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface UnitProps {
  stack: Stack;
  animation: BattleAnimation | null;
  attacker?: Army;
  target?: Army;
  selected: boolean;
  own: boolean;
}

function Unit({ stack, animation, attacker, target, selected, own }: UnitProps) {
  const { locale } = useBattleLabels();
  const { rep, armies } = stack;
  const isAttacker = attacker?.id === rep.id;
  const isTarget = target?.id === rep.id;
  const active = animation?.armyId === rep.id;
  const tier = isAttacker && animation?.tier ? animation.tier : frontTier(rep);
  const total = armies.reduce((s, a) => s + totalSoldiers(a), 0);

  // Face the attack target, otherwise face the city centre.
  let faceLeft = rep.x > CITY_CENTER.x;
  let ldx = 0;
  let ldy = 0;
  if (isAttacker && target) {
    const dx = target.x - rep.x;
    const dy = target.y - rep.y;
    const len = Math.hypot(dx, dy) || 1;
    const reach = rep.type === 'CAVALRY' ? 0.6 : rep.type === 'INFANTRY' ? 0.3 : -0.08;
    ldx = (dx / len) * reach;
    ldy = (dy / len) * reach;
    if (dx !== 0) faceLeft = dx < 0;
  } else if (isTarget && attacker && attacker.x !== rep.x) {
    faceLeft = attacker.x < rep.x;
  }

  const classes = ['bunit', `bunit--${rep.type}`];
  if (own) classes.push('bunit--own');
  if (rep.x < 2) classes.push('bunit--left-edge');
  if (rep.x > GRID_SIZE - 3) classes.push('bunit--right-edge');
  if (rep.y < 2) classes.push('bunit--top-edge');
  if (selected) classes.push('bunit--selected');
  if (rep.foodDepleted) classes.push('bunit--nofood');
  if (active && animation?.kind === 'turn') classes.push('bunit--active');
  if (active && animation?.kind === 'focus') classes.push('bunit--focus');
  if (active && animation?.kind === 'move') classes.push('bunit--moving');
  if (isAttacker) classes.push('bunit--attacking');
  if (isTarget) classes.push('bunit--hit');

  const animKey = (isAttacker || isTarget || active) && animation ? `a${animation.seq}` : 'idle';

  return (
    <div
      className={classes.join(' ')}
      style={{ '--x': rep.x, '--y': rep.y, '--c': rep.color, '--ldx': ldx, '--ldy': ldy } as CSSProperties}
    >
      {active && animation?.kind === 'focus' && <span key={`ring${animation.seq}`} className="bunit__ring" />}
      <div className="bunit__fig" key={animKey}>
        <div className={`bunit__flip${faceLeft ? ' is-left' : ''}`}>
          <ChibiSoldier type={rep.type} tier={tier} color={rep.color} attacking={isAttacker} />
        </div>
      </div>
      <span className="bunit__count">
        <svg className="bunit__flag" data-own={own} viewBox="0 0 12 12" aria-hidden="true"><path d="M2 11V1" stroke="white" /><path d="M3 1H11L8 4L11 7H3Z" fill={own ? '#16a34a' : rep.color} stroke="white" strokeWidth=".6" /></svg>
        {rep.strengthHidden ? '?' : shortCount(total, locale === 'zh-Hant')}
      </span>
      {rep.foodDepleted && <span className="bunit__nofood-icon" />}
      {isTarget && animation?.kills !== undefined && (
        <span key={`dmg${animation.seq}`} className="bunit__dmg">
          −{animation.kills}
        </span>
      )}
      {isTarget && <span key={`spark${animation!.seq}`} className="bunit__spark" />}
    </div>
  );
}
