import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n';
import { LiveBattleView } from '../components/LiveBattleView';
import { BattleRoundStats } from '../components/BattleRoundStats';
import { BattleGrid } from '../components/BattleGrid';
import { CityDefenseView } from '../components/CityDefenseView';
import { quickAttacker } from './scenario';
import { createDefaultSettings } from './presentation';
import type { LiveBattle } from '../api';

afterEach(() => vi.unstubAllGlobals());

it('explains city donations in Chinese and disables spending during battle or at maximum level', () => {
  vi.stubGlobal('localStorage', {getItem: () => 'zh-Hant'});
  for (const [level, battleActive] of [[1, false], [2, true], [3, false]] as const) {
    const html = renderToStaticMarkup(createElement(I18nProvider, null, createElement(CityDefenseView, {
      cityId: 'city', money: 300000, onChanged: () => {},
      defense: {level, battleActive, donations: level === 1 ? 0 : level === 2 ? 50000 : 200000, nextThreshold: level === 1 ? 50000 : 200000,
        attackPercent: level * 5, defensePercent: level === 3 ? 20 : level * 5, countryId: 'blue', garrisonReadyAt: null},
    })));
    const text = html.replace(/<[^>]*>/g, ' ').replace(/&[^;]+;/g, ' ');
    expect(text).toContain('城防建設'); expect(text).not.toMatch(/[A-Za-z]/);
    if (battleActive) expect(text).toContain('戰鬥中禁止捐款');
    if (level === 3) expect(text).toContain('城防已達最高等級');
    expect(/<button class="btn btn--primary" disabled=""/.test(html)).toBe(battleActive || level === 3);
  }
});

it('keeps a moving army count separate and marks only the viewer’s armies green', () => {
  vi.stubGlobal('localStorage', {getItem: () => 'zh-Hant'});
  const mine = { ...quickAttacker({id:'blue',name:'Blue',nameZh:'青龍',color:'#123abc'}, 'INFANTRY', 'a', 'me'), x:5,y:6,slots:[{tier:1 as const,count:321}] };
  const ally = {...mine,id:'ally',ownerId:'other',slots:[{tier:1 as const,count:987}]};
  const ownAtDestination = {...mine,id:'stationed',slots:[{tier:1 as const,count:444}]};
  const html=renderToStaticMarkup(createElement(I18nProvider,null,createElement(BattleGrid,{
    armies:[mine,ally,ownAtDestination], viewerPlayerId:'me', animation:{kind:'move',armyId:'a',seq:1,durationMs:500,path:[{x:4,y:6},{x:5,y:6}]},
  })));
  const counts=[...html.matchAll(/<span class="bunit__count">(.*?)<\/span>/g)].map(m=>m[1].replace(/<[^>]*>/g,''));
  expect(counts).toEqual(['321','987','444']);
  expect(html.match(/data-own="true"/g)).toHaveLength(2);
  expect(html.match(/fill="#16a34a"/g)).toHaveLength(2);
  expect(html).not.toContain('bgrid__path');
});

it('renders live combat, player ownership, neutral names and statistics in the chosen language', () => {
  const country = { id: 'azure', name: 'Azure Dragon', nameZh: '青龍國', color: '#347cba' };
  const player = { ...quickAttacker(country, 'INFANTRY', 'a', '44'), side: 'ATTACKER' as const, foodDepleted: false, name: 'Azure General', nameZh: '青龍將領', ownerName: '青龍AI三十二號' };
  const neutral = { ...player, side: 'DEFENDER' as const, id: 'd', name: 'Neutral COMMAND 11', nameZh: null, ownerId: null, ownerName: null, countryId: 'neutral' };
  const event = { kind: 'ATTACK' as const, seq: 1, round: 2, armyId: 'a', targetId: 'd', slotIndex: 0, tier: 2 as const, targetTier: 2 as const, kills: 3, foodSpent: 2, troopType: 'INFANTRY' as const, targetType: 'INFANTRY' as const, soldiers: 200, damage: 168, distance: 1, counter: false, from: {x: 1,y: 1}, to: {x: 2,y: 1} };
  const battle = { id: 1, cityId: 'test', status: 'RUNNING', durationMs: 2000, event, roster: [player, neutral], state: { settings: { ...createDefaultSettings('neutral'), cityDefenseLevel: 3 }, round: 2, armies: [player, neutral], pending: [], turnQueue: [], nextSeq: 2, outcome: null, log: [event] } } as LiveBattle;
  const countries = [country, {id:'neutral',name:'Neutral',nameZh:'中立',color:'#777'}];
  for (const locale of ['zh-Hant', 'en']) {
    vi.stubGlobal('localStorage', {getItem: () => locale});
    const html = renderToStaticMarkup(createElement(I18nProvider, null,
      createElement(LiveBattleView, {battle, countries, gates: [], onClose: () => {}}),
      createElement(BattleRoundStats, {battle: battle.state, roster: battle.roster, countries})));
    const text = html.replace(/<[^>]*>/g, ' ').replace(/&[^;]+;/g, ' ');
    expect(text).toContain('青龍AI三十二號');
    expect(text).not.toContain('玩家: 44');
    if (locale === 'zh-Hant') {
      expect(text).toContain('青龍將領');
      expect(text).toContain('中立統帥 11');
      expect(text).toContain('回合結算');
      expect(text).toContain('城防等級');
      expect(text.replaceAll('青龍AI三十二號', '')).not.toMatch(/[A-Za-z]/);
      expect(html).not.toContain('Azure General');
    } else {
      expect(text).toContain('Azure General');
      expect(text).toContain('Round results');
    }
  }
});
