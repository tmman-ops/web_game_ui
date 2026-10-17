import { useEffect, useState } from 'react';
import { request } from '../api';

interface BotStatus {
  username: string;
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

  useEffect(() => {
    request<AiStatus>('GET', '/api/admin/ai/status')
      .then(setData)
      .catch((e: unknown) => setError(String(e)));
  }, []);

  if (error) return <section className="view"><p className="error">{error}</p></section>;
  if (!data) return <section className="view"><p>載入 AI 狀態…</p></section>;

  return (
    <section className="view">
      <h2>AI 狀態</h2>
      <p>排程器：{data.schedulerEnabled ? '啟用中（每 60 秒檢查）' : '停用'}</p>
      <h3>機器人</h3>
      <table className="table">
        <thead>
          <tr><th>名稱</th><th>下次決策</th></tr>
        </thead>
        <tbody>
          {data.bots.map((b) => (
            <tr key={b.username}>
              <td>{b.username}</td>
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
    </section>
  );
}
