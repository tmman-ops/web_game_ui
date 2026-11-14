import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BattleSandbox } from '../src/components/BattleSandbox';
import { ErrorBoundary } from '../src/ErrorBoundary';
import { I18nProvider, useI18n } from '../src/i18n';
import type { CountryLike } from '../src/battle/types';
import '../src/styles.css';
import './simulator.css';

// Local fixtures: this entry never loads App, authenticates, or fetches a world.
const countries: CountryLike[] = [
  { id: 'azure', name: 'Azure Dragon', nameZh: '青龍國', color: '#2f7fd8' },
  { id: 'vermilion', name: 'Vermilion Bird', nameZh: '朱雀國', color: '#d8432f' },
  { id: 'white', name: 'White Tiger', nameZh: '白虎國', color: '#c9c9c9' },
  { id: 'black', name: 'Black Tortoise', nameZh: '玄武國', color: '#3b3b46' },
  { id: 'neutral', name: 'Neutral', nameZh: '中立', color: '#77736a' },
];

function Simulator() {
  const { locale, toggleLocale, t } = useI18n();
  return <div className="simulator">
    <header className="simulator__header">
      <div><strong>Four Banners</strong><p>{locale === 'en'
        ? 'Isolated combat simulator · Shared server battle rules; no account required. Never changes your game.'
        : '獨立戰鬥模擬器 · 使用正式伺服器的戰鬥規則，無需帳號，不會修改遊戲資料。'}</p></div>
      <button className="btn" onClick={toggleLocale} aria-label={t('lang.toggleLabel')}>{t('lang.toggle')}</button>
    </header>
    <main><BattleSandbox countries={countries} /></main>
  </div>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><ErrorBoundary><I18nProvider titleKey="nav.sandbox"><Simulator /></I18nProvider></ErrorBoundary></StrictMode>,
);
