import {
  calcScaledEnemyStats,
  getEnemyBaseStats,
  isChunkReachable,
  type LevelData,
} from '../core/index.ts';
import type { ActiveEnemy, ActiveTreasure, SimulationState } from './types.ts';

function getEnemyDimensions(kind: LevelData['enemies'][number]['kind']): { width: number; height: number } {
  switch (kind) {
    case 'flyer':
      return { width: 32, height: 28 };
    case 'charger':
      return { width: 36, height: 36 };
    case 'turret':
      return { width: 32, height: 38 };
    case 'boss_shogun':
    case 'boss_oni':
      return { width: 64, height: 64 };
    case 'walker':
    default:
      return { width: 30, height: 36 };
  }
}

/**
 * 將關卡或 Chunk 內的實體平移 offsetX 後注入模擬狀態。
 */
export function appendLevelEntities(state: SimulationState, level: LevelData, offsetX: number): void {
  const seqPrefix = `inst-${state.nextEntitySeq++}`;

  for (const p of level.platforms) {
    state.platforms.push({
      ...p,
      id: `${seqPrefix}-${p.id}`,
      x: p.x + offsetX,
    });
  }

  for (const h of level.hazards) {
    state.hazards.push({
      ...h,
      id: `${seqPrefix}-${h.id}`,
      x: h.x + offsetX,
    });
  }

  const difficulty =
    level.mode === 'chunk' ? (level.chunkMeta?.difficulty ?? 1) : (level.difficulty ?? 1);

  for (const e of level.enemies) {
    const dim = getEnemyDimensions(e.kind);
    const configured = getEnemyBaseStats(e.kind, state.enemyStats);
    const hasOverride = state.enemyStats?.[e.kind] !== undefined;
    const baseHp = hasOverride ? configured.hp : e.hp;
    const scaled = calcScaledEnemyStats({ hp: baseHp, damage: configured.damage }, difficulty);
    const enemy: ActiveEnemy = {
      id: `${seqPrefix}-${e.id}`,
      kind: e.kind,
      x: e.x + offsetX,
      y: e.y,
      baseY: e.y,
      spawnX: e.x + offsetX,
      width: dim.width,
      height: dim.height,
      vx: 0,
      vy: 0,
      hp: scaled.hp,
      maxHp: scaled.hp,
      damage: scaled.damage,
      patrolRange: e.patrolRange,
      facing: -1,
      aiTimer: 0,
      triggered: false,
      alive: true,
    };
    state.enemies.push(enemy);
  }

  for (const t of level.treasures) {
    const treasure: ActiveTreasure = {
      id: `${seqPrefix}-${t.id}`,
      kind: t.kind,
      x: t.x + offsetX,
      y: t.y,
      width: 24,
      height: 24,
      collected: false,
    };
    state.treasures.push(treasure);
  }
}

/**
 * 無限模式：確保鏡頭前方至少預載 2 個螢幕寬度的 Chunk，並清理後方已離開畫面的實體。
 */
export function ensureEndlessChunksAhead(
  state: SimulationState,
  rng: () => number = Math.random,
): void {
  if (state.mode !== 'endless' || state.chunkPool.length === 0) {
    return;
  }

  const preloadHorizon = state.cameraX + state.viewportWidth * 2;

  while (state.nextChunkX < preloadHorizon) {
    // 依距離遞增難度（每 2000px 升一級，上限 5）
    const targetDifficulty = Math.min(5, 1 + Math.floor(state.distance / 2000));

    let candidates = state.chunkPool.filter(
      (c) =>
        c.chunkMeta !== undefined &&
        c.chunkMeta.difficulty <= targetDifficulty &&
        isChunkReachable(state.prevChunkExitY, c.chunkMeta.entryY),
    );

    if (candidates.length === 0) {
      candidates = state.chunkPool.filter(
        (c) => c.chunkMeta !== undefined && isChunkReachable(state.prevChunkExitY, c.chunkMeta.entryY),
      );
    }

    if (candidates.length === 0) {
      candidates = state.chunkPool.filter((c) => c.chunkMeta !== undefined);
    }

    if (candidates.length === 0) break;

    const picked = candidates[Math.floor(rng() * candidates.length)];
    const meta = picked.chunkMeta!;
    appendLevelEntities(state, picked, state.nextChunkX);
    state.nextChunkX += meta.width;
    state.prevChunkExitY = meta.exitY;
  }

  // 回收鏡頭左側 -400px 之前的舊實體，維持長時間遊玩效能
  const cullX = state.cameraX - 400;
  state.platforms = state.platforms.filter((p) => p.x + p.width >= cullX);
  state.hazards = state.hazards.filter((h) => h.x + h.width >= cullX);
  state.enemies = state.enemies.filter((e) => e.alive && e.x + e.width >= cullX);
  state.treasures = state.treasures.filter((t) => !t.collected && t.x + t.width >= cullX);
}
