import { useEffect, useState } from 'react';
import type { LiveBattle } from '../api';
import type { CountryLike, Gate } from '../battle/types';
import { useI18n } from '../i18n';
import { BattleGrid, type BattleAnimation } from './BattleGrid';
import { AttackViewer } from './AttackViewer';
import { BattleResults } from './BattleResults';

/** Observation only: closing this viewer never stops or resolves the server battle. */
export function LiveBattleView({ battle, countries, gates, onClose, viewerPlayerId }: {
  battle: LiveBattle; countries: CountryLike[]; gates: Gate[]; onClose: () => void; viewerPlayerId?: string;
}) {
  const { locale } = useI18n();
  const say = (en: string, zh: string) => locale === 'en' ? en : zh;
  const e = battle.event;
  const running = battle.status === 'RUNNING';
  const [movement, setMovement] = useState({ key: '', step: 0 });
  const key = `${battle.id}:${e?.seq}`;
  const path = running && e?.kind === 'MOVE' ? e.path : null;
  const steps = (path?.length ?? 1) - 1;
  const cellMs = steps > 0 ? battle.durationMs / steps : 500;
  useEffect(() => {
    if (steps <= 0) return;
    let step = 0;
    const timer = window.setInterval(() => {
      step++;
      setMovement({ key, step });
      if (step >= steps) window.clearInterval(timer);
    }, cellMs);
    return () => window.clearInterval(timer);
  }, [key, steps, cellMs]);
  const cell = path?.[Math.min(steps, movement.key === key ? movement.step : 0)];
  const displayedArmies = cell && e?.kind === 'MOVE'
    ? battle.state.armies.map(a => a.id === e.armyId ? { ...a, ...cell } : a)
    : battle.state.armies;
  let animation: BattleAnimation | null = null;
  if (running && e && 'armyId' in e) {
    const base = { seq: e.seq, armyId: e.armyId, durationMs: battle.durationMs };
    if (e.kind === 'ATTACK') animation = { ...base, kind: 'attack', targetId: e.targetId, tier: e.tier, slotIndex: e.slotIndex, kills: e.kills };
    else if (e.kind === 'MOVE') animation = { ...base, kind: 'move', path: e.path };
    else animation = { ...base, kind: 'focus' };
  }
  return <section aria-label={say('Live battle', '正式戰鬥')}>
    {!!battle.state.settings.cityDefenseLevel && <p className="alpha-pill">{say('City defense level', '城防等級')} {battle.state.settings.cityDefenseLevel} · {say('Defender attack', '守方攻擊')} +{battle.state.settings.cityDefenseLevel * 5}% · {say('Defense', '防禦')} +{battle.state.settings.cityDefenseLevel === 3 ? 20 : battle.state.settings.cityDefenseLevel * 5}%</p>}
    <p role="status">{running ? say('Battle in progress', '戰鬥進行中') : say('Battle finished — world and armies updated', '戰鬥結束，城池與軍隊已更新')}
      {' · '}{say('Round', '回合')} {battle.state.round}</p>
    <button className="btn" onClick={onClose}>{say('Close battle viewer', '關閉戰鬥畫面')}</button>
    {!running && <BattleResults key={battle.id} roster={battle.roster} battle={battle.state} countries={countries} />}
    {running && e?.kind === 'ATTACK' && <AttackViewer event={e} armies={battle.state.armies} durationMs={battle.durationMs} onClose={onClose} />}
    <BattleGrid armies={displayedArmies} countries={countries} gates={gates} animation={animation} viewerPlayerId={viewerPlayerId} />
  </section>;
}
