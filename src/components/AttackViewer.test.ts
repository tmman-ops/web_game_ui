import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import type { Army, BattleEvent } from '../battle/types';
import { AttackViewer } from './AttackViewer';

it('mirrors only the defending display while keeping the front target and acting slot identities', () => {
  const armies: Army[] = ['defender', 'attacker'].map((id, index) => ({
    id, countryId: id, name: id, color: '#345678', type: 'INFANTRY',
    leaderRarity: index === 0 ? 'B' : 'A',
    x: index, y: 0, attack: 50, speed: 40 + index * 20, leadership: 50, food: index===0?567:123,
    slots: (index === 0 ? [0, 0, 33, 44, 55] : [11, 22, 33, 44, 55]).map(count => ({ tier: 1, count })),
  }));
  const event: Extract<BattleEvent, { kind: 'ATTACK' }> = {
    kind: 'ATTACK', seq: 4, round: 1, armyId: 'attacker', targetId: 'defender', slotIndex: 2, targetSlotIndex: 2,
    troopType: 'INFANTRY', targetType: 'INFANTRY', tier: 1, targetTier: 1, soldiers: 33,
    from: { x: 1, y: 0 }, to: { x: 0, y: 0 }, distance: 1, counter: false, damage: 132, kills: 6, foodSpent: 33,
  };
  const frame = { event, armies };
  const before = JSON.stringify(frame.armies);
  const html = renderToStaticMarkup(createElement(I18nProvider, { children: createElement(AttackViewer, {
    event: frame.event, armies: frame.armies, durationMs: 2000, paused: false,
    isPlaying: true, onTogglePause: () => {},
  }) }));
  expect([...html.matchAll(/data-slot="(\d)"/g)].map(m => Number(m[1])))
    .toEqual([5, 4, 3, 2, 1, 1, 2, 3, 4, 5]);
  expect([...html.matchAll(/data-slot="(\d)" data-active="true"/g)].map(m => Number(m[1])))
    .toEqual([3, 3]);
  expect([...html.matchAll(/class="duel__empty"/g)]).toHaveLength(2);
  expect([...html.matchAll(/class="duel__rarity">[^<]* ([AB])<\/span>/g)].map(m => m[1])).toEqual(['B', 'A']);
  expect(html).toContain('<b>567</b>');
  expect(html).toContain('<b>123</b>');
  expect(JSON.stringify(frame.armies)).toBe(before);
});
