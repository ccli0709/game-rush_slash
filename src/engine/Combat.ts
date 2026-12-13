import {
  BASE_RUN_SPEED,
  BOSS_ONI_BONUS_SCORE,
  BOSS_SHOGUN_BONUS_SCORE,
  calcEnergyGain,
  COMBO_TIMEOUT_SEC,
  ENERGY_ON_BOSS_KILL,
  ENERGY_ON_GEM,
  ENERGY_ON_HIT,
  ENERGY_ON_KILL,
  ENERGY_ON_ULTIMATE_CORE,
  FIXED_DT,
  getUltimateStats,
  getVolcanoPhase,
  getWeaponStats,
  HITSTOP_KILL_FRAMES,
  HITSTOP_LIGHT_FRAMES,
  HITSTOP_ULTIMATE_FRAMES,
  HURT_INVINCIBLE_SEC,
  MAX_ULTIMATE_ENERGY,
  POISON_DAMAGE,
  POISON_DURATION_SEC,
  POISON_TICK_SEC,
  SPIKE_DAMAGE,
  ULTIMATE_BOUNCE_SPEED,
  ULTIMATE_DURATION_SEC,
  VOLCANO_DAMAGE,
  VOLCANO_ERUPT_HEIGHT,
} from '../core/index.ts';
import { rectsOverlap, type Rect } from './Physics.ts';
import type { ActiveEnemy, PlayerInput, SimulationState, SlashWave } from './types.ts';

function applyDamageToEnemy(
  state: SimulationState,
  enemy: ActiveEnemy,
  damage: number,
  fromUltimate: boolean,
): void {
  if (!enemy.alive) return;
  enemy.hp -= damage;
  const killed = enemy.hp <= 0;
  if (killed) {
    enemy.alive = false;
    state.kills += 1;
    state.combo += 1;
    if (state.combo > state.maxCombo) {
      state.maxCombo = state.combo;
    }
    state.comboTimer = COMBO_TIMEOUT_SEC;
    state.score += 100 * Math.min(5, Math.max(1, state.combo));
    const isBoss = enemy.kind === 'boss_shogun' || enemy.kind === 'boss_oni';
    if (isBoss) {
      const bossKind = enemy.kind as 'boss_shogun' | 'boss_oni';
      const bonusScore =
        bossKind === 'boss_oni' ? BOSS_ONI_BONUS_SCORE : BOSS_SHOGUN_BONUS_SCORE;
      state.score += bonusScore;
      state.player.energy = Math.min(
        MAX_ULTIMATE_ENERGY,
        state.player.energy + ENERGY_ON_BOSS_KILL,
      );
      state.hitstopFrames = Math.max(state.hitstopFrames, HITSTOP_ULTIMATE_FRAMES);
      state.events.push({
        type: 'boss_defeated',
        kind: bossKind,
        bonusScore,
        x: enemy.x + enemy.width / 2,
        y: enemy.y + enemy.height / 2,
      });
    } else {
      if (!fromUltimate) {
        const gain = calcEnergyGain(ENERGY_ON_KILL, state.combo, state.player.overdriveTimer > 0);
        state.player.energy = Math.min(MAX_ULTIMATE_ENERGY, state.player.energy + gain);
      }
      state.hitstopFrames = Math.max(state.hitstopFrames, HITSTOP_KILL_FRAMES);
    }
  } else {
    state.comboTimer = COMBO_TIMEOUT_SEC;
    state.score += 20;
    if (!fromUltimate) {
      const gain = calcEnergyGain(ENERGY_ON_HIT, state.combo, state.player.overdriveTimer > 0);
      state.player.energy = Math.min(MAX_ULTIMATE_ENERGY, state.player.energy + gain);
    }
    state.hitstopFrames = Math.max(state.hitstopFrames, HITSTOP_LIGHT_FRAMES);
  }

  state.events.push({
    type: 'hit_enemy',
    enemyId: enemy.id,
    damage,
    killed,
    x: enemy.x + enemy.width / 2,
    y: enemy.y + enemy.height / 2,
  });
}

