import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcEnergyGain,
  calcMaxJumpReach,
  computeJumpArcPoints,
  getUltimateStats,
  getWeaponStats,
  isChunkReachable,
  LevelSchema,
  ProjectDataSchema,
} from './index.ts';

describe('LevelSchema & ProjectDataSchema', () => {
  it('accepts valid stage level and fills defaults', () => {
    const parsed = LevelSchema.parse({
      id: 'stage-1',
      name: '霓虹起點',
      mode: 'stage',
      goalX: 3200,
      platforms: [{ id: 'p1', x: 0, y: 400, width: 640, height: 32 }],
    });

    assert.equal(parsed.platforms[0].type, 'solid');
    assert.equal(parsed.theme.bgColor, '#090d16');
    assert.deepEqual(parsed.enemies, []);
  });

  it('rejects stage mode without goalX', () => {
    const res = LevelSchema.safeParse({
      id: 'bad-stage',
      name: '無終點關卡',
      mode: 'stage',
    });
    assert.equal(res.success, false);
  });

  it('rejects chunk mode without chunkMeta', () => {
    const res = LevelSchema.safeParse({
      id: 'bad-chunk',
      name: '無中繼資料片段',
      mode: 'chunk',
    });
    assert.equal(res.success, false);
  });

  it('parses valid chunk and ProjectDataSchema', () => {
    const project = ProjectDataSchema.parse({
      stages: [],
      chunks: [
        {
          id: 'chunk-1',
          name: '基礎跳台',
          mode: 'chunk',
          chunkMeta: { width: 960, entryY: 400, exitY: 368, difficulty: 2 },
        },
      ],
    });

    assert.equal(project.version, 1);
    assert.equal(project.chunks.length, 1);
    assert.equal(project.chunks[0].chunkMeta?.difficulty, 2);
  });
});

describe('Weapon & Ultimate Upgrade Formulas', () => {
  it('scales weapon stats across Lv.1 to Lv.5', () => {
    const lv1 = getWeaponStats(1);
    const lv2 = getWeaponStats(2);
    const lv3 = getWeaponStats(3);
    const lv4 = getWeaponStats(4);
    const lv5 = getWeaponStats(5);

    assert.equal(lv1.waveCount, 0);
    assert.ok(lv2.reachWidth > lv1.reachWidth);
    assert.ok(lv2.cooldownSec < lv1.cooldownSec);
    assert.equal(lv3.waveCount, 1);
    assert.equal(lv4.waveCount, 2);
    assert.equal(lv4.canDestroyProjectiles, true);
    assert.ok(lv5.damage > lv4.damage);
  });

  it('evolves ultimate form from dash_slash to shockwave_nova and overdrive', () => {
    const u1 = getUltimateStats(1);
    const u2 = getUltimateStats(2);
    const u3 = getUltimateStats(3);
    const u4 = getUltimateStats(4);

    assert.equal(u1.kind, 'dash_slash');
    assert.equal(u1.fullScreenSlash, false);

    assert.equal(u2.kind, 'shockwave_nova');
    assert.equal(u2.fullScreenSlash, true);
    assert.equal(u2.clearsProjectiles, true);

    assert.equal(u3.kind, 'overdrive');
    assert.equal(u3.overdriveDurationSec, 5);
    assert.equal(u4.overdriveDurationSec, 6);
  });

  it('applies combo and overdrive multipliers to energy gain', () => {
    assert.equal(calcEnergyGain(10, 0, false), 10);
    assert.equal(calcEnergyGain(10, 5, false), 12.5);
    assert.equal(calcEnergyGain(10, 5, true), 18.75);
  });
});

describe('Jump Reach & Ghost Arc', () => {
  it('validates chunk reachability based on jump height', () => {
    const { doubleJumpMaxHeight } = calcMaxJumpReach();
    assert.ok(doubleJumpMaxHeight > 150);

    // 往下落或平接總是可達
    assert.equal(isChunkReachable(300, 450), true);
    assert.equal(isChunkReachable(300, 300), true);

    // 往上跳 100px 應可達，往上跳 900px 不可達
    assert.equal(isChunkReachable(400, 300), true);
    assert.equal(isChunkReachable(400, -500), false);
  });

  it('computes single and double jump arc points moving right', () => {
    const single = computeJumpArcPoints(0, 400, { includeDoubleJump: false, steps: 40 });
    const dbl = computeJumpArcPoints(0, 400, { includeDoubleJump: true, steps: 60 });

    const singleMinY = Math.min(...single.map((p) => p.y));
    const doubleMinY = Math.min(...dbl.map((p) => p.y));

    assert.ok(singleMinY < 400);
    assert.ok(doubleMinY < singleMinY);
    assert.ok(dbl[dbl.length - 1].x > single[0].x);
  });
});
