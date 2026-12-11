import { useEffect, useState } from 'react';
import { request } from '../api';
import { useI18n } from '../i18n';

type Hero={id:number;name:string;nameZh:string;rarity:string;attack:number;speed:number;leadership:number;attackGrowth:number;speedGrowth:number;leadershipGrowth:number;enabled:boolean};
type HeroEntry={revision:number;hero:Hero};
type Leader=Omit<Hero,'id'|'enabled'> & {id:string;kills:number;level:number};
type PlayerEdit={version:string;username:string;money:number;kills:number;lands:{id:string;cityId:string;soldiers:{type:string;tier:number;count:number}[]}[];leaders:Leader[]};
const stats=['attack','speed','leadership','attackGrowth','speedGrowth','leadershipGrowth'] as const;

export function ManagementPanel(){
  const {locale,error}=useI18n();const say=(en:string,zh:string)=>locale==='en'?en:zh;
  const [tab,setTab]=useState<'players'|'heroes'>('players');
  const [players,setPlayers]=useState<{id:number;username:string}[]>([]);
  const [heroes,setHeroes]=useState<HeroEntry[]>([]);
  const [id,setId]=useState('');const [player,setPlayer]=useState<PlayerEdit|null>(null);
  const [hero,setHero]=useState<HeroEntry|null>(null);
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
  const labels={attack:say('Attack','攻擊'),speed:say('Speed','速度'),leadership:say('Leadership','統率'),attackGrowth:say('Attack growth','攻擊成長'),speedGrowth:say('Speed growth','速度成長'),leadershipGrowth:say('Leadership growth','統率成長')};
  async function run(task:()=>Promise<void>){setBusy(true);setMessage('');try{await task();}catch(e){setMessage(error(e));}finally{setBusy(false);}}
  useEffect(()=>{void run(async()=>{setPlayers(await request('GET','/api/admin/players'));setHeroes(await request('GET','/api/admin/heroes'));});},[]);
  const leaderFields=(l:Hero|Leader,change:(key:string,value:string|number)=>void)=><div className="admin-fields">
    {(['name','nameZh'] as const).map(k=><label className="field" key={k}>{k==='name'?say('English name','英文名稱'):say('Chinese name','中文名稱')}<input className="input" required maxLength={64} value={l[k]} onChange={e=>change(k,e.target.value)}/></label>)}
    <label className="field">{say('Tier','階級')}<select className="select" value={l.rarity} onChange={e=>change('rarity',e.target.value)}>{(tab==='heroes'?['S','A','B']:['S','A','B','C','D','E']).map(r=><option key={r}>{r}</option>)}</select></label>
    {stats.map(k=><label className="field" key={k}>{labels[k]}<input className="input" type="number" min={k.endsWith('Growth')?0:1} max={k.endsWith('Growth')?100:tab==='heroes'?1000:100000} step={k.endsWith('Growth')?0.1:1} required value={l[k]} onChange={e=>change(k,Number(e.target.value))}/></label>)}
  </div>;
  return <section className="admin-section"><h2>{say('Player and hero management','玩家與英雄管理')}</h2>
    <div className="alliance-actions"><button className="btn" onClick={()=>setTab('players')} aria-pressed={tab==='players'}>{say('Players','玩家編輯')}</button><button className="btn" onClick={()=>setTab('heroes')} aria-pressed={tab==='heroes'}>{say('Hero catalog','英雄名冊')}</button></div>
    <p role="status">{message}</p>
    {tab==='players'?<>
      <label className="field">{say('Player','玩家')}<select className="select" disabled={busy} value={id} onChange={e=>{const next=e.target.value;setId(next);setPlayer(null);if(next)void run(async()=>setPlayer(await request('GET',`/api/admin/players/${next}`)));}}><option value="">—</option>{players.map(p=><option key={p.id} value={p.id}>{p.username}</option>)}</select></label>
      {player&&<form onSubmit={e=>{e.preventDefault();void run(async()=>{setPlayer(await request('POST',`/api/admin/players/${id}`,player));setMessage(say('Player saved.','已儲存玩家。'));});}}><fieldset disabled={busy}>
        <p className="hint">{say('Changes are audited. If gameplay changes this player, reload before saving. Levels follow kill totals. Deployed leaders cannot be removed.','所有修改均會記錄。若玩家狀態已變動，請重新載入後儲存。等級依擊殺數計算，不可移除已部署將領。')}</p>
        <div className="admin-fields">{(['username','money','kills'] as const).map(k=><label className="field" key={k}>{k==='username'?say('Username','玩家名稱'):k==='money'?say('Money','金錢'):say('Kills','擊殺數')}<input className="input" required type={k==='username'?'text':'number'} maxLength={k==='username'?24:undefined} min={0} step={k==='money'?'any':1} value={player[k]} onChange={e=>setPlayer({...player,[k]:k==='username'?e.target.value:Number(e.target.value)})}/></label>)}</div>
        {player.lands.map((land,li)=><details key={land.id}><summary>{say('Land reserves','領地預備兵')} · {land.cityId}</summary><div className="admin-fields">{['INFANTRY','CAVALRY','ARCHER'].flatMap((type,ti)=>[1,2,3,4].map(tier=><label key={type+tier} className="field">{[say('Infantry','步兵'),say('Cavalry','騎兵'),say('Archer','弓兵')][ti]} · {tier}<input className="input" type="number" min={0} max={1000000000} step={1} value={land.soldiers.find(s=>s.type===type&&s.tier===tier)?.count??0} onChange={e=>setPlayer({...player,lands:player.lands.map((l,i)=>i!==li?l:{...l,soldiers:[...l.soldiers.filter(s=>s.type!==type||s.tier!==tier),{type,tier,count:Number(e.target.value)}]})})}/></label>))}</div></details>)}
        {player.leaders.map((l,i)=><details key={l.id||i}><summary>{l.nameZh} · {l.rarity}</summary>{leaderFields(l,(k,v)=>setPlayer({...player,leaders:player.leaders.map((old,j)=>i===j?{...old,[k]:v}:old)}))}<label className="field">{say('Kills','擊殺數')}<input className="input" type="number" min={0} step={1} value={l.kills} onChange={e=>setPlayer({...player,leaders:player.leaders.map((old,j)=>i===j?{...old,kills:Number(e.target.value)}:old)})}/></label><button type="button" className="btn" onClick={()=>setPlayer({...player,leaders:player.leaders.filter((_,j)=>i!==j)})}>{say('Remove from draft','從草稿移除')}</button></details>)}
        <button type="button" className="btn" onClick={()=>setPlayer({...player,leaders:[...player.leaders,{id:'',name:'New leader',nameZh:'新將領',rarity:'C',attack:50,speed:50,leadership:50,attackGrowth:1,speedGrowth:1,leadershipGrowth:1,kills:0,level:1}]})}>{say('Add leader','新增將領')}</button>
        <button className="btn btn--primary">{say('Save player','儲存玩家')}</button><button type="button" className="btn" onClick={()=>void run(async()=>setPlayer(await request('GET',`/api/admin/players/${id}`)))}>{say('Reload and discard draft','重新載入並捨棄草稿')}</button>
      </fieldset></form>}
    </>:<>
      <p className="hint">{say('Fixed templates for future S/A/B recruits. Existing leaders are unchanged. Duplicate recruits are allowed.','S／A／B 新招募使用固定模板。現有將領不變，允許重複招募。')}</p>
      <label className="field">{say('Hero','英雄')}<select className="select" disabled={busy} value={hero?.hero.id??''} onChange={e=>setHero(structuredClone(heroes.find(h=>h.hero.id===Number(e.target.value))??null))}><option value="">—</option>{heroes.map(h=><option key={h.hero.id} value={h.hero.id}>{h.hero.rarity} · {locale==='en'?h.hero.name:h.hero.nameZh}</option>)}</select></label>
      {hero&&<form onSubmit={e=>{e.preventDefault();void run(async()=>{const next=await request<HeroEntry>('POST','/api/admin/heroes',hero);setHero(next);setHeroes(heroes.map(h=>h.hero.id===next.hero.id?next:h));setMessage(say('Hero saved.','已儲存英雄。'));});}}><fieldset disabled={busy}>{leaderFields(hero.hero,(k,v)=>setHero({...hero,hero:{...hero.hero,[k]:v}}))}<label><input type="checkbox" checked={hero.hero.enabled} onChange={e=>setHero({...hero,hero:{...hero.hero,enabled:e.target.checked}})}/>{say('Available for recruitment','可供招募')}</label><button className="btn btn--primary">{say('Save hero','儲存英雄')}</button></fieldset></form>}
    </>}
  </section>;
}
