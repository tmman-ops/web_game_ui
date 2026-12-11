import type { CSSProperties } from 'react';
import { SoldierPortrait } from '../art/SoldierPortrait';
import { useBattleLabels } from '../battle/labels';
import { MAX_SLOTS, type Army, type BattleEvent } from '../battle/types';

type Attack = Extract<BattleEvent, { kind: 'ATTACK' }>;

/** Uses the displayed event snapshot, never the engine's already-computed end of turn. */
export function AttackViewer({ event, armies, durationMs, paused = false, isPlaying = true, onTogglePause, onClose }: {
  event: Attack; armies: readonly Army[]; durationMs: number; paused?: boolean;
  isPlaying?: boolean; onTogglePause?: () => void; onClose?: () => void;
}) {
  const L = useBattleLabels();
  const attacker = armies.find(a => a.id === event.armyId);
  const defender = armies.find(a => a.id === event.targetId);
  if (!attacker || !defender) return null;

  function side(army: Army, attacking: boolean) {
    return <section className={`duel__side ${attacking ? 'duel__attacker' : 'duel__defender'}`}
      aria-label={L.t(attacking ? 'strikingArmy' : 'receivingArmy')} style={{ '--c': army.color } as CSSProperties}>
      <header className="duel__leader">
        <span className="duel__crest" aria-hidden="true">{L.armyName(army).slice(0, 1)}</span>
        <div><small>{L.t(attacking ? 'strikingArmy' : 'receivingArmy')} · {L.t('leader')}</small>
          <h3>{L.armyName(army)}<span className="duel__rarity">{L.t('tier')} {army.leaderRarity ?? '—'}</span></h3>
          <p>{L.t('player')}: {army.ownerName ?? army.ownerId ?? L.t('garrison')}</p>
          <p>{L.t('attack')} <b>{army.attack}</b> · {L.t('speedStat')} <b>{army.speed}</b> · {L.t('leadership')} <b>{army.leadership}</b></p>
          <p>{L.t('food')}: <b>{L.num(army.food)}</b></p>
        </div>
      </header>
      <ol className="duel__slots" aria-label={L.t('slots')}>
        {Array.from({ length: MAX_SLOTS }, (_, position) => {
          // Mirror the defending formation, not its combat slot identities.
          const i = attacking ? position : MAX_SLOTS - 1 - position;
          const slot = army.slots[i];
          const active = attacking ? i === event.slotIndex : i === (event.targetSlotIndex ?? 0);
          return <li key={i} data-slot={i + 1} data-active={active} className={`duel__slot${active ? ' is-active' : ''}${!slot ? ' is-empty' : ''}`}>
            <span className="duel__slot-number">{L.t('slot', { n: i + 1 })}</span>
            {slot && (slot.count > 0 || active) ? <>
              <SoldierPortrait type={army.type} tier={slot.tier} color={army.color} attacking={attacking && active} />
              <strong className="duel__number">
                {!attacking && active ? <><span className="duel__before">{L.num(slot.count + event.kills)}</span><span className="duel__after">{L.num(slot.count)}</span></> : L.num(slot.count)}
              </strong>
              {!attacking && active && <span className="duel__loss">−{L.num(event.kills)}</span>}
            </> : <span className="duel__empty">—</span>}
          </li>;
        })}
      </ol>
    </section>;
  }

  return <aside className={`duel${paused ? ' duel--paused' : ''}`} aria-label={L.t('attackViewer')}
    style={{ '--duel-ms': `${durationMs}ms` } as CSSProperties}>
    <div className="duel__heading"><strong>{L.t('attackViewer')} · {L.t('round')} {event.round}</strong><span>{L.t('slotStrike', { n: event.slotIndex + 1 })} · {L.t('food')} −{L.num(event.foodSpent)}</span>
      {onTogglePause && <button className="btn btn--small" onClick={onTogglePause}>{L.t(isPlaying ? 'pause' : 'resume')}</button>}
      {onClose && <button className="btn btn--small" onClick={onClose}>{L.t('close')}</button>}</div>
    <div className="duel__match" key={event.seq}>
      {side(defender, false)}
      <span className="duel__arrow" aria-hidden="true">⟵</span>
      {side(attacker, true)}
    </div>
  </aside>;
}
