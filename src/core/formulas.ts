import {
  BASE_RUN_SPEED,
  DOUBLE_JUMP_VELOCITY,
  FIXED_DT,
  GRAVITY,
  JUMP_VELOCITY,
  MAX_FALL_SPEED,
  VOLCANO_CYCLE_SEC,
  VOLCANO_ERUPT_START_SEC,
  VOLCANO_WARN_START_SEC,
} from './constants.ts';

export interface WeaponStats {
  level: number;
  damage: number;
  cooldownSec: number;
  reachWidth: number;
  reachHeight: number;
  comboHits: number;
  waveCount: number;
  canDestroyProjectiles: boolean;
}

export interface UltimateStats {
  level: number;
  kind: 'dash_slash' | 'shockwave_nova' | 'overdrive';
  dashDamage: number;
  dashDistance: number;
  invincibleSec: number;
  fullScreenSlash: boolean;
  clearsProjectiles: boolean;
  overdriveDurationSec: number;
}

export interface JumpReachInfo {
  singleJumpMaxHeight: number;
  doubleJumpMaxHeight: number;
}

export interface ArcPoint {
  x: number;
  y: number;
}

/**
 * 依武器核心等級計算一般攻擊數值與形態。
 */
export function getWeaponStats(level: number): WeaponStats {
  const lv = Math.max(1, Math.floor(level));

  if (lv === 1) {
    return {
      level: 1,
      damage: 10,
      cooldownSec: 0.28,
      reachWidth: 74,
      reachHeight: 66, // 1.5x PLAYER_HEIGHT (44 * 1.5 = 66)
      comboHits: 1,
      waveCount: 0,
      canDestroyProjectiles: false,
    };
  }

  if (lv === 2) {
    return {
      level: 2,
      damage: 14,
      cooldownSec: 0.22,
      reachWidth: 104,
      reachHeight: 84,
      comboHits: 2,
      waveCount: 0,
      canDestroyProjectiles: false,
    };
  }

  if (lv === 3) {
    return {
      level: 3,
      damage: 16,
      cooldownSec: 0.2,
      reachWidth: 132,
      reachHeight: 102,
      comboHits: 2,
      waveCount: 1,
      canDestroyProjectiles: false,
    };
  }

  const overflow = lv - 4;
  return {
    level: lv,
    damage: Math.round(18 * Math.pow(1.2, overflow)),
    cooldownSec: 0.18,
    reachWidth: Math.min(260, 152 + overflow * 14),
    reachHeight: Math.min(180, 116 + overflow * 10),
    comboHits: 2,
    waveCount: 2,
    canDestroyProjectiles: true,
  };
}

/**
 * 依奧義核心等級計算大招形態與傷害倍率。
 */
export function getUltimateStats(level: number): UltimateStats {
  const lv = Math.max(1, Math.floor(level));

  if (lv === 1) {
    return {
      level: 1,
      kind: 'dash_slash',
      dashDamage: 45,
      dashDistance: 360,
      invincibleSec: 0.45,
      fullScreenSlash: false,
      clearsProjectiles: false,
      overdriveDurationSec: 0,
    };
  }

  if (lv === 2) {
    return {
      level: 2,
      kind: 'shockwave_nova',
      dashDamage: 75,
      dashDistance: 420,
      invincibleSec: 0.65,
      fullScreenSlash: true,
      clearsProjectiles: true,
      overdriveDurationSec: 0,
    };
  }

  const overflow = lv - 3;
  return {
    level: lv,
    kind: 'overdrive',
    dashDamage: 90 + overflow * 25,
    dashDistance: 440,
    invincibleSec: 0.8,
    fullScreenSlash: true,
    clearsProjectiles: true,
    overdriveDurationSec: 5 + overflow,
  };
}

/**
 * 計算實際獲得的大招能量（套用 Combo 與超載加成）。
 */
