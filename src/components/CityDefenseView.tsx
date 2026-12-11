import { useState, type FormEvent } from 'react';
import { api, type CityDefense } from '../api';
import { useI18n } from '../i18n';

export function CityDefenseView({ cityId, defense, money, onChanged }: {
  cityId: string; defense: CityDefense; money: number; onChanged: () => void;
}) {
  const { locale, num, error } = useI18n();
  const say = (en: string, zh: string) => locale === 'en' ? en : zh;
  const [amount, setAmount] = useState(1000);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const maximum = Math.min(Math.floor(money), 200000 - defense.donations);
  const blocked = defense.battleActive || defense.level === 3 || maximum <= 0;
  async function donate(e: FormEvent) {
    e.preventDefault(); setBusy(true); setFailure(''); setMessage('');
    try {
      await api.donate(cityId, amount);
      setMessage(say('Donation received.', '捐款成功。')); onChanged();
    } catch (e) { setFailure(error(e)); }
    finally { setBusy(false); }
  }
  return <section className="city-formation" aria-label={say('City defense donations', '城防捐款')}>
    <h2>{say('City defense', '城防建設')} · {say('Level', '等級')} {defense.level}</h2>
    <p>{say('Defender attack', '守方攻擊')} +{defense.attackPercent}% · {say('Defender defense', '守方防禦')} +{defense.defensePercent}%</p>
    <p>{say('Total donations', '累計捐款')}：{num(defense.donations)} / {num(defense.nextThreshold)}</p>
    <progress style={{ width: '100%' }} value={defense.donations} max={defense.nextThreshold} aria-label={say('Donation progress', '捐款進度')} />
    <ul>
      <li>{say('Level 1: attack +5%, defense +5%.', '等級 1：攻擊 +5%，防禦 +5%。')}</li>
      <li>{say('Level 2 · 50,000 total: attack +10%, defense +10%; 10 armies, 5,000 tier-1 soldiers.', '等級 2 · 累計 50,000：攻擊 +10%，防禦 +10%；10 支軍隊，共 5,000 名一階士兵。')}</li>
      <li>{say('Level 3 · 200,000 total: attack +15%, defense +20%; 10 armies with 10,000 tier-2 soldiers plus 2,000 tier-3 elite soldiers.', '等級 3 · 累計 200,000：攻擊 +15%，防禦 +20%；10 支軍隊共 10,000 名二階士兵，另加一支 2,000 名三階精銳。')}</li>
    </ul>
    <p className="hint">{say('Each army has five equal slots. NPCs never respawn during battle. Survivors remain until the full garrison recovers 30 minutes after battle ends. Capture resets funding and level. Defense increases effective soldier health.', '每支軍隊均分五格。守軍不會在戰鬥中重生；倖存守軍保留，戰鬥結束 30 分鐘後恢復完整編制。城池被攻佔後，捐款與等級重置。防禦加成提高士兵的有效生命值。')}</p>
    {defense.garrisonReadyAt && <p>{say('Full garrison recovery', '完整守軍恢復時間')}：{new Date(defense.garrisonReadyAt).toLocaleString(locale === 'en' ? 'en-US' : 'zh-TW')}{say(' (only while at peace)', '（僅限未交戰時）')}</p>}
    <p>{say('Your money', '你的金錢')}：{num(money)}</p>
    {defense.battleActive && <p role="status">{say('Donations are disabled during battle.', '戰鬥中禁止捐款。')}</p>}
    {defense.level === 3 && <p role="status">{say('Maximum defense level reached.', '城防已達最高等級。')}</p>}
    <form onSubmit={donate}>
      <label className="field">{say('Donation amount', '捐款金額')}<input className="input" type="number" min={1} max={Math.max(1, maximum)} step={1} required value={amount} disabled={busy || blocked} onChange={e => setAmount(Number(e.target.value))} /></label>
      <button type="button" className="btn" disabled={busy || blocked} onClick={() => setAmount(Math.min(maximum, defense.nextThreshold - defense.donations))}>{say('Fund next level', '補足下一級')}</button>{' '}
      <button className="btn btn--primary" disabled={busy || blocked || !Number.isInteger(amount) || amount < 1 || amount > maximum}>{say('Donate money', '捐獻金錢')}</button>
    </form>
    {message && <p role="status">{message}</p>}{failure && <p role="alert">{failure}</p>}
  </section>;
}
