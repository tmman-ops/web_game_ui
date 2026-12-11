import { useEffect, useMemo, useRef, useState } from 'react';
import { api, request, type Catalog, type City, type CityArmy, type Leader, type Me } from '../api';
import { useI18n } from '../i18n';
import { ResourceIcon, UiIcon } from '../art/icons';
import { attackMultiplier, cooldownRemaining, soldierCapacity } from '../economy';
import { RARITY_COLORS, RARITY_ORDER } from '../theme';
import { EmptyState, FeedbackLine, Loading, StatBar, useFeedback, useNow } from './common';
import type { ActionResult } from '../useGame';

interface Props {
  me: Me | null;
  catalog: Catalog | null;
  cities: Map<string, City>;
  act: (command: () => Promise<Me>) => Promise<ActionResult>;
  busy: boolean;
  recruitCityId?: string;
}

export function LeadersView({ me, catalog, cities, act, busy, recruitCityId }: Props) {
  const { t, num, cityName, duration, error, leaderName, locale } = useI18n();
  const [feedback, setFeedback] = useFeedback();
  const now = useNow();
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const [armies, setArmies] = useState<CityArmy[] | null>(null);
  const [locationError, setLocationError] = useState(false);
  useEffect(() => {
    if (!me || recruitCityId) return;
    let active = true;
    const load = () => api.armies().then(next => { if (active) { setArmies(next); setLocationError(false); } })
      .catch(() => { if (active) setLocationError(true); });
    void load();
    const timer = window.setInterval(load, 3000);
    return () => { active = false; window.clearInterval(timer); };
  }, [me?.player.id, recruitCityId]);
  const location = (leader: Leader) => {
    const say = (en: string, zh: string) => locale === 'en' ? en : zh;
    if (locationError) return say('Location unavailable', '無法取得位置');
    if (!armies) return say('Loading location…', '正在載入位置…');
    const army = armies.find(a => a.leaderId === leader.id);
    if (!army) return say('Available · can form an army in any of your lands', '待命 · 可在任一自有領地編成軍隊');
    const city = cities.get(army.cityId);
    const from = city ? cityName(city) : army.cityId;
    if (army.destinationCityId && army.arrivesAt) {
      const target = cities.get(army.destinationCityId);
      const to = target ? cityName(target) : army.destinationCityId;
      const waiting = army.departsAt && Date.parse(army.departsAt) > now;
      return `${say(waiting ? 'Awaiting departure' : 'Marching', waiting ? '等待出發' : '行軍中')} · ${from} → ${to} · ${say('Arrival', '抵達')} ${new Date(army.arrivesAt).toLocaleTimeString(locale === 'en' ? 'en-US' : 'zh-TW')}`;
    }
    return `${city?.battleActive ? say('In battle', '戰鬥中') : army.arrivesAt ? say('Moving inside city', '城內移動中') : say('Stationed', '駐守')} · ${from}`;
  };
  const recruitCities = useMemo(() => {
    if (!me) return [];
    return [...cities.values()].filter(c => c.id === recruitCityId && c.countryId === me.player.countryId);
  }, [me, cities, recruitCityId]);
  const [cityId, setCityId] = useState<string>('');
  useEffect(() => {
    if (!recruitCities.some((c) => c.id === cityId)) setCityId(recruitCities[0]?.id ?? '');
  }, [recruitCities, cityId]);

  const sorted = useMemo(
    () =>
      [...(me?.leaders ?? [])].sort(
        (a, b) => rarityRank(a.rarity) - rarityRank(b.rarity) || b.level - a.level || a.name.localeCompare(b.name),
      ),
    [me?.leaders],
  );

  if (!me || !catalog) return <div className="page"><Loading label={t('common.loading')} /></div>;

  const remaining = cooldownRemaining(me.recruitAvailableAt, now);
  let reason: string | null = null;
  if (recruitCities.length === 0) reason = t('leaders.reasonNoLand');
  else if (me.leaders.length >= catalog.maxLeaders) reason = t('leaders.reasonMax', { max: catalog.maxLeaders });
  else if (remaining > 0) reason = t('leaders.reasonCooldown');
  else if (me.player.money < catalog.recruitCost) reason = t('leaders.reasonFunds');

  const recruit = async () => {
    const before = new Set(me.leaders.map((l) => l.id));
    const result = await act(() => api.recruit(cityId));
    if (result.ok) {
      const fresh = result.me.leaders.filter((l) => !before.has(l.id));
      setNewIds(new Set(fresh.map((l) => l.id)));
      setFeedback({ kind: 'ok', text: t('leaders.recruited', { name: fresh[0] ? leaderName(fresh[0]) : '' }) });
    } else {
      setFeedback({ kind: 'error', text: error(result.error) });
    }
  };

  const cooldownPct = catalog.recruitCooldownSeconds > 0 ? (1 - remaining / catalog.recruitCooldownSeconds) * 100 : 100;

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1 className="page__title">{recruitCityId ? (locale === 'en' ? 'Tavern · Recruit a leader' : '酒館 · 招募將領') : (locale === 'en' ? 'My profile' : '個人資料')}</h1>
          <p className="page__sub">
            <span className="count-tag">{t('leaders.count', { count: me.leaders.length, max: catalog.maxLeaders })}</span>
            <span className="page__sub-note">{t('alpha.leaders')}</span>
          </p>
        </div>
      </div>

      {!recruitCityId && <section className="city-formation"><h2>{me.player.username} · {locale === 'en' ? 'Level' : '等級'} {me.player.level}</h2>
        <p>{locale === 'en' ? 'Total kills / next level' : '累計擊殺／下級門檻'}: {num(me.player.kills)} / {num(me.player.nextLevelKills)}</p>
        <p>{locale === 'en' ? 'Daily money' : '每日金錢'}: {num(me.player.dailyMoney)} · {locale === 'en' ? 'Lands' : '領地'}: {me.lands.length}</p>
        <p>{locale === 'en' ? 'Recruit leaders at a friendly city’s tavern.' : '可於友方城池的酒館招募將領。'}</p>
      </section>}
      {recruitCityId && <section className="recruit-panel" aria-labelledby="recruit-title">
        <div className="recruit-panel__seal" aria-hidden="true">
          <span>募</span>
        </div>
        <div className="recruit-panel__main">
          <h2 id="recruit-title">{t('leaders.recruit')}</h2>
          <div className="recruit-panel__row">
            <label className="field field--inline">
              <span className="field__label">{t('leaders.recruitFrom')}</span>
              <select className="select" value={cityId} onChange={(e) => setCityId(e.target.value)} disabled={recruitCities.length === 0}>
                {recruitCities.length === 0 && <option value="">—</option>}
                {recruitCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {cityName(c)}
                  </option>
                ))}
              </select>
            </label>
            <div className="recruit-panel__cost">
              <span className="field__label">{t('leaders.cost')}</span>
              <span className={`cost-inline${me.player.money < catalog.recruitCost ? ' is-short' : ''}`}>
                <ResourceIcon kind="money" size={16} /> <span className="num">{num(catalog.recruitCost)}</span>
              </span>
            </div>
            <div className="recruit-panel__cooldown">
              <span className="field__label">
                <UiIcon kind="clock" size={13} /> {remaining > 0 ? t('leaders.cooldown', { time: duration(remaining) }) : t('leaders.ready')}
              </span>
              <span className="meter meter--cooldown" aria-hidden="true">
                <span style={{ width: `${Math.max(0, Math.min(100, cooldownPct))}%` }} />
              </span>
            </div>
            <button type="button" className="btn btn--primary" disabled={!!reason || busy || !cityId} onClick={recruit} aria-describedby="recruit-reason">
              {t('leaders.recruitButton')}
            </button>
          </div>
          <p id="recruit-reason" className={reason ? 'hint hint--warn' : 'hint'}>
            {reason ?? t('leaders.cooldownInfo', { time: duration(catalog.recruitCooldownSeconds) })}
          </p>
          <FeedbackLine feedback={feedback} onDismiss={() => setFeedback(null)} />
        </div>
      </section>}

      {!recruitCityId && (sorted.length === 0 ? (
        <EmptyState title={t('leaders.empty')}>{t('leaders.emptyHint')}</EmptyState>
      ) : (
        <ul className="leader-grid">
          {sorted.map((l) => (
            <LeaderCard key={l.id} leader={l} isNew={newIds.has(l.id)} location={location(l)} dismiss={async()=>{
              if(!window.confirm(locale==='en'?`Permanently dismiss ${leaderName(l)}?`:`永久解僱 ${leaderName(l)}？`))return;
              const result=await act(()=>request<Me>('POST',`/api/leaders/${l.id}/dismiss`));
              if(!result.ok)setFeedback({kind:'error',text:error(result.error)});
            }} disabled={busy||!armies||armies.some(a=>a.leaderId===l.id)} />
          ))}
        </ul>
      ))}
      {!recruitCityId && <FeedbackLine feedback={feedback} onDismiss={()=>setFeedback(null)} />}
    </div>
  );
}

