import {
  BASE_RUN_SPEED,
  COYOTE_TIME_SEC,
  DOUBLE_JUMP_VELOCITY,
  FIXED_DT,
  GRAVITY,
  JUMP_BUFFER_SEC,
  JUMP_CUT_MULTIPLIER,
  JUMP_VELOCITY,
  MAX_FALL_SPEED,
  ULTIMATE_BOUNCE_SPEED,
} from '../core/index.ts';
import type { Platform } from '../core/index.ts';
import type { GameEvent, PlayerInput, PlayerState } from './types.ts';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export interface DashBounds {
  cameraX: number;
  viewportWidth: number;
  viewportHeight: number;
  rng?: () => number;
}

function pickRandomInwardVelocity(
  normalX: number,
  normalY: number,
  currentVx: number,
  rng: () => number,
): { vx: number; vy: number } {
  // 角度一律偏向左或右（與水平夾角約 10°~30°），強化高速橫向衝刺感
  let dirX = normalX !== 0 ? Math.sign(normalX) : currentVx >= 0 ? 1 : -1;
  if (dirX === 0) dirX = rng() < 0.5 ? 1 : -1;

  const pitch = (0.18 + rng() * 0.34) * (Math.PI / 2) * (rng() < 0.5 ? 1 : -1);
  let dirY = Math.sin(pitch);
  if (normalY !== 0) {
    // 撞上下邊時確保垂直分量朝畫面內側
    dirY = Math.abs(dirY) * Math.sign(normalY);
  }
  const cosP = Math.cos(pitch);
  return {
    vx: dirX * cosP * ULTIMATE_BOUNCE_SPEED,
    vy: dirY * ULTIMATE_BOUNCE_SPEED,
  };
}

/**
 * 更新主角移動、跳躍（Coyote Time / Jump Buffer / 二段跳 / 單向平台穿落）與平台碰撞。
 */
export function stepPlayerPhysics(
  player: PlayerState,
  platforms: readonly Platform[],
  input: PlayerInput,
  events: GameEvent[],
  bounds?: DashBounds,
): void {
  const dt = FIXED_DT;

  // 大招期間：無視重力與地形阻擋，於目前畫面內高速偏向左右彈射衝撞
  if (player.dashTimer > 0 && bounds) {
    const rng = bounds.rng ?? Math.random;
    if (Math.hypot(player.vx, player.vy) < ULTIMATE_BOUNCE_SPEED * 0.5) {
      const init = pickRandomInwardVelocity(1, 0, player.vx, rng);
      player.vx = init.vx;
      player.vy = init.vy;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.grounded = false;
    player.doubleJumpAvailable = true;

    const minX = bounds.cameraX + 24;
    const maxX = Math.max(minX + 64, bounds.cameraX + bounds.viewportWidth - player.width - 24);
    const minY = 24;
    const maxY = Math.max(minY + 64, bounds.viewportHeight - player.height - 24);

    let bounced = false;
    let nx = 0;
    let ny = 0;

    if (player.x <= minX) {
      player.x = minX;
      nx = 1;
      bounced = true;
    } else if (player.x >= maxX) {
      player.x = maxX;
      nx = -1;
      bounced = true;
    }

    if (player.y <= minY) {
      player.y = minY;
      ny = 1;
      bounced = true;
    } else if (player.y >= maxY) {
      player.y = maxY;
      ny = -1;
      bounced = true;
    }

    if (bounced) {
      const next = pickRandomInwardVelocity(nx, ny, player.vx, rng);
      player.vx = next.vx;
      player.vy = next.vy;
      // 每次反彈清空已命中清單，讓角色能再次衝撞殘血敵人/BOSS
      player.dashHitIds = [];
    }
    return;
  }

  // 1. 寬容計時器更新
  if (player.grounded) {
    player.coyoteTimer = COYOTE_TIME_SEC;
    player.doubleJumpAvailable = true;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (input.jumpPressed) {
    player.jumpBufferTimer = JUMP_BUFFER_SEC;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  if (player.dropThroughTimer > 0) {
    player.dropThroughTimer = Math.max(0, player.dropThroughTimer - dt);
  }

  // 2. 水平速度決定（大招突進 > 超載微加速 > 基礎自動向右奔跑）
  if (player.dashTimer > 0) {
    player.vx = BASE_RUN_SPEED * 2.8;
  } else if (player.overdriveTimer > 0) {
    player.vx = BASE_RUN_SPEED * 1.15;
  } else {
    player.vx = BASE_RUN_SPEED;
  }

  // 3. 跳躍與穿落處理
  if (input.downHeld && input.jumpPressed && player.grounded) {
    // 檢查腳下是否為單向平台，若是則穿落
    const standingOnOneWay = platforms.some(
      (p) =>
        p.type === 'oneway' &&
        player.x + player.width > p.x &&
        player.x < p.x + p.width &&
        Math.abs(player.y + player.height - p.y) <= 4,
    );
    if (standingOnOneWay) {
      player.dropThroughTimer = 0.2;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.y += 2;
    }
  }

  if (player.jumpBufferTimer > 0) {
    if (player.coyoteTimer > 0) {
      player.vy = JUMP_VELOCITY;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      events.push({ type: 'jump', isDouble: false, x: player.x, y: player.y });
    } else if (player.doubleJumpAvailable) {
      player.vy = DOUBLE_JUMP_VELOCITY;
      player.doubleJumpAvailable = false;
      player.jumpBufferTimer = 0;
      events.push({ type: 'jump', isDouble: true, x: player.x, y: player.y });
    }
  }

  // 可變跳躍高度：上升過程中放開跳躍鍵則衰減向上速度
  if (!input.jumpHeld && player.vy < 0 && player.dashTimer <= 0) {
    player.vy *= Math.pow(JUMP_CUT_MULTIPLIER, dt * 18);
  }

  // 4. 重力（大招衝刺期間暫時維持水平滯空）
  if (player.dashTimer > 0) {
    player.vy = 0;
  } else {
    player.vy = Math.min(MAX_FALL_SPEED, player.vy + GRAVITY * dt);
  }

  // 5. X 軸移動與實心牆壁碰撞
  player.x += player.vx * dt;
  for (const p of platforms) {
    if (p.type !== 'solid') continue;
    if (rectsOverlap(player, p)) {
      if (player.vx > 0) {
        player.x = p.x - player.width;
      }
    }
  }

  // 6. Y 軸移動與平台著地碰撞
  const prevBottom = player.y + player.height;
  player.y += player.vy * dt;
  player.grounded = false;

  for (const p of platforms) {
    if (player.x + player.width <= p.x || player.x >= p.x + p.width) {
      continue;
    }

    if (p.type === 'oneway') {
      if (player.dropThroughTimer > 0) continue;
      // 僅在向下落且上一幀底部高於或等於平台上緣時著地
      if (player.vy >= 0 && prevBottom <= p.y + 6 && player.y + player.height >= p.y) {
        player.y = p.y - player.height;
        player.vy = 0;
        player.grounded = true;
      }
      continue;
    }

    // Solid 平台
    if (rectsOverlap(player, p)) {
      if (player.vy >= 0 && prevBottom <= p.y + 12) {
        player.y = p.y - player.height;
        player.vy = 0;
        player.grounded = true;
      } else if (player.vy < 0) {
        // 頭頂撞到天花板
        player.y = p.y + p.height;
        player.vy = 0;
      }
    }
  }
}
