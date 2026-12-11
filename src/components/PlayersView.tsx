import { useEffect, useState } from 'react';
import { request } from '../api';
import { useI18n } from '../i18n';

interface PlayerSummary {
  username: string;
  countryId: string;
  money: number;
  lands: number;
  level: number;
  kills: number;
  bot: boolean;
}

interface LandDetail {
  id: string;
  cityId: string;
  wood: number;
  iron: number;
  food: number;
  soldiers: unknown[];
  buildings: { type: string; level: number }[];
}

interface PlayerDetail {
  username: string;
  bot: boolean;
  countryId: string;
  state: {
    money: number;
    lands: LandDetail[];
    level: number;
    kills: number;
    leaders: unknown[];
  };
  armies?: unknown[] | null;
}

const AI_NAMES: Record<string, string> = {
  FourBannersAI01: '青龍AI一號',
  FourBannersAI02: '朱雀AI二號',
  FourBannersAI03: '白虎AI三號',
  FourBannersAI04: '玄武AI四號',
  FourBannersAI05: '青龍AI五號',
  FourBannersAI06: '朱雀AI六號',
  FourBannersAI07: '白虎AI七號',
  FourBannersAI08: '玄武AI八號',
  FourBannersAI09: '青龍AI九號',
  FourBannersAI10: '朱雀AI十號',
};

const COUNTRY_ZH: Record<string, string> = {
  azure: '青龍國',
  vermilion: '朱雀國',
  white: '白虎國',
  black: '玄武國',
};

export function PlayersView({ myCountry, isAdmin }: { myCountry: string | null; isAdmin?: boolean }) {
  const { num } = useI18n();
  const [players, setPlayers] = useState<PlayerSummary[]>([]);
  const [details, setDetails] = useState<PlayerDetail[] | null>(null);
  const [tab, setTab] = useState<'all' | 'country'>('all');
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => request<PlayerSummary[]>('GET', '/api/players')
      .then(next => { if (active) { setPlayers(next); setError(null); } })
      .catch((e: unknown) => { if (active) setError(String(e)); });
    void load();
    const timer = window.setInterval(load, 30_000);
    if (isAdmin) {
      request<PlayerDetail[]>('GET', '/api/admin/players/detail')
        .then(setDetails)
        .catch(() => setDetails(null));
    }
    return () => { active = false; window.clearInterval(timer); };
  }, [isAdmin]);

  const shown = tab === 'country' && myCountry
    ? players.filter((p) => p.countryId === myCountry)
    : players;

  const displayName = (p: PlayerSummary) =>
    p.bot ? (AI_NAMES[p.username] ?? p.username) : p.username;

  const detailFor = (username: string) => details?.find((d) => d.username === username);

  return (
    <section className="view">
      <h2>玩家</h2>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button className={tab === 'all' ? 'btn btn--primary' : 'btn'} onClick={() => setTab('all')}>全部</button>
        <button className={tab === 'country' ? 'btn btn--primary' : 'btn'} onClick={() => setTab('country')}>本國</button>
      </div>
      {error && <p className="error">{error}</p>}
      <table className="table">
        <thead>
          <tr><th>名稱</th><th>國家</th><th>金錢</th><th>領地</th><th>等級</th><th>擊殺</th><th>AI</th>{isAdmin && <th></th>}</tr>
        </thead>
        <tbody>
          {shown.map((p) => {
            const d = detailFor(p.username);
            const open = expanded === p.username;
            return (
              <>
                <tr key={p.username}>
                  <td>{displayName(p)}</td>
                  <td>{COUNTRY_ZH[p.countryId] ?? p.countryId}</td>
                  <td className="num">{num(Math.floor(p.money))}</td>
                  <td>{p.lands}</td>
                  <td>{p.level}</td>
                  <td>{p.kills}</td>
                  <td>{p.bot ? 'AI' : ''}</td>
                  {isAdmin && (
                    <td>
                      <button className="btn" onClick={() => setExpanded(open ? null : p.username)}>
                        {open ? '收起' : '詳情'}
                      </button>
                    </td>
                  )}
                </tr>
                {isAdmin && open && d && (
                  <tr key={p.username + '-detail'}>
                    <td colSpan={8}>
                      <div style={{ padding: 8, background: '#f7f4ee' }}>
                        <strong>領地詳情</strong>
                        {((typeof d.state === 'string' ? (() => { try { return JSON.parse(d.state); } catch { return {}; } })() : d.state)?.lands ?? []).map((land: any) => (
                          <div key={land.id || land.cityId} style={{ marginTop: 6, borderTop: '1px solid #ddd', paddingTop: 4 }}>
                            <div><strong>城市 {land.cityId}</strong></div>
                            <div>資源：木 {Math.floor(Number(land.wood) || 0)} / 鐵 {Math.floor(Number(land.iron) || 0)} / 糧 {Math.floor(Number(land.food) || 0)}</div>
                            <div>建築：{(land.buildings ?? []).map((b: any) => `${b.type} Lv${b.level}`).join('、') || '無'}</div>
                            <div>士兵：{(() => {
                              const tiers = [0,0,0,0];
                              for (const s of (land.soldiers ?? [])) {
                                const t = (s.tier || 1) - 1;
                                if (t >= 0 && t < 4) tiers[t] += Number(s.count) || 0;
                              }
                              const total = tiers.reduce((a,b)=>a+b,0);
                              return `T1 ${tiers[0]} / T2 ${tiers[1]} / T3 ${tiers[2]} / T4 ${tiers[3]}（共 ${total}）`;
                            })()}</div>
                          </div>
                        ))}
                        <div>將領：{d.state.leaders?.length ?? 0}</div>
                        <div>軍隊：{d.armies?.length ?? 0} 支</div>
                      </div>
                    </td>
                  </tr>
                )}
              </>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
