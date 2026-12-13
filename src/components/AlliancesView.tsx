import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { request, type Me, type World } from '../api';
import { useI18n } from '../i18n';
import '../alliances.css';

type Group = { id: number; name: string; countryId: string; leaderId: number; level: number; kills: number; capacity: number; members: number; minimumLevel: number; inviteOnly: boolean };
type Order = { id: number; kind: string; cityId: string; arriveAt: string; expiresAt: string; priority: number; status: string; reason: string };
type Detail = { alliance: Group; members: { userId: number; username: string; bot: boolean; armies: number; soldiers: number; reserves: number; kills: number; level: number }[];
  order: Order | null; responses: { userId: number; username: string; status: string; reason: string; committed: number; available: number; score: number }[];
  assignments: { armyId: string; userId: number; status: string; reason: string }[]; orders: { order: Order; responses: Detail['responses']; assignments: Detail['assignments'] }[] };
type Directory = { alliances: Group[]; membership: number | null; invitations?: { allianceId: number; userId: number; username: string }[] };
const futureTime = () => { const d = new Date(Date.now() + 30 * 60_000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export function AlliancesView({ me, world, admin = false }: { me: Me | null; world: World | null; admin?: boolean }) {
  const { locale, cityName, countryName, num } = useI18n();
  const say = (en: string, zh: string) => locale === 'en' ? en : zh;
  const [directory, setDirectory] = useState<Directory>({ alliances: [], membership: null });
  const [selected, setSelected] = useState<number | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState('ATTACK');
  const [city, setCity] = useState('');
  const [arrival, setArrival] = useState(futureTime);
  const [priority, setPriority] = useState(3);
  const [duration, setDuration] = useState(60);
  const [successor, setSuccessor] = useState('');
  const base = admin ? '/api/admin/alliances' : '/api/alliances';
  const load = useCallback(async () => {
    const next = await request<Directory>('GET', base);
    setDirectory(next);
    setSelected(old => next.alliances.some(a => a.id === old) ? old : next.membership ?? next.alliances[0]?.id ?? null);
  }, [base]);
  useEffect(() => {
    if (!me) return;
    void load().catch(e => setFailure(String(e)));
    const timer = window.setInterval(() => void load().catch(e => setFailure(String(e))), 5000);
    return () => window.clearInterval(timer);
  }, [me?.player.id, load]);
  useEffect(() => {
    let stopped = false;
    setDetail(null);
    if (selected === null) return;
    const refresh = async () => {
      try { const d = await request<Detail>('GET', `${base}/${selected}`); if (!stopped) { setDetail(d); setFailure(''); } }
      catch (e) { if (!stopped) setFailure(String(e)); }
    };
    void refresh(); const timer = window.setInterval(refresh, 5000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [selected, base]);
  async function act(path: string, body: unknown = {}) {
    setBusy(true); setFailure('');
    try {
      await request('POST', path, body); await load();
      if (selected !== null) setDetail(await request<Detail>('GET', `/api/alliances/${selected}`).catch(() => null));
    } catch (e) { setFailure(String(e)); } finally { setBusy(false); }
  }
  const status = (v: string) => locale === 'en' ? v.replaceAll('_', ' ') : ({ ACTIVE: '進行中', COMPLETED: '已完成', CANCELLED: '已取消', EXPIRED: '已過期', INVALIDATED: '目標已失效', ACCEPTED: '接受', PARTIAL: '部分支援', DECLINED: '拒絕', PLANNED: '待出發', MOVING: '行軍中', ARRIVED: '已抵達', FAILED: '失敗', ATTACK: '進攻', ASSEMBLE: '集結', DEFEND: '防守', DONATE: '城防捐款' }[v] ?? v);
  const reason = (v: string) => locale === 'en' ? v : ({
    'Leader objective; AI members assess readiness independently.': '盟主發布目標，AI 成員自主評估整備狀況。',
    'Visible defenders outweigh the coalition; continue training and production.': '可見守軍強於聯軍，繼續練兵及生產。',
    'No idle army with 500 soldiers, three attacks of food and a reachable deadline.': '沒有同時具備 500 名士兵、三次攻擊糧食且能及時抵達的閒置軍隊。',
    'No idle army with 500 soldiers, sufficient food (10 rounds; 15 for large battles) and a reachable deadline.': '沒有同時具備 500 名士兵、10 回合糧食（大型戰鬥為 15 回合）且能及時抵達的閒置軍隊。',
    'No idle army with 500 soldiers, sufficient food (10 rounds; 20 for large battles) and a reachable deadline.': '沒有同時具備 500 名士兵、10 回合糧食（大型戰鬥為 20 回合）且能及時抵達的閒置軍隊。',
    'Contribute ready armies; retain reserves or unavailable armies.': '派出整備完成的軍隊，保留預備隊或無法出動的軍隊。',
    'Ready armies committed to the shared objective.': '整備完成的軍隊已投入共同目標。',
    'Target ownership changed; existing travel continues.': '目標城池歸屬已改變，現有行軍繼續。',
    'Arrival window ended; existing travel and combat continue.': '抵達時限已結束，現有行軍及戰鬥繼續。',
    'Contributing armies reached the objective.': '支援軍隊已抵達目標。',
    'Waiting at staging city for the coordinated departure.': '在集結城等待協同出發時間。',
    'Final leg scheduled for the shared arrival time.': '最後一段行軍將於共同抵達時間完成。',
    'Moving through friendly territory to the staging city.': '正經友方領土前往集結城。',
    'Reached objective; combat remains server-controlled.': '已抵達目標，戰鬥由伺服器控制。',
    'Cannot meet the shared arrival deadline.': '無法趕上共同抵達時限。',
    'Order cancelled; existing travel continues.': '目標已取消，現有行軍繼續。',
    'Army no longer exists.': '軍隊已不存在。',
    'Member left; existing travel continues.': '成員已離開，現有行軍繼續。',
    'Not an AI alliance member.': '不是聯盟的 AI 成員。',
    'Army no longer meets soldier or food requirements.': '軍隊已不符合兵力或糧食要求。',
    'Army entered combat; no retreat or forced movement.': '軍隊已進入戰鬥，不能撤退或強制移動。',
    'No route through friendly cities.': '沒有經友方城池抵達的路線。',
  }[v] ?? v);
  if (!me || !world) return <div className="page"><h1>{say('Alliances', '聯盟')}</h1><p>{say('Sign in to manage your alliance.', '請登入以管理聯盟。')}</p></div>;
  const member = !admin && directory.membership === selected;
  const leader = member && detail?.alliance.leaderId === Number(me.player.id);
  const targets = world.cities.filter(c => kind === 'ATTACK' ? c.countryId !== me.player.countryId : c.countryId === me.player.countryId);
  const orders = detail?.orders ?? [];
  const submitOrder = (e: FormEvent) => { e.preventDefault(); void act(`/api/alliances/${selected}/orders`, { kind, cityId: city, arriveAt: new Date(arrival).toISOString(), priority, expiresAt: new Date(new Date(arrival).getTime() + (kind === 'ATTACK' ? 30_000 : duration * 60_000)).toISOString() }); };
  return <div className="page alliances-page">
    <header className="page__head"><div><h1 className="page__title">{admin ? say('Alliance status · Admin', '聯盟狀態 · 管理員') : say('Alliances', '聯盟')}</h1>
      <p className="page__sub">{say('Shared objectives. Independent judgment.', '共同目標，自主判斷。')}</p></div>
      <span className="alpha-pill">{say('Rules-based AI · no model calls', '規則型 AI · 不呼叫模型')}</span></header>
    <p className="hint">{say('Orders guide AI members; they may contribute partially or decline. Human armies stay under your control.', '命令供 AI 成員評估，可部分支援或拒絕。人類軍隊仍由玩家自行控制。')}</p>
    <p className="hint">{say('Totals include formed armies and land reserves, but exclude unfinished training. Refreshes every 5 seconds.', '總兵力包含已編成軍隊及領地預備兵，不含尚未完成訓練的士兵。每 5 秒更新。')}{admin && say(' Read-only access to all countries.', ' 唯讀查看所有國家。')}</p>
    {failure && <p role="alert" className="error-block">{failure}</p>}
    <div className="alliances-layout">
      <aside className="alliance-card">
        <h2>{admin ? say('All countries’ alliances', '所有國家聯盟') : say('Your country’s alliances', '同國聯盟')}</h2>
        {directory.alliances.length === 0 && <p>{say('No alliances yet. Found the first one.', '尚無聯盟，建立第一個聯盟吧。')}</p>}
        <div className="alliance-list">{directory.alliances.map(g => <button className={`btn ${selected === g.id ? 'btn--primary' : ''}`} key={g.id} onClick={() => { setSelected(g.id); setCity(''); setSuccessor(''); }}>
          <strong>{g.name}</strong><small>{countryName(world.countries.find(c => c.id === g.countryId))} · {say('Level', '等級')} {g.level} · {g.members}/{g.capacity}{directory.membership === g.id ? say(' · Yours', ' · 已加入') : ''}{directory.invitations?.some(i => i.allianceId === g.id && i.userId === Number(me.player.id)) ? say(' · Invited', ' · 邀請待回覆') : ''}</small></button>)}</div>
        {!admin && !directory.membership && <form onSubmit={e => { e.preventDefault(); void act('/api/alliances', { name }); }}>
          <label className="field"><span>{say('Alliance name', '聯盟名稱')}</span><input className="input" required maxLength={48} value={name} onChange={e => setName(e.target.value)} /></label>
          <button className="btn btn--primary" disabled={busy}>{say('Create alliance', '建立聯盟')}</button></form>}
      </aside>
      <section className="alliance-card" aria-label={say('Alliance details', '聯盟詳情')}>
        {!detail ? <p>{say('Choose an alliance to see its members.', '選擇聯盟以查看成員。')}</p> : <>
          <div className="alliance-heading"><h2>{detail.alliance.name}</h2><span>{say('Level', '等級')} {detail.alliance.level} · {num(detail.alliance.kills)} {say('kills', '擊殺')}</span></div>
          <p>{say('Members', '成員')}: {detail.alliance.members}/{detail.alliance.capacity} · {say('Minimum player level', '最低玩家等級')}: {detail.alliance.minimumLevel} · {detail.alliance.inviteOnly ? say('Invitation only', '僅限邀請') : say('Open recruitment', '公開招募')}</p>
          {detail.alliance.members >= detail.alliance.capacity && <p className="hint">{say('Recruitment is full. Existing members keep their place.', '招募已滿，現有成員保留席位。')}</p>}
          {!admin && !directory.membership && <>
            <button className="btn btn--primary" disabled={busy || detail.alliance.members >= detail.alliance.capacity || (detail.alliance.inviteOnly && !directory.invitations?.some(i => i.allianceId === selected && i.userId === Number(me.player.id)))} onClick={() => void act(`/api/alliances/${selected}/join`)}>{directory.invitations?.some(i => i.allianceId === selected && i.userId === Number(me.player.id)) ? say('Accept invitation', '接受邀請') : say('Join alliance', '加入聯盟')}</button>
            {directory.invitations?.some(i => i.allianceId === selected && i.userId === Number(me.player.id)) && <button className="btn" disabled={busy} onClick={() => void act(`/api/alliances/${selected}/decline`)}>{say('Decline invitation', '拒絕邀請')}</button>}
          </>}
          {leader && <section aria-label={say('Recruitment settings', '招募設定')}>
            <h3>{say('Recruitment settings', '招募設定')}</h3>
            <form key={`${selected}-${detail.alliance.minimumLevel}-${detail.alliance.inviteOnly}`} className="alliance-actions" onSubmit={e => {
              e.preventDefault(); const data = new FormData(e.currentTarget);
              void act(`/api/alliances/${selected}/recruitment`, { minimumLevel: Number(data.get('minimumLevel')), inviteOnly: data.has('inviteOnly') });
            }}>
              <label className="field"><span>{say('Minimum player level', '最低玩家等級')}</span><input className="input" name="minimumLevel" type="number" min={1} max={50} required defaultValue={detail.alliance.minimumLevel} /></label>
              <label><input name="inviteOnly" type="checkbox" defaultChecked={detail.alliance.inviteOnly} /> {say('Invitation only', '僅限邀請')}</label>
              <button className="btn" disabled={busy}>{say('Save settings', '儲存設定')}</button>
            </form>
            <form className="alliance-actions" onSubmit={e => { e.preventDefault(); const data = new FormData(e.currentTarget); void act(`/api/alliances/${selected}/invite`, { username: data.get('username') }); }}>
              <label className="field"><span>{say('Player username', '玩家名稱')}</span><input className="input" name="username" required maxLength={24} /></label>
              <button className="btn" disabled={busy || detail.alliance.members >= detail.alliance.capacity}>{say('Send invitation', '發送邀請')}</button>
            </form>
            <p className="hint">{say('Invitations require acceptance and do not reserve a place. Minimum level still applies. Removing a member cancels alliance assignments, not travel already underway; they need a new invitation to rejoin.', '邀請需對方接受，不預留席位，仍須符合最低等級。移除成員會取消聯盟任務，但不取消已開始的行軍；再次加入須重新邀請。')}</p>
            {directory.invitations?.filter(i => i.allianceId === selected).map(i => <p key={i.userId}>{say('Invited', '已邀請')}: {i.username}</p>)}
          </section>}
          <p>{say('Total soldiers', '總兵力')}: <strong>{num(detail.members.reduce((n,m) => n+m.soldiers+m.reserves,0))}</strong></p>
          <div className="alliance-table"><table><thead><tr><th>{say('Member', '成員')}</th><th>{say('Role', '身分')}</th><th>{say('Armies', '軍隊')}</th><th>{say('Deployed', '已編成')}</th><th>{say('Reserves', '預備兵')}</th><th>{say('Total', '總數')}</th><th>{say('Lifetime soldier kills', '累計士兵擊殺')}</th></tr></thead><tbody>
            {detail.members.map(m => <tr key={m.userId}><th>{m.username}{m.bot ? ' · AI' : ''}<small> · {say('Level','等級')} {m.level}</small>{leader && m.userId !== detail.alliance.leaderId && <button className="btn" disabled={busy} onClick={() => { if (window.confirm(say(`Remove ${m.username} from this alliance?`, `確定從聯盟移除 ${m.username}？`))) void act(`/api/alliances/${selected}/kick`, { userId: m.userId }); }}>{say('Remove', '移除')}</button>}</th><td>{m.userId === detail.alliance.leaderId ? say('Leader', '盟主') : say('Member', '成員')}</td><td>{m.armies}</td><td>{num(m.soldiers)}</td><td>{num(m.reserves)}</td><td>{num(m.soldiers+m.reserves)}</td><td>{num(m.kills)}</td></tr>)}
          </tbody></table></div>
          {member && <div className="alliance-actions"><button className="btn" disabled={busy} onClick={() => void act('/api/alliances/leave')}>{say('Leave alliance', '離開聯盟')}</button>
            {leader && detail.members.length > 1 && <><label className="field"><span>{say('New leader', '新盟主')}</span><select className="select" value={successor} onChange={e => setSuccessor(e.target.value)}><option value="">—</option>{detail.members.filter(m => m.userId !== Number(me.player.id)).map(m => <option key={m.userId} value={m.userId}>{m.username}{m.bot ? ' · AI' : ''}</option>)}</select></label>
              <button className="btn" disabled={busy || !successor} onClick={() => void act(`/api/alliances/${selected}/leader`, { userId: Number(successor) })}>{say('Transfer leadership', '移交盟主')}</button></>}
          </div>}
          {!admin && !member && <p className="hint">{say('Join to read objectives and member responses.', '加入後可閱讀目標及成員回應。')}</p>}
        </>}
      </section>
    </div>
    {(admin || member) && detail && <section className="alliance-card alliance-orders" aria-label={say('Order channel', '命令頻道')}>
      <h2>{say('Order channel', '命令頻道')}</h2>
      {leader && <form onSubmit={submitOrder} className="alliance-order-form">
        <label className="field"><span>{say('Objective', '目標類型')}</span><select className="select" value={kind} onChange={e => { setKind(e.target.value); setCity(''); }}>{['ASSEMBLE', 'ATTACK', 'DEFEND', 'DONATE'].map(v => <option key={v} value={v}>{status(v)}</option>)}</select></label>
        <label className="field"><span>{say('Target city', '目標城池')}</span><select required className="select" value={city} onChange={e => setCity(e.target.value)}><option value="">—</option>{targets.map(c => <option key={c.id} value={c.id}>{cityName(c)}</option>)}</select></label>
        <label className="field"><span>{kind === 'DONATE' ? say('Target funding time (local)', '目標籌款時間（本地時間）') : say('Arrive by (local time)', '抵達時間（本地時間）')}</span><input required className="input" type="datetime-local" value={arrival} onChange={e => setArrival(e.target.value)} /></label>
        {kind !== 'ATTACK' && <label className="field"><span>{kind === 'DONATE' ? say('Grace period (minutes)', '延長籌款（分鐘）') : say('Hold after arrival (minutes)', '抵達後維持（分鐘）')}</span><input className="input" type="number" min={1} max={10080} required value={duration} onChange={e => setDuration(Number(e.target.value))} /></label>}
        <label className="field"><span>{say('Priority', '優先度')}</span><select className="select" value={priority} onChange={e => setPriority(Number(e.target.value))}>{[1, 2, 3, 4, 5].map(p => <option key={p} value={p}>{p}</option>)}</select></label>
        <button className="btn btn--primary" disabled={busy}>{say('Publish objective', '發布目標')}</button>
        <p className="hint">{say('Up to 10 concurrent objectives. Unassigned armies consider higher priorities first. Defence and assembly remain active until expiry; reinforcements can join during that period. Existing travel cannot be recalled.', '最多同時 10 項目標。未分配軍隊優先考慮高優先度。防守與集結持續至到期，期間可增援；已出發行軍不能召回。')}</p>
      </form>}
      {!orders.length && <p>{say('No active objectives.', '目前沒有進行中的目標。')}</p>}
      {orders.map(({order, responses, assignments}) => <article key={order.id} className="alliance-card">
        <div className="alliance-objective"><div><strong>{status(order.kind)} · {cityName(world.cities.find(c => c.id === order.cityId))}</strong><p>{new Date(order.arriveAt).toLocaleString(locale === 'en' ? 'en-US' : 'zh-TW')} · {say('Priority', '優先度')} {order.priority}</p></div><span className="alpha-pill">{status(order.status)}</span>
          {leader && order.status === 'ACTIVE' && <button className="btn" disabled={busy} onClick={() => void act(`/api/alliances/${selected}/orders/${order.id}/cancel`)}>{say('Cancel objective', '取消目標')}</button>}</div>
        <p>{say('Expires', '到期')}: {new Date(order.expiresAt).toLocaleString(locale === 'en' ? 'en-US' : 'zh-TW')}</p>
        <p className="hint">{reason(order.reason)}</p>
        {order.kind === 'DONATE' ? <p>{say('Donate from this city’s inner view. AI members weigh this request at their next economy decision and keep money for recruitment and training. Donations pause during battle.', '請從目標城池的城內頁面捐款。AI 成員會於下一次經濟決策評估此請求，並保留招募與訓練預算。戰鬥期間暫停捐款。')}</p> : responses.length === 0 && <p role="status">{say('Waiting for AI assessment. Human armies are never scheduled automatically.', '等待 AI 評估。人類軍隊不會被自動調動。')}</p>}
        <div className="alliance-responses">{responses.map(r => <article key={r.userId} className="alliance-response"><div className="alliance-heading"><strong>{r.username}</strong><span className={`alliance-status alliance-status--${r.status.toLowerCase()}`}>{status(r.status)}</span></div>
          <p>{r.committed}/{r.available} {say('armies committed', '支援軍隊')} · {say('Readiness score', '整備評分')} {Math.round(r.score)}</p><p className="hint">{reason(r.reason)}</p></article>)}</div>
        {assignments.length > 0 && <details><summary>{say('Army assignments', '軍隊任務')} ({assignments.length})</summary><ul>{assignments.map(a => <li key={a.armyId}><code>{a.armyId.slice(0, 8)}</code> · {status(a.status)} · {reason(a.reason)}</li>)}</ul></details>}
      </article>)}
    </section>}
  </div>;
}
