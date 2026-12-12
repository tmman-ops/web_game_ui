import { useEffect, useState } from 'react';
import { request, type Country } from '../api';

interface BotStatus {
  username: string;
  personality: string;
  next_decision_at: string;
  created_at: string;
}

interface Action {
  kind: string;
  reason: string;
  arguments?: Record<string, unknown>;
}

interface Decision {
  username: string;
  due_at: string;
  decided_at: string | null;
  status: string;
  reason: string | null;
  actions?: Action[] | string | null;
}

interface AiStatus {
  bots: BotStatus[];
  recentDecisions: Decision[];
  schedulerEnabled: boolean;
}

export function AiStatusView() {
  const [data, setData] = useState<AiStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'status' | 'add'>('status');
  const [count, setCount] = useState(10);
  const [countryId, setCountryId] = useState('');
  const [countries, setCountries] = useState<Country[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const personalities: Record<string, string> = {
    BALANCED: '均衡派', VANGUARD: '步兵派', GUARDIAN: '守城派', BUILDER: '建設派',
    MERCHANT: '經商派', EXPANDER: '拓荒派', LOYALIST: '協作派', TACTICIAN: '戰術派', RIDER: '騎兵派', ARCHER: '弓兵派',
  };

  async function addPlayers() {
    if (!data || busy) return;
    setBusy(true); setMessage('');
    const targetCount = data.bots.length + count;
    try {
      const result = await request<{ bots: number }>('POST', '/api/admin/ai/population', { targetCount, countryId: countryId || null });
      setMessage(`AI 總人數已達 ${result.bots}。新玩家已加入自動排程。`);
      setData(await request<AiStatus>('GET', '/api/admin/ai/status'));
    } catch (e) {
      setMessage(`未能確認結果：${String(e)}。請重新整理確認人數後再操作，以免重複新增。`);
    } finally { setBusy(false); }
  }

  useEffect(() => {
    request<{ countries: Country[] }>('GET', '/api/world')
      .then(world => setCountries(world.countries.filter(c => c.cityCount > 0)))
      .catch((e: unknown) => setError(String(e)));
    request<AiStatus>('GET', '/api/admin/ai/status')
      .then(setData)
      .catch((e: unknown) => setError(String(e)));
  }, []);

  if (error) return <section className="view"><p className="error">{error}</p></section>;
  if (!data) return <section className="view"><p>載入 AI 狀態…</p></section>;

  return (
    <section className="view">
      <h2>AI 狀態</h2>
      <div role="tablist" aria-label="AI 管理">
        <button role="tab" aria-selected={tab === 'status'} onClick={() => setTab('status')}>玩家與決策</button>
        <button role="tab" aria-selected={tab === 'add'} onClick={() => setTab('add')}>批量新增 AI</button>
      </div>
      {tab === 'add' ? <div role="tabpanel">
        <h3>批量新增 AI 玩家</h3>
        <p>目前 {data.bots.length} 位 AI。每次可新增 1–50 位，上限 1000 位。</p>
        <p>使用相同的新玩家註冊流程：可指定國家或自動平衡分配，正常起始資源，不額外贈送軍隊。每 30 分鐘決策，新玩家按 3 分鐘間隔開始。</p>
        <p>性格獨立隨機分配（各 10%，建立後固定）：{Object.values(personalities).join('、')}。影響建設、兵種、訓練數量及聯盟參與。</p>
        <form onSubmit={e => { e.preventDefault(); void addPlayers(); }}>
          <label>加入國家 <select value={countryId} onChange={e => setCountryId(e.target.value)} disabled={busy}>
            <option value="">自動平衡分配</option>
            {countries.map(c => <option key={c.id} value={c.id}>{c.nameZh}</option>)}
          </select></label>
          <label>新增人數 <input type="number" min="1" max={Math.min(50, 1000 - data.bots.length)} required value={count} onChange={e => setCount(Number(e.target.value))} disabled={busy} /></label>
          <p>新增後目標總人數：{data.bots.length + count}（重試相同目標不會重複建立）</p>
          <button type="submit" disabled={busy || count < 1 || count > 50 || !Number.isInteger(count) || data.bots.length + count > 1000}>{busy ? '建立中…' : '建立 AI 玩家'}</button>
        </form>
        <p role="status">{message}</p>
      </div> : <div role="tabpanel">
      <p>排程器：{data.schedulerEnabled ? '啟用中（每 60 秒檢查）' : '停用'}</p>
      <h3>機器人</h3>
      <table className="table">
        <thead>
          <tr><th>名稱</th><th>性格</th><th>下次決策</th></tr>
        </thead>
        <tbody>
          {data.bots.map((b) => (
            <tr key={b.username}>
              <td>{b.username}</td>
              <td>{personalities[b.personality] ?? b.personality}</td>
              <td>{new Date(b.next_decision_at).toLocaleString('zh-Hant')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>最近決策（上次行動）</h3>
      {data.recentDecisions.map((d, i) => (
        <div key={i} style={{ marginBottom: 12, padding: 8, background: '#f7f4ee', borderRadius: 4 }}>
          <div><strong>{d.username}</strong> — {d.status} — {d.reason ?? '—'}</div>
          <div style={{ fontSize: '0.9em', color: '#666' }}>
            {d.decided_at ? new Date(d.decided_at).toLocaleString('zh-Hant') : '—'}
          </div>
          {(() => {
            let acts: Action[] = [];
            if (typeof d.actions === 'string') {
              try { acts = JSON.parse(d.actions); } catch { acts = []; }
            } else if (Array.isArray(d.actions)) {
              acts = d.actions;
            }
            return acts.length > 0 ? (
              <ul style={{ margin: '6px 0 0 16px' }}>
                {acts.map((a, j) => (
                  <li key={j}>{a.kind}: {a.arguments?.type ? `建造 ${String(a.arguments.type)}` : a.reason}</li>
                ))}
              </ul>
            ) : null;
          })()}
        </div>
      ))}
      </div>}
    </section>
  );
}
