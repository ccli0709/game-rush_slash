import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LevelSchema, MAX_ULTIMATE_ENERGY } from '../core/index.ts';
import {
  createEndlessSimulation,
  createStageSimulation,
  stepSimulation,
  type PlayerInput,
} from './index.ts';

const IDLE_INPUT: PlayerInput = {
  jumpHeld: false,
  jumpPressed: false,
  downHeld: false,
  attackPressed: false,
  ultimatePressed: false,
};

function makeBaseStage(overrides?: Partial<ReturnType<typeof LevelSchema.parse>>) {
  return LevelSchema.parse({
    id: 'test-stage',
    name: '測試關卡',
    mode: 'stage',
    goalX: 2000,
    spawnY: 360,
    platforms: [{ id: 'ground', x: 0, y: 440, width: 2200, height: 48, type: 'solid' }],
    ...overrides,
  });
}

describe('Engine Physics & Jump Feel', () => {
  it('runs right automatically, lands on platform, and supports coyote time & double jump', () => {
    const level = makeBaseStage({
      platforms: [{ id: 'ledge', x: 0, y: 440, width: 120, height: 40, type: 'solid' }],
    });
    const sim = createStageSimulation(level, { startX: 40, startY: 396 });

    // 先落地 5 幀
    for (let i = 0; i < 5; i++) stepSimulation(sim, IDLE_INPUT);
    assert.equal(sim.player.grounded, true);

    // 跑出平台邊緣後第 2 幀（仍在 Coyote Time 內）起跳
    while (sim.player.grounded) {
      stepSimulation(sim, IDLE_INPUT);
    }
    stepSimulation(sim, { ...IDLE_INPUT, jumpPressed: true, jumpHeld: true });
    assert.ok(sim.player.vy < 0, 'Coyote time jump should succeed');

    // 空中二段跳
    for (let i = 0; i < 4; i++) stepSimulation(sim, IDLE_INPUT);
    stepSimulation(sim, { ...IDLE_INPUT, jumpPressed: true, jumpHeld: true });
    assert.equal(sim.player.doubleJumpAvailable, false);
    assert.ok(sim.events.some((e) => e.type === 'jump' && e.isDouble));
  });

  it('drops through oneway platform when holding down + jump', () => {
    const level = makeBaseStage({
      platforms: [
        { id: 'oneway', x: 0, y: 360, width: 600, height: 16, type: 'oneway' },
        { id: 'ground', x: 0, y: 500, width: 1200, height: 40, type: 'solid' },
      ],
      spawnY: 310,
    });
    const sim = createStageSimulation(level, { startX: 40, startY: 310 });

    for (let i = 0; i < 10; i++) stepSimulation(sim, IDLE_INPUT);
    assert.equal(sim.player.grounded, true);
    const standingY = sim.player.y;

    stepSimulation(sim, { ...IDLE_INPUT, downHeld: true, jumpPressed: true });
    for (let i = 0; i < 15; i++) stepSimulation(sim, IDLE_INPUT);

    assert.ok(sim.player.y > standingY + 20, 'Player should drop below oneway platform');
  });
});

describe('Engine Combat, Upgrades & Ultimate', () => {
  it('upgrades weapon to Lv.3 via weapon_core and shoots slash wave to kill enemy', () => {
    const level = makeBaseStage({
      treasures: [
        { id: 'w1', kind: 'weapon_core', x: 100, y: 400 },
        { id: 'w2', kind: 'weapon_core', x: 140, y: 400 },
      ],
      enemies: [{ id: 'e1', kind: 'walker', x: 380, y: 404, hp: 10, patrolRange: 0 }],
    });
    const sim = createStageSimulation(level, { startX: 60, startY: 396 });

    // 跑過兩顆武器核心
    for (let i = 0; i < 25; i++) stepSimulation(sim, IDLE_INPUT);
    assert.equal(sim.player.weaponLevel, 3);

    // 揮砍發射劍氣
    stepSimulation(sim, { ...IDLE_INPUT, attackPressed: true });
    assert.equal(sim.slashWaves.length, 1);

    // 推進讓劍氣飛過去擊殺敵人
    for (let i = 0; i < 20; i++) stepSimulation(sim, IDLE_INPUT);
    assert.equal(sim.enemies[0].alive, false);
    assert.ok(sim.player.energy > 0);
  });

  it('triggers Lv.2 Shockwave Nova ultimate to clear screen enemies and projectiles with hitstop', () => {
    const level = makeBaseStage({
      enemies: [
        { id: 'e1', kind: 'walker', x: 500, y: 404, hp: 30, patrolRange: 0 },
        { id: 'e2', kind: 'flyer', x: 750, y: 300, hp: 30, patrolRange: 0 },
      ],
    });
    const sim = createStageSimulation(level, { startX: 60, startY: 396 });
    sim.player.ultimateLevel = 2;
    sim.player.energy = MAX_ULTIMATE_ENERGY;
    sim.projectiles.push({
      id: 'p1',
      x: 400,
      y: 400,
      vx: -100,
      vy: 0,
      radius: 7,
      ttl: 3,
    });

    stepSimulation(sim, { ...IDLE_INPUT, ultimatePressed: true });

    assert.equal(sim.player.energy, 0);
    assert.ok(sim.hitstopFrames > 0);
    assert.equal(sim.projectiles.length, 0);
    assert.equal(sim.enemies.every((e) => !e.alive), true);
    assert.ok(sim.events.some((e) => e.type === 'ultimate' && e.kind === 'shockwave_nova'));
  });
});

describe('Engine Stage Clear, Hazards & Endless ChunkMixer', () => {
  it('clears stage when reaching goalX and loses HP on spike', () => {
    const level = makeBaseStage({
      goalX: 300,
      hazards: [{ id: 's1', kind: 'spike', x: 150, y: 420, width: 32 }],
    });
    const sim = createStageSimulation(level, { startX: 60, startY: 396 });

    for (let i = 0; i < 60; i++) {
      stepSimulation(sim, IDLE_INPUT);
      if (sim.status !== 'playing') break;
    }

    assert.ok(sim.player.hp < sim.player.maxHp, 'Should have taken spike damage');
    assert.equal(sim.status, 'cleared');
  });

  it('dynamically appends reachable chunks in endless mode', () => {
    const chunkA = LevelSchema.parse({
      id: 'chunk-a',
      name: '平地片段',
      mode: 'chunk',
      chunkMeta: { width: 640, entryY: 440, exitY: 440, difficulty: 1 },
      platforms: [{ id: 'p', x: 0, y: 440, width: 640, height: 48, type: 'solid' }],
    });
    const chunkB = LevelSchema.parse({
      id: 'chunk-b',
      name: '微高片段',
      mode: 'chunk',
      chunkMeta: { width: 640, entryY: 380, exitY: 440, difficulty: 2 },
      platforms: [{ id: 'p', x: 0, y: 380, width: 640, height: 48, type: 'solid' }],
    });

    const sim = createEndlessSimulation([chunkA, chunkB], {}, () => 0.1);
    const initialNextX = sim.nextChunkX;

    for (let i = 0; i < 240; i++) {
      stepSimulation(sim, IDLE_INPUT, () => 0.1);
    }

    assert.ok(sim.nextChunkX > initialNextX, 'Endless mode should append new chunks ahead');
    assert.ok(sim.distance > 500);
  });
});