export function calcEnergyGain(
  baseGain: number,
  combo: number,
  overdriveActive: boolean,
): number {
  if (baseGain <= 0) return 0;
  let multiplier = 1;
  if (combo >= 5) {
    multiplier *= 1.25;
  }
  if (overdriveActive) {
    multiplier *= 1.5;
  }
  return Math.round(baseGain * multiplier * 100) / 100;
}

/**
 * 計算理想情況下的單跳與二段跳最大垂直上升高度（px）。
 */
export function calcMaxJumpReach(): JumpReachInfo {
  const singleJumpMaxHeight = (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY);
  const secondJumpGain = (DOUBLE_JUMP_VELOCITY * DOUBLE_JUMP_VELOCITY) / (2 * GRAVITY);
  return {
    singleJumpMaxHeight,
    doubleJumpMaxHeight: singleJumpMaxHeight + secondJumpGain,
  };
}

/**
 * 檢查下一個 Chunk 的入口高度是否可由上一個 Chunk 的出口安全跳達。
 * 注意：Y 軸向下為正，因此 prevExitY - nextEntryY > 0 代表向上跳。
 */
export function isChunkReachable(prevExitY: number, nextEntryY: number): boolean {
  const upwardDelta = prevExitY - nextEntryY;
  if (upwardDelta <= 0) {
    // 往下落或平接皆可達
    return true;
  }
  const { doubleJumpMaxHeight } = calcMaxJumpReach();
  // 保留 15% 安全餘裕
  return upwardDelta <= doubleJumpMaxHeight * 0.85;
}

/**
 * 產生跳躍拋物線採樣點，供編輯器 Ghost Arc 參考線顯示。
 */
export function computeJumpArcPoints(
  startX: number,
  startY: number,
  options?: { runSpeed?: number; includeDoubleJump?: boolean; steps?: number },
): ArcPoint[] {
  const runSpeed = options?.runSpeed ?? BASE_RUN_SPEED;
  const includeDoubleJump = options?.includeDoubleJump ?? false;
  const steps = options?.steps ?? 75;

  const points: ArcPoint[] = [{ x: startX, y: startY }];
  let x = startX;
  let y = startY;
  let vy = JUMP_VELOCITY;
  let doubleJumpUsed = false;

  for (let i = 0; i < steps; i++) {
    // 接近單跳頂點（vy 由負轉正）時觸發二段跳
    if (includeDoubleJump && !doubleJumpUsed && vy >= 0) {
      vy = DOUBLE_JUMP_VELOCITY;
      doubleJumpUsed = true;
    }

    vy = Math.min(MAX_FALL_SPEED, vy + GRAVITY * FIXED_DT);
    x += runSpeed * FIXED_DT;
    y += vy * FIXED_DT;
    points.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  }

  return points;
}

export type VolcanoPhase = 'idle' | 'warning' | 'erupting';

/**
 * 依遊戲時間與火山 X 座標計算週期相位（確保渲染與傷害判定完全同步）。
 */
export function getVolcanoPhase(timeSec: number, hazardX: number): {
  phase: VolcanoPhase;
  progress: number;
} {
  const offset = ((hazardX * 0.017) % VOLCANO_CYCLE_SEC + VOLCANO_CYCLE_SEC) % VOLCANO_CYCLE_SEC;
  const t = (timeSec + offset) % VOLCANO_CYCLE_SEC;
  if (t >= VOLCANO_ERUPT_START_SEC) {
    return {
      phase: 'erupting',
      progress: (t - VOLCANO_ERUPT_START_SEC) / (VOLCANO_CYCLE_SEC - VOLCANO_ERUPT_START_SEC),
    };
  }
  if (t >= VOLCANO_WARN_START_SEC) {
    return {
      phase: 'warning',
      progress: (t - VOLCANO_WARN_START_SEC) / (VOLCANO_ERUPT_START_SEC - VOLCANO_WARN_START_SEC),
    };
  }
  return {
    phase: 'idle',
    progress: t / VOLCANO_WARN_START_SEC,
  };
}
