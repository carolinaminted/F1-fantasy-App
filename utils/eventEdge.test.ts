import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_HUE, alphaOf, eventEdge, eventState } from '../components/ui/tokens.ts';

const MATERIAL = 'var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec)';
const RED = 'var(--color-primary-red)';

test('an event ranks cancelled, then completed, then next, then sprint', () => {
  assert.equal(eventState({ isCancelled: true, isCompleted: true, isNext: true, hasSprint: true }), 'cancelled');
  assert.equal(eventState({ isCompleted: true, isNext: true, hasSprint: true }), 'completed');
  assert.equal(eventState({ isNext: true, hasSprint: true }), 'next');
  assert.equal(eventState({ hasSprint: true }), 'sprint');
  assert.equal(eventState({}), 'plain');
});

test('the next race is lifted, with a red outline and glow over the restated material layers', () => {
  const { lit, style } = eventEdge('next');
  assert.equal(lit, true);
  assert.equal(EVENT_HUE.next, RED);
  assert.equal(style?.borderColor, alphaOf(RED, 0.6));
  assert.equal(style?.boxShadow, `${MATERIAL}, var(--g-lift), 0 0 20px ${alphaOf(RED, 0.25)}`);
});

test('cancelled, completed and sprint cards carry their hue as an edge only, never a fill', () => {
  assert.equal(EVENT_HUE.cancelled, 'var(--color-status-live)');
  assert.equal(EVENT_HUE.completed, 'var(--color-status-done)');
  assert.equal(EVENT_HUE.sprint, 'var(--color-category-sprint)');
  for (const state of ['cancelled', 'completed', 'sprint'] as const) {
    assert.deepEqual(eventEdge(state), { lit: false, style: { borderColor: alphaOf(EVENT_HUE[state], 0.4) } });
  }
});

test('a plain card keeps the material untouched', () => {
  assert.deepEqual(eventEdge('plain'), { lit: false });
});
