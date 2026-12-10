import type { LiveBattle } from '../api';
import type { CountryLike, Gate } from '../battle/types';
import { useI18n } from '../i18n';
import { BattleGrid, type BattleAnimation } from './BattleGrid';
import { AttackViewer } from './AttackViewer';
import { BattleResults } from './BattleResults';
import { BattleRoundStats } from './BattleRoundStats';

/** Observation only: closing this viewer never stops or resolves the server battle. */
export function LiveBattleView({ battle, countries, gates, onClose }: {
  battle: LiveBattle; countries: CountryLike[]; gates: Gate[]; onClose: () => void;
}) {
  const { locale } = useI18n();
  const say = (en: string, zh: string) => locale === 'en' ? en : zh;
  const e = battle.event;
  const running = battle.status === 'RUNNING';
  let animation: BattleAnimation | null = null;
  if (running && e && 'armyId' in e) {
    const base = { seq: e.seq, armyId: e.armyId, durationMs: battle.durationMs };
    if (e.kind === 'ATTACK') animation = { ...base, kind: 'attack', targetId: e.targetId, tier: e.tier, slotIndex: e.slotIndex, kills: e.kills };
    else if (e.kind === 'MOVE') animation = { ...base, kind: 'move', path: e.path };
    else animation = { ...base, kind: 'focus' };
  }
  return <section aria-label={say('Live battle', '正式戰鬥')}>
    <p role="status">{running ? say('Battle in progress', '戰鬥進行中') : say('Battle finished — world and armies updated', '戰鬥結束，城池與軍隊已更新')}
      {' · '}{say('Round', '回合')} {battle.state.round}</p>
    <button className="btn" onClick={onClose}>{say('Close battle viewer', '關閉戰鬥畫面')}</button>
    <BattleRoundStats roster={battle.roster} battle={battle.state} countries={countries} />
    {!running && <BattleResults key={battle.id} roster={battle.roster} battle={battle.state} countries={countries} />}
    {running && e?.kind === 'ATTACK' && <AttackViewer event={e} armies={battle.state.armies} durationMs={battle.durationMs} onClose={onClose} />}
    <BattleGrid armies={battle.state.armies} countries={countries} gates={gates} animation={animation} />
  </section>;
}
