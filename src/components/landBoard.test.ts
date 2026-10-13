import { describe, expect, it } from 'vitest';
import { COLS, neighbourSlot, PLOT_COUNT, ROWS, tileCenter } from './LandBoard';
import { isGrey, NEUTRAL_COLOR, desaturateRgba } from '../theme';

describe('land board layout', () => {
  it('keeps row-major slot numbers on a 4 × 5 grid of 20 plots', () => {
    expect([COLS, ROWS, PLOT_COUNT]).toEqual([4, 5, 20]);
    expect(tileCenter(0)).toMatchObject({ r: 0, c: 0 });
    expect(tileCenter(5)).toMatchObject({ r: 1, c: 1 });
    expect(tileCenter(19)).toMatchObject({ r: 4, c: 3 });
    // The grid is centred on the slab.
    expect(tileCenter(0).u).toBe(-tileCenter(19).u);
    expect(tileCenter(0).v).toBe(-tileCenter(19).v);
  });

  it('moves between plots with arrow keys and stops at the edges', () => {
    expect(neighbourSlot(15, 'ArrowDown')).toBe(19);
    expect(neighbourSlot(19, 'ArrowDown')).toBeNull();
    expect(neighbourSlot(16, 'ArrowUp')).toBe(12);
    expect(neighbourSlot(3, 'ArrowRight')).toBeNull();
    expect(neighbourSlot(4, 'ArrowLeft')).toBeNull();
    expect(neighbourSlot(4, 'ArrowRight')).toBe(5);
    expect(neighbourSlot(4, 'Tab')).toBeNull();
  });
});

describe('neutral city colours', () => {
  it('uses an achromatic grey and fully desaturates painted icons', () => {
    expect(isGrey(NEUTRAL_COLOR)).toBe(true);
    const px = desaturateRgba(new Uint8ClampedArray([200, 40, 30, 128, 10, 220, 90, 255]));
    expect(px[0]).toBe(px[1]);
    expect(px[1]).toBe(px[2]);
    expect(px[3]).toBe(128);
    expect(px[4]).toBe(px[6]);
  });
});
