import assert from 'node:assert/strict';
import test from 'node:test';
import { buildHashRoute, parseHashRoute } from './useHashRoute.ts';

test('parseHashRoute parses all routes', () => {
  assert.deepEqual(parseHashRoute(''), { screen: 'menu' });
  assert.deepEqual(parseHashRoute('#/'), { screen: 'menu' });
  assert.deepEqual(parseHashRoute('#/editor'), { screen: 'editor' });
  assert.deepEqual(parseHashRoute('#/admin'), { screen: 'admin' });
  assert.deepEqual(parseHashRoute('#/play/endless'), {
    screen: 'playing',
    mode: 'endless',
    stageId: '',
  });
  assert.deepEqual(parseHashRoute('#/play/stage-1'), {
    screen: 'playing',
    mode: 'stage',
    stageId: 'stage-1',
  });
});

test('buildHashRoute roundtrips cleanly', () => {
  assert.equal(buildHashRoute('menu'), '#/');
  assert.equal(buildHashRoute('editor'), '#/editor');
  assert.equal(buildHashRoute('admin'), '#/admin');
  assert.equal(buildHashRoute('playing', { mode: 'endless', stageId: '' }), '#/play/endless');
  assert.equal(buildHashRoute('playing', { mode: 'stage', stageId: 'stage-2' }), '#/play/stage-2');
});
