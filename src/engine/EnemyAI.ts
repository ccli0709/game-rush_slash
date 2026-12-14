import { BASE_RUN_SPEED, FIXED_DT } from '../core/index.ts';
import type { SimulationState } from './types.ts';

/**
 * 更新所有敵人 AI 與敵方彈幕。
 */
export function stepEnemies(state: SimulationState): void {
  const dt = FIXED_DT;
  const { player } = state;

  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    enemy.aiTimer += dt;

    switch (enemy.kind) {
      case 'walker': {
        if (enemy.patrolRange > 0) {
          const speed = 75;
          enemy.x += enemy.facing * speed * dt;
          if (enemy.x > enemy.spawnX + enemy.patrolRange) {
            enemy.x = enemy.spawnX + enemy.patrolRange;
            enemy.facing = -1;
          } else if (enemy.x < enemy.spawnX - enemy.patrolRange) {
            enemy.x = enemy.spawnX - enemy.patrolRange;
            enemy.facing = 1;
          }
        }
        break;
      }

      case 'flyer': {
        enemy.y = enemy.baseY + Math.sin(enemy.aiTimer * 3.5) * 42;
        enemy.x -= 45 * dt;
        break;
      }

      case 'charger': {
        const dx = enemy.x - player.x;
        const dy = Math.abs(enemy.y - player.y);
        if (!enemy.triggered && dx > 0 && dx < 440 && dy < 120) {
          enemy.triggered = true;
          enemy.facing = -1;
        }
        if (enemy.triggered) {
          enemy.x -= 280 * dt;
        }
        break;
      }

      case 'turret': {
        const dx = enemy.x - player.x;
        if (dx > -100 && dx < state.viewportWidth && enemy.aiTimer >= 2.1) {
          enemy.aiTimer = 0;
          const originX = enemy.x;
          const originY = enemy.y + enemy.height * 0.4;
          const targetX = player.x + player.width / 2;
          const targetY = player.y + player.height / 2;
          const len = Math.hypot(targetX - originX, targetY - originY) || 1;
          const speed = 260;

          state.projectiles.push({
            id: `proj-${state.nextEntitySeq++}`,
            x: originX,
            y: originY,
            vx: ((targetX - originX) / len) * speed,
            vy: ((targetY - originY) / len) * speed,
            radius: 7,
            damage: enemy.damage,
            ttl: 3.5,
          });
        }
        break;
      }

      case 'boss_shogun':
      case 'boss_oni': {
        enemy.facing = -1;
        const isShogun = enemy.kind === 'boss_shogun';
        const dx = enemy.x - player.x;

        if (!enemy.triggered && dx < state.viewportWidth * 1.1) {
          enemy.triggered = true;
          enemy.aiTimer = 0;
        }
        if (!enemy.triggered) break;

        // 持續向右推進（跟隨跑酷主角），並動態靠近主角維持壓迫距離
        const desiredOffset = isShogun ? 170 : 150;
        const distDiff = dx - desiredOffset;
        let approachVx = 0;
        if (distDiff > 16) {
          // 離主角較遠時放慢相對右移，主動貼近
          approachVx = -Math.min(130, distDiff * 1.2);
        } else if (distDiff < -24) {
          // 落到主角左側時加速向右追上
          approachVx = Math.min(160, -distDiff * 1.4);
        }
        enemy.x += (BASE_RUN_SPEED + approachVx) * dt;

        // 垂直方向緩慢靠攏主角高度（限制在初始高度 ±90 內）
        const targetY = Math.max(
          enemy.baseY - 90,
          Math.min(enemy.baseY + 90, player.y - (enemy.height - player.height) * 0.5),
        );
        enemy.y += (targetY - enemy.y) * Math.min(1, dt * 3.0);

        // 週期性向左攻擊
        const attackInterval = isShogun ? 1.7 : 1.4;
        if (enemy.aiTimer >= attackInterval) {
          enemy.aiTimer = 0;
          const originX = enemy.x - 4;
          const originY = enemy.y + enemy.height * 0.45;
          const targetX = player.x + player.width / 2;
          const targetY = player.y + player.height / 2;

          if (isShogun) {
            // 鬼將軍：突進逼近 + 高速水平劍氣彈
            enemy.x -= 28;
            state.projectiles.push({
              id: `proj-${state.nextEntitySeq++}`,
              x: originX,
              y: originY,
              vx: -340,
              vy: Math.max(-90, Math.min(90, (targetY - originY) * 0.8)),
              radius: 10,
              damage: enemy.damage,
              ttl: 3.0,
            });
          } else {
            // 紅蓮妖鬼：雙發扇形火焰彈
            const baseLen = Math.hypot(targetX - originX, targetY - originY) || 1;
            const baseAngle = Math.atan2(targetY - originY, targetX - originX);
            for (const offset of [-0.18, 0.18]) {
              const ang = baseAngle + offset;
              const speed = 290;
              state.projectiles.push({
                id: `proj-${state.nextEntitySeq++}`,
                x: originX,
                y: originY,
                vx: Math.cos(ang) * speed,
                vy: Math.sin(ang) * speed,
                radius: 10,
                damage: enemy.damage,
                ttl: 3.2,
              });
            }
            // 保底避免完全無動作
            if (baseLen < 0) break;
          }
        }
        break;
      }
    }
  }

  // 更新敵方彈幕
  for (const proj of state.projectiles) {
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.ttl -= dt;
  }
  state.projectiles = state.projectiles.filter((p) => p.ttl > 0);
}
