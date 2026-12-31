import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { api, request, type Land } from './api';
import { useI18n } from './i18n';
import { useGame } from './useGame';
import { countryColors } from './theme';
import { BrandMark } from './art/icons';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar, TopBar, type View } from './components/Shell';
import { WorldView } from './components/WorldView';
import { LandsView } from './components/LandsView';
import { LeadersView } from './components/LeadersView';
import { ErrorBlock, Loading } from './components/common';
import { AdminView } from './components/AdminView';
import { BattleSandbox } from './components/BattleSandbox';
import { PlayersView } from './components/PlayersView';
import { AiStatusView } from './components/AiStatusView';
import { AlliancesView } from './components/AlliancesView';
import { CityView } from './components/CityView';
import { ReportsView } from './components/ReportsView';
import { RankingsView } from './components/RankingsView';
import type { Army, Gate } from './battle/types';

const VIEWS: View[] = ['world', 'lands', 'profile', 'barracks', 'city', 'sandbox', 'admin', 'players', 'ai', 'alliances', 'reports', 'allianceStatus', 'rankings'];

function viewFromHash(): View {
  const h = window.location.hash.replace(/^#\/?/, '');
  if (h === 'leaders') return 'profile';
  if (h === 'barracks') return 'lands';
  return (VIEWS as string[]).includes(h) ? (h as View) : 'world';
}

export function App() {
  const { t, error, locale } = useI18n();
  const [landError, setLandError] = useState('');
  const [joining,setJoining]=useState(false);
  const game = useGame();
  const { session, world, me, catalog } = game;
  const [view, setViewState] = useState<View>(viewFromHash);
  const [guest, setGuest] = useState(false);
  const [landId, setLandId] = useState<string | null>(null);
  const [cityId, setCityId] = useState<string | null>(null);
  const [cityInitialised, setCityInitialised] = useState(false);
  const [scenario, setScenario] = useState<{ armies: Army[]; gates: Gate[]; key: number } | null>(null);

  const setView = useCallback((v: View) => {
    setViewState(v);
    if (window.location.hash !== `#/${v}`) window.history.replaceState(null, '', `#/${v}`);
  }, []);

  useEffect(() => {
    const onHash = () => setViewState(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const authenticated = !!session?.authenticated;

  // Anonymous users can only use the world view.
  useEffect(() => {
    if (session && !authenticated && view !== 'world') setView('world');
  }, [session, authenticated, view, setView]);

  // Keep a valid selected land.
  useEffect(() => {
    if (!me) return;
    if (!landId || !me.lands.some((l) => l.id === landId)) setLandId(me.lands[0]?.id ?? null);
  }, [me, landId]);

  // Start the inspector on the player's first land city.
  useEffect(() => {
    if (cityInitialised || !me || !world) return;
    setCityInitialised(true);
    if (!cityId && me.lands[0]) setCityId(me.lands[0].cityId);
  }, [me, world, cityId, cityInitialised]);

  useEffect(() => {
    if (!authenticated) setCityInitialised(false);
  }, [authenticated]);

  const cities = useMemo(() => new Map((world?.cities ?? []).map((c) => [c.id, c])), [world]);
  const colors = useMemo(() => countryColors(world?.countries ?? []), [world]);
  const landByCity = useMemo(() => {
    const m = new Map<string, Land>();
    for (const l of me?.lands ?? []) m.set(l.cityId, l);
    return m;
  }, [me]);
  const land = me?.lands.find((l) => l.id === landId) ?? null;

  if (!session) {
    return (
      <div className="boot">
        <BrandMark size={48} />
        <h1>{t('brand.name')}</h1>
        {game.bootError ? (
          <ErrorBlock message={`${t('boot.failed')} ${error(game.bootError)}`} onRetry={game.retryBoot} />
        ) : (
          <Loading label={t('boot.loading')} />
        )}
      </div>
    );
  }

  if (!authenticated && !guest) {
    return (
      <AuthScreen
        world={world}
        worldError={game.worldError}
        busy={game.busy}
        onLogin={game.login}
        onRegister={game.register}
        onGuest={() => {
          setGuest(true);
          setView('world');
        }}
      />
    );
  }

  const signIn = () => setGuest(false);
  const logout = async () => {
    await game.logout();
    setGuest(false);
    setLandId(null);
    setCityId(null);
    setView('world');
  };

  return (
    <div className="shell" style={{ '--army-color': world?.countries.find(c => c.id === me?.player.countryId)?.color ?? '#77736a' } as CSSProperties}>
      <TopBar
        session={session}
        me={me}
        land={land}
        cities={cities}
        offline={game.offline}
        syncing={game.syncing}
        lastSync={game.lastSync}
        busy={game.busy}
        onRetry={game.refreshNow}
        onSignIn={signIn}
        onLogout={logout}
        onSelectLand={setLandId}
      />
      <Sidebar view={view} onNavigate={setView} authenticated={authenticated} admin={session.user?.admin} world={world} onSignIn={signIn} />
      <main className="main" id="main">
        {authenticated && game.needsCountry ? <section className="page"><h1>{locale==='en'?'Choose your country for the new season':'選擇新賽季所屬國家'}</h1><p role="alert">{landError}</p><div className="alliance-actions">{world?.countries.filter(c=>c.cityCount>0).map(c=><button className="btn" key={c.id} disabled={joining} onClick={async()=>{setJoining(true);setLandError('');try{await request('POST','/api/season/join',{countryId:c.id});window.location.reload();}catch(e){setLandError(error(e));setJoining(false);}}}>{locale==='en'?c.name:c.nameZh}</button>)}</div></section> : authenticated && !me && game.meError ? (
          <div className="page">
            <ErrorBlock message={error(game.meError)} onRetry={game.refreshNow} />
          </div>
        ) : view === 'admin' ? (
          <AdminView onPublished={game.refreshNow} world={world} />
        ) : view === 'alliances' ? (
          <AlliancesView me={me} world={world} />
        ) : view === 'allianceStatus' && session.user?.admin ? (
          <AlliancesView key="admin" me={me} world={world} admin />
        ) : view === 'reports' ? (
          <ReportsView me={me} world={world} />
        ) : view === 'sandbox' ? (
          <BattleSandbox key={scenario?.key ?? 'demo'} countries={[...(world?.countries ?? []), { id: 'neutral', name: 'Neutral', nameZh: '中立', color: '#77736a' }]}
            initialArmies={scenario?.armies} gates={scenario?.gates} />
        ) : view === 'city' && cityId && world ? (
          <CityView key={cityId} cityId={cityId} world={world} me={me} onChanged={game.refreshNow} onBack={() => setView('world')}
            tavernContent={<LeadersView me={me} catalog={catalog} cities={cities} act={game.act} busy={game.busy} recruitCityId={cityId} />}
            landContent={landByCity.has(cityId) ? <LandsView me={me} hidePicker catalog={catalog} cities={cities} land={landByCity.get(cityId)!} routes={world.routes} onJobDue={game.refreshNow} onSelectLand={setLandId} act={game.act} busy={game.busy} onOpenWorld={() => setView('world')} /> : <section className="city-formation">
              <p>{locale === 'en' ? 'You do not own land in this city.' : '你在此城池尚無領地。'}</p>
              {landError && <p role="alert">{landError}</p>}
              {me?.player.countryId === cities.get(cityId)?.countryId && <button className="btn btn--primary" disabled={game.busy} onClick={async () => {
                setLandError(''); const result = await game.act(() => api.establishLand(cityId));
                if (!result.ok) setLandError(error(result.error));
              }}>{t('city.establish')}</button>}
            </section>}
            onSimulate={(armies, gates) => { setScenario({ armies, gates, key: Date.now() }); setView('sandbox'); }} />
        ) : view === 'world' || view === 'city' ? (
          <WorldView
            world={world}
            worldError={game.worldError}
            onRetry={game.refreshNow}
            me={me}
            catalog={catalog}
            colors={colors}
            landByCity={landByCity}
            selectedId={cityId}
            onSelect={(id) => { setCityId(id); if (id && authenticated) setView('city'); }}
            onOpenCity={() => authenticated ? setView('city') : signIn()}
            onManageLand={(id) => {
              setLandId(id);
              setCityId(me?.lands.find(l => l.id === id)?.cityId ?? null);
              setView('city');
            }}
            act={game.act}
            busy={game.busy}
            authenticated={authenticated}
            onSignIn={signIn}
          />
        ) : view === 'ai' && session?.user?.admin ? (
          <AiStatusView />
        ) : view === 'players' ? (
          <PlayersView myCountry={me?.player.countryId ?? null} isAdmin={session?.user?.admin} />
        ) : view === 'rankings' ? (
          <RankingsView world={world} />
        ) : view === 'lands' ? (
          <LandsView me={me} catalog={catalog} cities={cities} land={land} routes={world?.routes} onJobDue={game.refreshNow} onSelectLand={setLandId} act={game.act} busy={game.busy} onOpenWorld={() => setView('world')} />
        ) : view === 'profile' ? (
          <LeadersView me={me} catalog={catalog} cities={cities} act={game.act} busy={game.busy} />
        ) : (
          <LandsView me={me} catalog={catalog} cities={cities} land={land} routes={world?.routes} onJobDue={game.refreshNow} onSelectLand={setLandId} act={game.act} busy={game.busy} onOpenWorld={() => setView('world')} />
        )}
        {authenticated && !catalog && game.catalogError && view !== 'world' ? (
          <div className="page">
            <ErrorBlock message={error(game.catalogError)} onRetry={game.refreshNow} />
          </div>
        ) : null}
      </main>
    </div>
  );
}
