import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRgba, over, brighten, saturate, applyFilter, luminance, contrast } from './contrast.ts';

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

test('saturate(1) changes nothing and saturate(0) is grey', () => {
  assert.deepEqual(saturate([124, 27, 20], 1).map(Math.round), [124, 27, 20]);
  const grey = saturate([124, 27, 20], 0);
  assert.ok(Math.abs(grey[0] - grey[1]) < 0.01 && Math.abs(grey[1] - grey[2]) < 0.01);
});

test('saturate uses the CSS filter matrix and clamps', () => {
  assert.deepEqual(saturate([124, 27, 20], 2.2).map(Math.round), [216, 3, 0]);
});

test('applyFilter runs saturate and brightness in written order and skips blur', () => {
  assert.deepEqual(applyFilter([200, 100, 10], 'blur(40px)'), [200, 100, 10]);
  assert.deepEqual(applyFilter([200, 100, 10], 'blur(6px) saturate(100%) brightness(1.5)').map(Math.round), [255, 150, 15]);
  assert.deepEqual(applyFilter([124, 27, 20], 'blur(5px) saturate(220%)').map(Math.round), [216, 3, 0]);
});
