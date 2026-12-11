import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEDAL_GLOW, YOU_OUTLINE, standingsRow, listRowClass, scorePlace, withAlpha } from '../components/ui/tokens.ts';

const MATERIAL = 'var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec)';

test('P1, P2 and P3 are lit with a ring and glow in their medal hue, over the restated material layers', () => {
  for (const place of [1, 2, 3] as const) {
    const { lit, style } = standingsRow(place, false);
    const hue = MEDAL_GLOW[place];
    assert.equal(lit, true);
    assert.equal(
      style?.boxShadow,
      `${MATERIAL}, 0 0 0 1px ${withAlpha(hue, 0.55)}, 0 0 18px -4px ${withAlpha(hue, 0.6)}`,
    );
    assert.equal(style?.borderColor, undefined);
  }
});

test('the three medal hues are gold, silver and bronze, and distinct', () => {
  assert.deepEqual(MEDAL_GLOW, { 1: '#FACC15', 2: '#D1D5DB', 3: '#FB923C' });
  assert.equal(new Set(Object.values(MEDAL_GLOW)).size, 3);
});

test('a plain row below the podium is not lit and carries no style', () => {
  assert.deepEqual(standingsRow(4, false), { lit: false });
  assert.deepEqual(standingsRow(40, false), { lit: false });
});

test('your row off the podium is lit with the red outline only, so the material keeps its own shadow', () => {
  const { lit, style } = standingsRow(5, true);
  assert.equal(lit, true);
  assert.equal(style?.borderColor, YOU_OUTLINE);
  assert.equal(style?.borderWidth, 1);
  assert.equal('boxShadow' in (style ?? {}), false);
});

test('your row on the podium keeps its medal glow and gains the outline', () => {
  const { lit, style } = standingsRow(1, true);
  assert.equal(lit, true);
  assert.equal(style?.borderColor, YOU_OUTLINE);
  assert.equal(style?.borderWidth, 1);
  assert.match(style?.boxShadow as string, new RegExp(`0 0 0 1px ${withAlpha(MEDAL_GLOW[1], 0.55).replace(/[()]/g, '\\$&')}`));
});

test('the outline is Rosso Corsa', () => {
  assert.equal(YOU_OUTLINE, '#DA291C');
});

test('listRowClass: a lifted row is glass, a plain row keeps a hairline only above another plain row', () => {
  const rows = [{ lit: true }, { lit: false }, { lit: false }, { lit: true }, { lit: false }];
  assert.equal(listRowClass(rows, 0), 'rounded-xl glass-dense');
  assert.equal(listRowClass(rows, 1), 'border border-transparent border-b-pure-white/10');
  assert.equal(listRowClass(rows, 2), 'border border-transparent');
  assert.equal(listRowClass(rows, 3), 'rounded-xl glass-dense');
  assert.equal(listRowClass(rows, 4), 'border border-transparent');
});

test('scorePlace: ties share the first of their places, and a zero score has none', () => {
  assert.deepEqual([90, 80, 80, 70, 10].map((_, i, a) => scorePlace(a, i)), [1, 2, 2, 4, 5]);
  assert.deepEqual([0, 0, 0, 0].map((_, i, a) => scorePlace(a, i)), [0, 0, 0, 0]);
  assert.deepEqual([5, 0, 0].map((_, i, a) => scorePlace(a, i)), [1, 0, 0]);
});
