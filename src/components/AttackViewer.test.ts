import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import { createBattle, createDefaultSettings, stepBattle } from '../battle/engine';
import type { Army } from '../battle/types';
import { AttackViewer } from './AttackViewer';

it('mirrors only the defending display while keeping the front target and acting slot identities', () => {
  const armies: Army[] = ['defender', 'attacker'].map((id, index) => ({
    id, countryId: id, name: id, color: '#345678', type: 'INFANTRY',
    x: index, y: 0, attack: 50, speed: 40 + index * 20, leadership: 50, food: 1000,
    slots: [11, 22, 33, 44, 55].map(count => ({ tier: 1, count })),
  }));
  const frame = stepBattle(createBattle(armies, createDefaultSettings('defender'))).frames
    .find(f => f.event.kind === 'ATTACK' && f.event.slotIndex === 2)!;
  if (frame.event.kind !== 'ATTACK') throw new Error('Expected third slot strike');
  const before = JSON.stringify(frame.armies);
  const html = renderToStaticMarkup(createElement(I18nProvider, { children: createElement(AttackViewer, {
    event: frame.event, armies: frame.armies, durationMs: 2000, paused: false,
    isPlaying: true, onTogglePause: () => {},
  }) }));
  expect([...html.matchAll(/data-slot="(\d)"/g)].map(m => Number(m[1])))
    .toEqual([5, 4, 3, 2, 1, 1, 2, 3, 4, 5]);
  expect([...html.matchAll(/data-slot="(\d)" data-active="true"/g)].map(m => Number(m[1])))
    .toEqual([1, 3]);
  expect(JSON.stringify(frame.armies)).toBe(before);
});