function spawnSlashWaves(state: SimulationState, count: number, damage: number, canDestroyProjectiles: boolean): void {
  const { player } = state;
  const wStats = getWeaponStats(player.weaponLevel);
  const waveHeight = Math.round(Math.min(120, Math.max(48, wStats.reachHeight * 0.65)));
  const waveWidth = Math.round(30 + Math.min(28, (player.weaponLevel - 1) * 6));
  const baseSpeed = BASE_RUN_SPEED * 2.5;
  for (let i = 0; i < count; i++) {
    const offsetY = count === 2 ? (i === 0 ? -18 : 18) : 0;
    const wave: SlashWave = {
      id: `wave-${state.nextEntitySeq++}`,
      x: player.x + player.width,
      y: player.y + player.height / 2 - waveHeight / 2 + offsetY,
      vx: baseSpeed,
      vy: 0,
      width: waveWidth,
      height: waveHeight,
      damage: Math.round(damage * 0.75),
      canDestroyProjectiles,
      ttl: 0.58 + Math.min(0.28, (player.weaponLevel - 3) * 0.06),
      hitIds: [],
    };
    state.slashWaves.push(wave);
  }
}

export function stepCombat(state: SimulationState, input: PlayerInput): void {
  const dt = FIXED_DT;
  const { player } = state;

  // 1. 計時器遞減
  const wasDashing = player.dashTimer > 0;
  player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  player.attackAnimTimer = Math.max(0, player.attackAnimTimer - dt);
  player.invincibleTimer = Math.max(0, player.invincibleTimer - dt);
  player.dashTimer = Math.max(0, player.dashTimer - dt);
  player.overdriveTimer = Math.max(0, player.overdriveTimer - dt);

  // 大招結束瞬間移至畫面最上方落下並補回二段跳，避免停在平台下方墜落死亡
  if (wasDashing && player.dashTimer === 0) {
    const safeMinX = state.cameraX + 48;
    const safeMaxX = Math.max(
      safeMinX,
      state.cameraX + state.viewportWidth - player.width - 48,
    );
    player.x = Math.min(safeMaxX, Math.max(safeMinX, player.x));
    player.y = 24;
    player.vy = 0;
    player.grounded = false;
    player.doubleJumpAvailable = true;
    player.dashHitIds = [];
  }

  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) {
      state.combo = 0;
    }
  }

  // 2. 大招觸發
  if (input.ultimatePressed && player.energy >= MAX_ULTIMATE_ENERGY) {
    const ult = getUltimateStats(player.ultimateLevel);
    const dirX = Math.random() < 0.5 ? 1 : -1;
    const pitch = (0.18 + Math.random() * 0.34) * (Math.PI / 2) * (Math.random() < 0.5 ? 1 : -1);
    player.energy = 0;
    player.dashTimer = ULTIMATE_DURATION_SEC;
    player.dashHitIds = [];
    player.vx = dirX * Math.cos(pitch) * ULTIMATE_BOUNCE_SPEED;
    player.vy = Math.sin(pitch) * ULTIMATE_BOUNCE_SPEED;
    player.invincibleTimer = Math.max(
      player.invincibleTimer,
      Math.max(ult.invincibleSec, ULTIMATE_DURATION_SEC + 0.35),
    );
    state.hitstopFrames = Math.max(state.hitstopFrames, HITSTOP_ULTIMATE_FRAMES);

    if (ult.clearsProjectiles) {
      state.projectiles = [];
    }

    if (ult.fullScreenSlash) {
      const screenLeft = state.cameraX - 40;
      const screenRight = state.cameraX + state.viewportWidth + 80;
      for (const enemy of state.enemies) {
        if (!enemy.alive) continue;
        if (enemy.x + enemy.width >= screenLeft && enemy.x <= screenRight) {
          applyDamageToEnemy(state, enemy, ult.dashDamage, true);
        }
      }
    }

    if (ult.overdriveDurationSec > 0) {
      player.overdriveTimer = ult.overdriveDurationSec;
    }

    state.events.push({
      type: 'ultimate',
      kind: ult.kind,
      x: player.x + player.width / 2,
      y: player.y + player.height / 2,
    });
  }

  // 3. 大招旋轉隨機衝撞路徑斬殺
  if (player.dashTimer > 0) {
    const ult = getUltimateStats(player.ultimateLevel);
    const dashHitbox: Rect = {
      x: player.x - 16,
      y: player.y - 16,
      width: player.width + 32,
      height: player.height + 32,
    };
    for (const enemy of state.enemies) {
      if (enemy.alive && !player.dashHitIds.includes(enemy.id) && rectsOverlap(dashHitbox, enemy)) {
        player.dashHitIds.push(enemy.id);
        applyDamageToEnemy(state, enemy, ult.dashDamage, true);
      }
    }
  }

  // 4. 一般攻擊
  if (input.attackPressed && player.attackCooldown <= 0) {
    const baseWeapon = getWeaponStats(player.weaponLevel);
    const overdrive = player.overdriveTimer > 0;
    const waveCount = overdrive ? Math.max(1, baseWeapon.waveCount) : baseWeapon.waveCount;
    const canDestroyProj = overdrive || baseWeapon.canDestroyProjectiles;

    player.attackCooldown = baseWeapon.cooldownSec;
    player.attackAnimTimer = 0.16;
    player.comboStep = (player.comboStep + 1) % Math.max(1, baseWeapon.comboHits);

    const slashBox: Rect = {
      x: player.x + player.width * 0.5,
      y: player.y + player.height / 2 - baseWeapon.reachHeight / 2,
      width: baseWeapon.reachWidth,
      height: baseWeapon.reachHeight,
    };

    state.events.push({
      type: 'attack',
      level: baseWeapon.level,
      x: slashBox.x,
      y: slashBox.y,
      width: slashBox.width,
      height: slashBox.height,
    });

    for (const enemy of state.enemies) {
      if (enemy.alive && rectsOverlap(slashBox, enemy)) {
        applyDamageToEnemy(state, enemy, baseWeapon.damage, false);
      }
    }

    if (canDestroyProj) {
      state.projectiles = state.projectiles.filter((proj) => {
        const projRect: Rect = {
          x: proj.x - proj.radius,
          y: proj.y - proj.radius,
          width: proj.radius * 2,
          height: proj.radius * 2,
        };
        return !rectsOverlap(slashBox, projRect);
      });
    }

    if (waveCount > 0) {
      spawnSlashWaves(state, waveCount, baseWeapon.damage, canDestroyProj);
    }
  }

  // 5. 劍氣波移動與碰撞
  for (const wave of state.slashWaves) {
    wave.x += wave.vx * dt;
    wave.y += wave.vy * dt;
    wave.ttl -= dt;

    for (const enemy of state.enemies) {
      if (!enemy.alive || wave.hitIds.includes(enemy.id)) continue;
      if (rectsOverlap(wave, enemy)) {
        wave.hitIds.push(enemy.id);
        applyDamageToEnemy(state, enemy, wave.damage, false);
      }
    }

    if (wave.canDestroyProjectiles) {
      state.projectiles = state.projectiles.filter((proj) => {
        const projRect: Rect = {
          x: proj.x - proj.radius,
          y: proj.y - proj.radius,
          width: proj.radius * 2,
          height: proj.radius * 2,
        };
        return !rectsOverlap(wave, projRect);
      });
    }
  }
  state.slashWaves = state.slashWaves.filter((w) => w.ttl > 0);

  // 6. 寶物拾取
  for (const treasure of state.treasures) {
    if (treasure.collected) continue;
    if (rectsOverlap(player, treasure)) {
      treasure.collected = true;
      state.treasuresCollected += 1;
      switch (treasure.kind) {
        case 'weapon_core':
          player.weaponLevel += 1;
          state.score += 250;
          break;
        case 'ultimate_core': {
          player.ultimateLevel += 1;
          const gain = calcEnergyGain(
            ENERGY_ON_ULTIMATE_CORE,
            state.combo,
            player.overdriveTimer > 0,
          );
          player.energy = Math.min(MAX_ULTIMATE_ENERGY, player.energy + gain);
          state.score += 250;
          break;
        }
        case 'heal':
          player.hp = Math.min(player.maxHp, player.hp + 1);
          state.score += 100;
          break;
        case 'gem': {
          const gain = calcEnergyGain(ENERGY_ON_GEM, state.combo, player.overdriveTimer > 0);
          player.energy = Math.min(MAX_ULTIMATE_ENERGY, player.energy + gain);
          state.score += 50;
          break;
        }
      }
      state.events.push({
        type: 'collect_treasure',
        kind: treasure.kind,
        x: treasure.x,
        y: treasure.y,
      });
    }
  }

  // 7. 毒池持續傷害（DoT）
  if (player.poisonTimer > 0) {
    player.poisonTimer = Math.max(0, player.poisonTimer - dt);
    player.poisonTickTimer -= dt;
    if (player.poisonTickTimer <= 0 && player.dashTimer <= 0) {
      player.poisonTickTimer = POISON_TICK_SEC;
      player.hp = Math.max(0, Math.round((player.hp - POISON_DAMAGE) * 2) / 2);
      state.events.push({
        type: 'player_hurt',
        hp: player.hp,
        x: player.x + player.width / 2,
        y: player.y + player.height / 2,
      });
      if (player.hp <= 0) {
        state.status = 'gameover';
        state.events.push({
          type: 'game_over',
          score: state.score,
          distance: Math.floor(state.distance),
        });
      }
    }
  }

  // 8. 玩家受傷判定
  if (state.status === 'playing' && player.invincibleTimer <= 0 && player.dashTimer <= 0) {
    let hitDamage = 0;

    for (const enemy of state.enemies) {
      if (enemy.alive && rectsOverlap(player, enemy)) {
        hitDamage = SPIKE_DAMAGE;
        break;
      }
    }

    if (hitDamage === 0) {
      for (const hazard of state.hazards) {
        if (hazard.kind === 'poison') {
          const poolRect: Rect = {
            x: hazard.x + 2,
            y: hazard.y + 4,
            width: Math.max(8, hazard.width - 4),
            height: 20,
          };
          if (rectsOverlap(player, poolRect)) {
            if (player.poisonTimer <= 0) {
              // 剛踩進毒池立刻造成一次小額傷害並開始持續計時
              hitDamage = POISON_DAMAGE;
              player.poisonTickTimer = POISON_TICK_SEC;
            }
            player.poisonTimer = POISON_DURATION_SEC;
            break;
          }
          continue;
        }

        if (hazard.kind === 'volcano') {
          const { phase } = getVolcanoPhase(state.timeSec, hazard.x);
          if (phase === 'erupting') {
            const lavaRect: Rect = {
              x: hazard.x + 4,
              y: hazard.y - VOLCANO_ERUPT_HEIGHT,
              width: Math.max(12, hazard.width - 8),
              height: VOLCANO_ERUPT_HEIGHT + 24,
            };
            if (rectsOverlap(player, lavaRect)) {
              hitDamage = VOLCANO_DAMAGE;
              break;
            }
          }
          continue;
        }

        // spike
        const hazardRect: Rect = {
          x: hazard.x + 4,
          y: hazard.y + 4,
          width: Math.max(8, hazard.width - 8),
          height: 20,
        };
        if (rectsOverlap(player, hazardRect)) {
          hitDamage = SPIKE_DAMAGE;
          break;
        }
      }
    }

    if (hitDamage === 0) {
      for (let i = 0; i < state.projectiles.length; i++) {
        const proj = state.projectiles[i];
        const projRect: Rect = {
          x: proj.x - proj.radius,
          y: proj.y - proj.radius,
          width: proj.radius * 2,
          height: proj.radius * 2,
        };
        if (rectsOverlap(player, projRect)) {
          hitDamage = SPIKE_DAMAGE;
          state.projectiles.splice(i, 1);
          break;
        }
      }
    }

    if (hitDamage > 0) {
      player.hp = Math.max(0, Math.round((player.hp - hitDamage) * 2) / 2);
      player.invincibleTimer = HURT_INVINCIBLE_SEC;
      state.combo = 0;
      state.comboTimer = 0;
      state.events.push({
        type: 'player_hurt',
        hp: player.hp,
        x: player.x + player.width / 2,
        y: player.y + player.height / 2,
      });
      if (player.hp <= 0) {
        state.status = 'gameover';
        state.events.push({
          type: 'game_over',
          score: state.score,
          distance: Math.floor(state.distance),
        });
      }
    }
  }
}
