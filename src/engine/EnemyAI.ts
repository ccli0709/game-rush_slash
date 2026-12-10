import { FIXED_DT } from '../core/index.ts';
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
            ttl: 3.5,
          });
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
