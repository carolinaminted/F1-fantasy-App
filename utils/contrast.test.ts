import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRgba, over, brighten, luminance, contrast } from './contrast.ts';

test('parseRgba reads rgba(), rgb() and #hex', () => {
  assert.deepEqual(parseRgba('rgba(12, 12, 14, 0.38)'), [12, 12, 14, 0.38]);
  assert.deepEqual(parseRgba('rgb(255,255,255)'), [255, 255, 255, 1]);
  assert.deepEqual(parseRgba('#DA291C'), [218, 41, 28, 1]);
});

test('over composites by alpha', () => {
  assert.deepEqual(over([255, 255, 255, 0.5], [0, 0, 0]), [127.5, 127.5, 127.5]);
  assert.deepEqual(over([10, 20, 30, 1], [0, 0, 0]), [10, 20, 30]);
});

test('brighten multiplies and clamps', () => {
  assert.deepEqual(brighten([200, 100, 10], 1.5), [255, 150, 15]);
});

test('WCAG anchors: black/white is 21, equal colours are 1', () => {
  assert.equal(Math.round(contrast([0, 0, 0], [255, 255, 255])), 21);
  assert.equal(contrast([90, 90, 90], [90, 90, 90]), 1);
  assert.ok(Math.abs(luminance([255, 255, 255]) - 1) < 1e-9);
});
