import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Land } from './api';
import { useI18n } from './i18n';
import { useGame } from './useGame';
import { countryColors } from './theme';
import { BrandMark } from './art/icons';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar, TopBar, type View } from './components/Shell';
import { WorldView } from './components/WorldView';
import { LandsView } from './components/LandsView';
import { LeadersView } from './components/LeadersView';
import { BarracksView } from './components/BarracksView';
import { ErrorBlock, Loading } from './components/common';

const VIEWS: View[] = ['world', 'lands', 'leaders', 'barracks'];

function viewFromHash(): View {
  const h = window.location.hash.replace(/^#\/?/, '');
  return (VIEWS as string[]).includes(h) ? (h as View) : 'world';
}

export function App() {
  const { t, error } = useI18n();
  const game = useGame();
  const { session, world, me, catalog } = game;
  const [view, setViewState] = useState<View>(viewFromHash);
  const [guest, setGuest] = useState(false);
  const [landId, setLandId] = useState<string | null>(null);
  const [cityId, setCityId] = useState<string | null>(null);
  const [cityInitialised, setCityInitialised] = useState(false);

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
    <div className="shell">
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
      <Sidebar view={view} onNavigate={setView} authenticated={authenticated} world={world} onSignIn={signIn} />
      <main className="main" id="main">
        {authenticated && !me && game.meError ? (
          <div className="page">
            <ErrorBlock message={error(game.meError)} onRetry={game.refreshNow} />
          </div>
        ) : view === 'world' ? (
          <WorldView
            world={world}
            worldError={game.worldError}
            onRetry={game.refreshNow}
            me={me}
            catalog={catalog}
            colors={colors}
            landByCity={landByCity}
            selectedId={cityId}
            onSelect={setCityId}
            onManageLand={(id) => {
              setLandId(id);
              setView('lands');
            }}
            act={game.act}
            busy={game.busy}
            authenticated={authenticated}
            onSignIn={signIn}
          />
        ) : view === 'lands' ? (
          <LandsView me={me} catalog={catalog} cities={cities} land={land} onSelectLand={setLandId} act={game.act} busy={game.busy} onOpenWorld={() => setView('world')} />
        ) : view === 'leaders' ? (
          <LeadersView me={me} catalog={catalog} cities={cities} act={game.act} busy={game.busy} />
        ) : (
          <BarracksView me={me} catalog={catalog} cities={cities} land={land} onSelectLand={setLandId} act={game.act} busy={game.busy} onOpenWorld={() => setView('world')} />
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
