import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_ONI_BONUS_SCORE,
  BOSS_SHOGUN_BONUS_SCORE,
  ENERGY_ON_BOSS_KILL,
  FIXED_DT,
  getVolcanoPhase,
  HITSTOP_ULTIMATE_FRAMES,
  LevelSchema,
  MAX_ULTIMATE_ENERGY,
  POISON_DAMAGE,
  POISON_TICK_SEC,
  VOLCANO_DAMAGE,
} from '../core/index.ts';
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
      damage: 1,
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

  it('applies poison half-heart DoT, ticks after leaving pool, stops when expired, and can cause gameover', () => {
    const level = makeBaseStage({
      goalX: 5000,
      hazards: [{ id: 'p1', kind: 'poison', x: 100, y: 420, width: 64 }],
    });
    const sim = createStageSimulation(level, { startX: 60, startY: 396 });

    // 跑過毒池觸發初次中毒（扣 0.5 HP）
    let poisonStarted = false;
    for (let i = 0; i < 30; i++) {
      stepSimulation(sim, IDLE_INPUT);
      if (sim.player.poisonTimer > 0) {
        poisonStarted = true;
        break;
      }
    }
    assert.equal(poisonStarted, true, 'Player should be poisoned after touching poison pool');
    assert.equal(sim.player.hp, sim.player.maxHp - POISON_DAMAGE);

    // 繼續推進超過一次 DoT 週期（已離開毒池），應再扣 0.5 HP
    const hpAfterContact = sim.player.hp;
    const ticksForOneDot = Math.ceil((POISON_TICK_SEC + 0.05) / FIXED_DT);
    for (let i = 0; i < ticksForOneDot; i++) {
      stepSimulation(sim, IDLE_INPUT);
    }
    assert.equal(sim.player.hp, Math.round((hpAfterContact - POISON_DAMAGE) * 2) / 2);

    // 推進到毒狀態自然結束，之後不該再扣血
    for (let i = 0; i < 200; i++) {
      stepSimulation(sim, IDLE_INPUT);
    }
    assert.equal(sim.player.poisonTimer, 0);
    const hpAfterExpire = sim.player.hp;
    for (let i = 0; i < 90; i++) {
      stepSimulation(sim, IDLE_INPUT);
    }
    assert.equal(sim.player.hp, hpAfterExpire);

    // 測試毒死觸發 gameover
    sim.player.hp = POISON_DAMAGE;
    sim.player.poisonTimer = 2.0;
    sim.player.poisonTickTimer = FIXED_DT * 0.5;
    stepSimulation(sim, IDLE_INPUT);
    assert.equal(sim.player.hp, 0);
    assert.equal(sim.status, 'gameover');
    assert.ok(sim.events.some((e) => e.type === 'game_over'));
  });

  it('deals volcano damage only during erupting phase and ignores idle/warning', () => {
    const hazardX = 320;
    const level = makeBaseStage({
      goalX: 5000,
      hazards: [{ id: 'v1', kind: 'volcano', x: hazardX, y: 420, width: 64 }],
    });

    // 找一段 idle 與 erupting 的時間偏移量
    let idleTime = 0;
    let eruptTime = 0;
    for (let t = 0; t < 4; t += 0.05) {
      const p = getVolcanoPhase(t, hazardX).phase;
      if (p === 'idle' && idleTime === 0) idleTime = t;
      if (p === 'erupting' && eruptTime === 0) eruptTime = t;
    }

    const simIdle = createStageSimulation(level, { startX: hazardX + 12, startY: 360 });
    simIdle.timeSec = idleTime;
    stepSimulation(simIdle, IDLE_INPUT);
    assert.equal(simIdle.player.hp, simIdle.player.maxHp, 'Volcano idle should not deal damage');

    const simErupt = createStageSimulation(level, { startX: hazardX + 12, startY: 360 });
    simErupt.timeSec = eruptTime;
    stepSimulation(simErupt, IDLE_INPUT);
    assert.equal(
      simErupt.player.hp,
      simErupt.player.maxHp - VOLCANO_DAMAGE,
      'Volcano erupting should deal 2 HP damage',
    );
  });

  it('keeps bosses moving right facing left, fires expected projectiles, and grants bonus rewards on defeat without ending stage', () => {
    const shogunLevel = makeBaseStage({
      goalX: 5000,
      enemies: [{ id: 'bs', kind: 'boss_shogun', x: 300, y: 376, hp: 10, patrolRange: 0 }],
    });
    const simShogun = createStageSimulation(shogunLevel, { startX: 60, startY: 396 });
    const startBossX = simShogun.enemies[0].x;

    // 推進 110 幀（約 1.83s > 1.7s 攻擊間隔）
    for (let i = 0; i < 110; i++) {
      stepSimulation(simShogun, IDLE_INPUT);
    }
    assert.ok(simShogun.enemies[0].x > startBossX + 200, 'boss_shogun should keep moving right');
    assert.equal(simShogun.enemies[0].facing, -1);
    assert.ok(simShogun.projectiles.length >= 1, 'boss_shogun should fire projectile');

    // 驗證紅蓮妖鬼雙發扇形彈幕與擊殺獎勵
    const oniLevel = makeBaseStage({
      goalX: 5000,
      enemies: [{ id: 'bo', kind: 'boss_oni', x: 260, y: 376, hp: 10, patrolRange: 0 }],
    });
    const simOni = createStageSimulation(oniLevel, { startX: 60, startY: 396 });
    simOni.enemies[0].triggered = true;
    simOni.enemies[0].aiTimer = 1.4;
    stepSimulation(simOni, IDLE_INPUT);
    assert.equal(simOni.enemies[0].facing, -1);
    assert.ok(simOni.projectiles.length >= 2, 'boss_oni should fire 2-orb spread');

    // 直接對齊位置以一般斬擊擊殺鬼將軍，驗證加分、能量與不結束關卡
    simShogun.enemies[0].x = simShogun.player.x + 40;
    simShogun.enemies[0].y = simShogun.player.y;
    simShogun.player.energy = 0;
    const scoreBeforeKill = simShogun.score;
    stepSimulation(simShogun, { ...IDLE_INPUT, attackPressed: true });

    assert.equal(simShogun.enemies[0].alive, false);
    assert.equal(simShogun.status, 'playing', 'Defeating boss should continue the stage');
    assert.equal(simShogun.player.energy, ENERGY_ON_BOSS_KILL);
    assert.equal(simShogun.hitstopFrames, HITSTOP_ULTIMATE_FRAMES);
    assert.ok(
      simShogun.score >= scoreBeforeKill + BOSS_SHOGUN_BONUS_SCORE,
      'Score should include BOSS_SHOGUN_BONUS_SCORE',
    );
    assert.ok(
      simShogun.events.some(
        (e) =>
          e.type === 'boss_defeated' &&
          e.kind === 'boss_shogun' &&
          e.bonusScore === BOSS_SHOGUN_BONUS_SCORE,
      ),
    );
    // 確認 BOSS_ONI_BONUS_SCORE 常數高於鬼將軍
    assert.ok(BOSS_ONI_BONUS_SCORE > BOSS_SHOGUN_BONUS_SCORE);
  });
});