function rarityRank(r: string) {
  const i = RARITY_ORDER.indexOf(r.toUpperCase());
  return i === -1 ? RARITY_ORDER.length : i;
}

function LeaderCard({ leader, isNew, location, dismiss, disabled }: { leader: Leader; isNew: boolean; location: string; dismiss:()=>void; disabled:boolean }) {
  const { t, num, leaderName, locale } = useI18n();
  const color = RARITY_COLORS[leader.rarity.toUpperCase()] ?? '#7d7466';
  const ref = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    if (isNew) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [isNew]);
  const alt = locale === 'zh-Hant' ? leader.name : leader.nameZh;
  const stats: { key: 'attack' | 'speed' | 'leadership'; value: number; growth: number; note: string }[] = [
    { key: 'attack', value: leader.attack, growth: leader.attackGrowth, note: t('leaders.attackMult', { value: num(attackMultiplier(leader.attack), 2) }) },
    { key: 'speed', value: leader.speed, growth: leader.speedGrowth, note: t('leaders.speedNote') },
    { key: 'leadership', value: leader.leadership, growth: leader.leadershipGrowth, note: t('leaders.capacity', { value: num(soldierCapacity(leader.leadership)) }) },
  ];
  return (
    <li ref={ref} className={`leader-card rarity-${leader.rarity.toUpperCase()}${isNew ? ' is-new' : ''}`} style={{ ['--rarity' as string]: color }}>
      <div className="leader-card__head">
        <span className="rarity-seal" aria-label={t('leaders.rarity', { r: leader.rarity })}>
          {leader.rarity}
        </span>
        <div className="leader-card__names">
          <h3>{leaderName(leader)}</h3>
          {alt && <span className="leader-card__alt">{alt}</span>}
        </div>
        <span className="leader-card__level">{t('leaders.level', { level: leader.level })}</span>
        {isNew && <span className="tag tag--new">{t('leaders.new')}</span>}
      </div>
      <p className="hint" style={{ padding: '0 16px' }}>
        <strong>{location}</strong><br />
        {locale === 'en' ? 'Kills / next level' : '擊殺／下級門檻'}: {num(leader.kills)} / {num(leader.nextLevelKills)}
        <br />{locale === 'en' ? 'All three abilities grow on level-up. Fractional growth accumulates across levels.' : '升級時三項能力均會成長，小數成長會跨等級累計。'}
      </p>
      <button className="btn" disabled={disabled} onClick={dismiss}>{locale==='en'?'Dismiss leader':'解僱將領'}</button>
      <dl className="leader-stats">
        {stats.map((s) => (
          <div key={s.key} className="leader-stat">
            <dt>{t(`leaders.${s.key}`)}</dt>
            <dd>
              <span className="leader-stat__value num">{num(s.value, 1)}</span>
              <StatBar value={s.value} max={150} color={color} />
              <span className="leader-stat__growth num">{t('leaders.growth', { value: num(s.growth, 2) })}</span>
              <span className="leader-stat__note">{s.note}</span>
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}
