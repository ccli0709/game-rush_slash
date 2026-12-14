import {
  BASE_RUN_SPEED,
  FIXED_DT,
  MAX_PLAYER_HP,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
} from '../core/index.ts';
import type { EnemyStatsMap, LevelData } from '../core/index.ts';
import { appendLevelEntities, ensureEndlessChunksAhead } from './ChunkMixer.ts';
import { stepCombat } from './Combat.ts';
import { stepEnemies } from './EnemyAI.ts';
import { stepPlayerPhysics } from './Physics.ts';
import type { PlayerInput, PlayerState, SimulationState } from './types.ts';

export interface SimulationOptions {
  startX?: number;
  startY?: number;
  viewportWidth?: number;
  viewportHeight?: number;
  enemyStats?: EnemyStatsMap;
}

function createInitialPlayer(startX: number, startY: number): PlayerState {
  return {
    x: startX,
    y: startY,
    vx: BASE_RUN_SPEED,
    vy: 0,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    hp: MAX_PLAYER_HP,
    maxHp: MAX_PLAYER_HP,
    grounded: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    doubleJumpAvailable: true,
    dropThroughTimer: 0,
    attackCooldown: 0,
    attackAnimTimer: 0,
    comboStep: 0,
    weaponLevel: 1,
    ultimateLevel: 1,
    energy: 0,
    invincibleTimer: 0,
    dashTimer: 0,
    dashHitIds: [],
    overdriveTimer: 0,
    poisonTimer: 0,
    poisonTickTimer: 0,
  };
}

/**
 * 建立關卡模式模擬（支援從指定 startX 開始試玩）。
 */
export function createStageSimulation(
  level: LevelData,
  options?: SimulationOptions,
): SimulationState {
  const startX = options?.startX ?? 64;
  const startY = options?.startY ?? level.spawnY;
  const viewportWidth = options?.viewportWidth ?? 1280;
  const viewportHeight = options?.viewportHeight ?? 720;

  const state: SimulationState = {
    mode: 'stage',
    status: 'playing',
    tick: 0,
    timeSec: 0,
    hitstopFrames: 0,
    cameraX: Math.max(0, startX - viewportWidth * 0.22),
    viewportWidth,
    viewportHeight,
    goalX: level.goalX,
    nextChunkX: 0,
    prevChunkExitY: startY,
    score: 0,
    combo: 0,
    maxCombo: 0,
    comboTimer: 0,
    kills: 0,
    treasuresCollected: 0,
    distance: 0,
    startX,
    nextEntitySeq: 1,
    player: createInitialPlayer(startX, startY),
    platforms: [],
    hazards: [],
    enemies: [],
    treasures: [],
    slashWaves: [],
    projectiles: [],
    chunkPool: [],
    enemyStats: options?.enemyStats ?? {},
    events: [],
  };

  appendLevelEntities(state, level, 0);
  return state;
}

/**
 * 建立無限跑酷模式模擬。
 */
export function createEndlessSimulation(
  chunks: LevelData[],
  options?: SimulationOptions,
  rng: () => number = Math.random,
): SimulationState {
  const startX = options?.startX ?? 64;
  const startY = options?.startY ?? 360;
  const viewportWidth = options?.viewportWidth ?? 1280;
  const viewportHeight = options?.viewportHeight ?? 720;

  const state: SimulationState = {
    mode: 'endless',
    status: 'playing',
    tick: 0,
    timeSec: 0,
    hitstopFrames: 0,
    cameraX: 0,
    viewportWidth,
    viewportHeight,
    goalX: undefined,
    nextChunkX: 960,
    prevChunkExitY: 440,
    score: 0,
    combo: 0,
    maxCombo: 0,
    comboTimer: 0,
    kills: 0,
    treasuresCollected: 0,
    distance: 0,
    startX,
    nextEntitySeq: 1,
    player: createInitialPlayer(startX, startY),
    // 起始安全跑道
    platforms: [
      {
        id: 'endless-start-ground',
        x: 0,
        y: 440,
        width: 960,
        height: 48,
        type: 'solid',
      },
    ],
    hazards: [],
    enemies: [],
    treasures: [],
    slashWaves: [],
    projectiles: [],
    chunkPool: chunks.filter((c) => c.mode === 'chunk' && c.chunkMeta !== undefined),
    enemyStats: options?.enemyStats ?? {},
    events: [],
  };

  ensureEndlessChunksAhead(state, rng);
  return state;
}

/**
 * 推進單個固定時間步長（60Hz）的遊戲模擬。
 */
export function stepSimulation(
  state: SimulationState,
  input: PlayerInput,
  rng: () => number = Math.random,
): SimulationState {
  state.events = [];

  if (state.status !== 'playing') {
    return state;
  }

  // 頓幀（Hitstop）期間暫停實體步進，保留打擊停頓感
  if (state.hitstopFrames > 0) {
    state.hitstopFrames -= 1;
    return state;
  }

  state.tick += 1;
  state.timeSec += FIXED_DT;

  // 1. 物理與移動
  stepPlayerPhysics(state.player, state.platforms, input, state.events, {
    cameraX: state.cameraX,
    viewportWidth: state.viewportWidth,
    viewportHeight: state.viewportHeight,
    rng,
  });

  // 2. 敵人 AI 與彈幕
  stepEnemies(state);

  // 3. 戰鬥、寶物與受傷
  stepCombat(state, input);

  // 4. 推進距離與鏡頭跟隨（主角固定在畫面左側 ~24%）
  const traveled = Math.max(0, state.player.x - state.startX);
  if (traveled > state.distance) {
    state.score += Math.floor(traveled - state.distance);
    state.distance = traveled;
  }
  const desiredCameraX = state.player.x - state.viewportWidth * 0.24;
  if (desiredCameraX > state.cameraX) {
    state.cameraX = desiredCameraX;
  }

  // 5. 檢查被鏡頭左緣擠出或墜落深淵
  if (
    state.status === 'playing' &&
    (state.player.y > state.viewportHeight + 180 ||
      state.player.x + state.player.width < state.cameraX - 40)
  ) {
    state.player.hp = 0;
    state.status = 'gameover';
    state.events.push({
      type: 'game_over',
      score: state.score,
      distance: Math.floor(state.distance),
    });
  }

  // 6. 關卡模式檢查抵達終點
  if (state.status === 'playing' && state.mode === 'stage' && state.goalX !== undefined) {
    if (state.player.x >= state.goalX) {
      state.status = 'cleared';
      state.score += 1000;
      state.events.push({ type: 'stage_clear', score: state.score });
    }
  }

  // 7. 無限模式預載前方 Chunk
  if (state.status === 'playing' && state.mode === 'endless') {
    ensureEndlessChunksAhead(state, rng);
  }

  return state;
}
