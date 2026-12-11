import { useEffect, useState } from 'react';
import { request } from '../api';
import { useI18n } from '../i18n';

type Settings={revision:number;circles:number;triangles:number;squares:number;spacing:number;durationDays:number};
type Status={id:string;endsAt:string;ended:boolean;settings:Settings};
export function SeasonPanel(){
  const {locale,error}=useI18n();const say=(en:string,zh:string)=>locale==='en'?en:zh;
  const [status,setStatus]=useState<Status|null>(null),[message,setMessage]=useState(''),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false);
  async function run(work:()=>Promise<void>){setBusy(true);setMessage('');try{await work();}catch(e){setMessage(error(e));}finally{setBusy(false);}}
  useEffect(()=>{void run(async()=>setStatus(await request('GET','/api/admin/season')));},[]);
  const labels={circles:say('Circle cities','圓形城池'),triangles:say('Triangle cities','三角城池'),squares:say('Square cities','方形城池'),spacing:say('Minimum map spacing','地圖最小間距'),durationDays:say('Season days','賽季天數')};
  return <section className="admin-section"><h2>{say('Season and next map','賽季與下季地圖')}</h2><p role="status">{message}</p>{status&&<>
    <p>{status.id} · {say('Ends','結束時間')} {new Date(status.endsAt).toLocaleString(locale==='en'?'en-US':'zh-TW')}</p>
    <p className="hint">{say('Settings apply only to the next season. City counts are multiples of four for equal country regions. At least 32 circle cities keep starting cities surrounded by circles. Spacing controls the map layout; travel time per road is configured below.','設定僅於下季生效。城池數量須為四的倍數以維持國家區域平衡，圓形城至少 32 座以包圍起始城。間距控制地圖配置，每條道路的行軍時間可於下方調整。')}</p>
    <form onSubmit={e=>{e.preventDefault();void run(async()=>{setStatus(await request('POST','/api/admin/season/settings',status.settings));setMessage(say('Next-season settings saved.','已儲存下季設定。'));});}}><fieldset disabled={busy}><div className="admin-fields">{(Object.keys(labels) as (keyof typeof labels)[]).map(k=><label className="field" key={k}>{labels[k]}<input className="input" type="number" required min={k==='circles'?32:k==='spacing'?40:k==='durationDays'?1:4} max={k==='spacing'?160:k==='durationDays'?365:400} step={k==='durationDays'||k==='spacing'?1:4} value={status.settings[k]} onChange={e=>setStatus({...status,settings:{...status.settings,[k]:Number(e.target.value)}})}/></label>)}</div><button className="btn">{say('Save next-season settings','儲存下季設定')}</button></fieldset></form>
    <h3>{say('Restart ended season','重啟已結束賽季')}</h3><p>{say('Keeps accounts, admin access, reports and archived rankings. Resets lands, armies, resources, alliances, leaders and levels. Humans choose a country again. Active battles must finish first.','保留帳號、管理員權限、戰報及歷史排名。領地、軍隊、資源、聯盟、將領與等級將重置，真人玩家須重新選國。進行中的戰鬥須先結束。')}</p>
    <label className="field">{say('Type the season ID to confirm','輸入賽季編號以確認')}<input className="input" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>
    <button className="btn" disabled={busy||!status.ended||confirmation!==status.id} onClick={()=>{if(window.confirm(say('Permanently reset this ended season?','確定永久重置此已結束賽季？')))void run(async()=>{await request('POST','/api/admin/season/restart',{confirmation});window.location.reload();});}}>{say('Start new season','開始新賽季')}</button>
    {!status.ended&&<p className="hint">{say('Available after the season ends.','賽季結束後才可操作。')}</p>}
  </>}</section>;
}
