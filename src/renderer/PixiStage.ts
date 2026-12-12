import { Application, Container, Graphics } from 'pixi.js';
import type { SimulationState } from '../engine/index.ts';
import { getWeaponStats } from '../core/index.ts';
import { ParticleFx } from './ParticleFx.ts';

function parseHexColor(hex: string, fallback: number): number {
  const clean = hex.replace('#', '');
  const parsed = Number.parseInt(clean, 16);
  return Number.isNaN(parsed) ? fallback : parsed;
}

/**
 * PixiJS v8 2D 幾何向量渲染器：負責繪製視差背景、地形、角色刀光、怪物、寶物與粒子。
 */
export class PixiStage {
  private app: Application | null = null;
  private destroyed = false;
  private bgGraphics = new Graphics();
  private worldContainer = new Container();
  private terrainGraphics = new Graphics();
  private entityGraphics = new Graphics();
  private fxGraphics = new Graphics();
  private flashGraphics = new Graphics();
  private particles = new ParticleFx();
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private flashAlpha = 0;
  private flashColor = 0xffffff;
  private accentColor = 0x00f0ff;
  private bgColor = 0x090d16;
  private trailPoints: Array<{ x: number; y: number }> = [];

  async mount(
    host: HTMLElement,
    theme?: { bgColor: string; accentColor: string },
  ): Promise<void> {
    if (theme) {
      this.bgColor = parseHexColor(theme.bgColor, 0x090d16);
      this.accentColor = parseHexColor(theme.accentColor, 0x00f0ff);
    }

    const app = new Application();
    await app.init({
      resizeTo: host,
      backgroundColor: this.bgColor,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });

    if (this.destroyed) {
      app.destroy(true);
      return;
    }

    this.app = app;
    host.appendChild(app.canvas);

    this.worldContainer.addChild(this.terrainGraphics, this.entityGraphics, this.fxGraphics);
    app.stage.addChild(this.bgGraphics, this.worldContainer, this.flashGraphics);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.app) {
      this.app.destroy(true);
      this.app = null;
    }
  }

  getViewportSize(): { width: number; height: number } {
    if (!this.app) return { width: 1280, height: 720 };
    return {
      width: this.app.screen.width,
      height: this.app.screen.height,
    };
  }

  render(state: SimulationState, dt: number): void {
    if (!this.app || this.destroyed) return;

    const viewW = this.app.screen.width;
    const viewH = this.app.screen.height;

    // 1. 處理事件粒子與螢幕震動
    for (const ev of state.events) {
      switch (ev.type) {
        case 'hit_enemy':
          this.particles.spawnBurst(
            ev.x,
            ev.y,
            ev.killed ? 0xf43f5e : 0x38bdf8,
            ev.killed ? 16 : 8,
            ev.killed ? 320 : 200,
          );
          if (ev.killed) {
            this.triggerShake(0.1, 4);
          }
          break;
        case 'collect_treasure':
          this.particles.spawnBurst(
            ev.x,
            ev.y,
            ev.kind === 'ultimate_core' ? 0xfacc15 : 0x22d3ee,
            14,
            240,
          );
          break;
        case 'ultimate':
          this.triggerShake(0.28, 11);
          this.flashColor = ev.kind === 'overdrive' ? 0xfacc15 : 0xe9d5ff;
          this.flashAlpha = 0.55;
          this.particles.spawnBurst(ev.x, ev.y, 0xc084fc, 28, 420);
          if (ev.kind === 'shockwave_nova' || ev.kind === 'overdrive') {
            this.particles.spawnScreenSlices(state.cameraX, viewW, viewH);
          }
          break;
        case 'player_hurt':
          this.triggerShake(0.22, 9);
          this.flashColor = 0xef4444;
          this.flashAlpha = 0.3;
          this.particles.spawnBurst(ev.x, ev.y, 0xef4444, 18, 280);
          break;
      }
    }

    // 2. 攝影機定位 + 震動偏移
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      shakeX = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * 2 * this.shakeIntensity;
    }

    // 垂直適配：基準世界高度 640px，依瀏覽器可視高度滿版縮放（相容手機橫向矮螢幕）
    const scale = Math.max(0.45, Math.min(1.4, viewH / 640));
    this.worldContainer.scale.set(scale);
    this.worldContainer.position.set(-state.cameraX * scale + shakeX, shakeY);

    // 3. 繪製視差幾何背景
    this.drawParallaxBg(state.cameraX, viewW, viewH);

    // 4. 繪製地形與終點
    this.drawTerrain(state);

    // 5. 繪製實體（主角、刀光、怪物、寶物、劍氣、彈幕）
    this.drawEntities(state);

    // 6. 更新並繪製粒子
    this.particles.updateAndDraw(this.fxGraphics, dt);

    // 7. 全螢幕閃白衰減（大招爆發 / 受傷回饋）
    this.flashGraphics.clear();
    if (this.flashAlpha > 0.01) {
      this.flashGraphics
        .rect(0, 0, viewW, viewH)
        .fill({ color: this.flashColor, alpha: this.flashAlpha });
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.2);
    }
  }

  private triggerShake(duration: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private drawParallaxBg(cameraX: number, viewW: number, viewH: number): void {
    const g = this.bgGraphics;
    g.clear();

    // 遠景垂直網格線（視差 0.25）
    const gridSpacing = 80;
    const offsetX = -((cameraX * 0.25) % gridSpacing);
    for (let x = offsetX; x < viewW; x += gridSpacing) {
      g.moveTo(x, 0).lineTo(x, viewH).stroke({ width: 1, color: 0x1e293b, alpha: 0.45 });
    }
    for (let y = 0; y < viewH; y += gridSpacing) {
      g.moveTo(0, y).lineTo(viewW, y).stroke({ width: 1, color: 0x1e293b, alpha: 0.35 });
    }

    // 遠景剪影塔樓（視差 0.4）
    const pillarStep = 260;
    const startIdx = Math.floor((cameraX * 0.4) / pillarStep);
    for (let i = startIdx - 1; i < startIdx + Math.ceil(viewW / pillarStep) + 2; i++) {
      const px = i * pillarStep - cameraX * 0.4;
      const h = 140 + ((Math.abs(i * 73) % 5) * 45);
      g.rect(px, viewH - h, 72, h).fill({ color: 0x0f172a, alpha: 0.65 });
      g.rect(px + 12, viewH - h + 16, 48, 4).fill({ color: this.accentColor, alpha: 0.25 });
    }
  }

  private drawTerrain(state: SimulationState): void {
    const g = this.terrainGraphics;
    g.clear();
    const minX = state.cameraX - 200;
    const maxX = state.cameraX + state.viewportWidth + 300;

    for (const p of state.platforms) {
      if (p.x + p.width < minX || p.x > maxX) continue;
      if (p.type === 'oneway') {
        g.rect(p.x, p.y, p.width, p.height)
          .fill({ color: 0x1e293b, alpha: 0.7 })
          .stroke({ width: 2, color: 0x38bdf8, alpha: 0.9 });
        // 虛線感裝飾條
        g.rect(p.x + 6, p.y + 4, Math.max(4, p.width - 12), 3).fill({
          color: 0x7dd3fc,
          alpha: 0.75,
        });
      } else {
        g.rect(p.x, p.y, p.width, p.height)
          .fill({ color: 0x111827 })
          .stroke({ width: 2, color: this.accentColor, alpha: 0.85 });
        g.rect(p.x, p.y, p.width, 4).fill({ color: this.accentColor, alpha: 0.95 });
      }
    }

    // 尖刺
    for (const h of state.hazards) {
      if (h.x + h.width < minX || h.x > maxX) continue;
      const spikeW = 16;
      const count = Math.max(1, Math.floor(h.width / spikeW));
      for (let i = 0; i < count; i++) {
        const sx = h.x + i * spikeW;
        g.poly([sx, h.y + 20, sx + spikeW / 2, h.y, sx + spikeW, h.y + 20]).fill({
          color: 0xf43f5e,
        });
      }
    }

    // 關卡終點門
    if (state.mode === 'stage' && state.goalX !== undefined) {
      const gx = state.goalX;
      g.rect(gx - 6, 80, 12, 520).fill({ color: 0x10b981, alpha: 0.35 });
      g.rect(gx - 2, 80, 4, 520).fill({ color: 0x34d399, alpha: 0.95 });
      g.circle(gx, 140, 18).stroke({ width: 3, color: 0x6ee7b7 });
    }
  }

  private drawEntities(state: SimulationState): void {
    const g = this.entityGraphics;
    g.clear();

    // 1. 寶物
    const pulse = Math.sin(state.timeSec * 6) * 3;
    for (const t of state.treasures) {
      if (t.collected) continue;
      const cx = t.x + t.width / 2;
      const cy = t.y + t.height / 2 + pulse;
      if (t.kind === 'weapon_core') {
        g.poly([cx, cy - 13, cx + 13, cy, cx, cy + 13, cx - 13, cy])
          .fill({ color: 0x06b6d4 })
          .stroke({ width: 2, color: 0xe0f2fe });
      } else if (t.kind === 'ultimate_core') {
        g.poly([
          cx - 7, cy - 12,
          cx + 7, cy - 12,
          cx + 14, cy,
          cx + 7, cy + 12,
          cx - 7, cy + 12,
          cx - 14, cy,
        ])
          .fill({ color: 0xa855f7 })
          .stroke({ width: 2, color: 0xfacc15 });
      } else if (t.kind === 'heal') {
        g.rect(cx - 10, cy - 10, 20, 20).fill({ color: 0x10b981 });
        g.rect(cx - 3, cy - 7, 6, 14).fill({ color: 0xffffff });
        g.rect(cx - 7, cy - 3, 14, 6).fill({ color: 0xffffff });
      } else {
        g.poly([cx, cy - 9, cx + 8, cy, cx, cy + 9, cx - 8, cy]).fill({ color: 0xfacc15 });
      }
    }

    // 2. 敵人
    for (const e of state.enemies) {
      if (!e.alive) continue;
      const cx = e.x + e.width / 2;
      const cy = e.y + e.height / 2;

      if (e.kind === 'walker') {
        g.rect(e.x, e.y, e.width, e.height)
          .fill({ color: 0x991b1b })
          .stroke({ width: 2, color: 0xf87171 });
        g.rect(e.x + 5, e.y + 8, e.width - 10, 6).fill({ color: 0xfef08a });
      } else if (e.kind === 'flyer') {
        g.poly([cx, e.y, e.x + e.width, cy, cx, e.y + e.height, e.x, cy])
          .fill({ color: 0xbe185d })
          .stroke({ width: 2, color: 0xf472b6 });
      } else if (e.kind === 'charger') {
        g.poly([e.x, cy, e.x + e.width, e.y, e.x + e.width, e.y + e.height])
          .fill({ color: e.triggered ? 0xf97316 : 0xc2410c })
          .stroke({ width: 2, color: 0xfdba74 });
      } else {
        // turret
        g.rect(e.x, e.y + 8, e.width, e.height - 8)
          .fill({ color: 0x581c87 })
          .stroke({ width: 2, color: 0xc084fc });
        g.rect(e.x - 10, e.y + 12, 14, 8).fill({ color: 0xe879f9 });
      }

      // 血條（若已扣血）
      if (e.hp < e.maxHp) {
        const ratio = Math.max(0, e.hp / e.maxHp);
        g.rect(e.x, e.y - 8, e.width, 4).fill({ color: 0x1e293b });
        g.rect(e.x, e.y - 8, e.width * ratio, 4).fill({ color: 0xf43f5e });
      }
    }

    // 3. 敵方彈幕
    for (const proj of state.projectiles) {
      g.circle(proj.x, proj.y, proj.radius)
        .fill({ color: 0xf43f5e })
        .stroke({ width: 2, color: 0xfef08a });
    }

    // 4. 劍氣波
    for (const wave of state.slashWaves) {
      g.poly([
        wave.x,
        wave.y,
        wave.x + wave.width,
        wave.y + wave.height / 2,
        wave.x,
        wave.y + wave.height,
        wave.x + 8,
        wave.y + wave.height / 2,
      ])
        .fill({ color: 0x22d3ee, alpha: 0.9 })
        .stroke({ width: 2, color: 0xffffff });
    }

    // 5. 主角與拖尾
    const p = state.player;
    this.trailPoints.push({ x: p.x + p.width / 2, y: p.y + p.height / 2 });
    if (this.trailPoints.length > 10) {
      this.trailPoints.shift();
    }

    const isOverdrive = p.overdriveTimer > 0;
    const isDashing = p.dashTimer > 0;
    const bodyColor = isDashing ? 0xfacc15 : isOverdrive ? 0xc084fc : 0x00f0ff;

    for (let i = 0; i < this.trailPoints.length - 1; i++) {
      const pt = this.trailPoints[i];
      const alpha = ((i + 1) / this.trailPoints.length) * (isDashing ? 0.65 : 0.32);
      g.rect(pt.x - p.width * 0.35, pt.y - p.height * 0.35, p.width * 0.7, p.height * 0.7).fill({
        color: bodyColor,
        alpha,
      });
    }

    // 超載狀態脈動光環
    if (isOverdrive) {
      const auraR = 30 + Math.sin(state.timeSec * 14) * 5;
      g.circle(p.x + p.width / 2, p.y + p.height / 2, auraR).stroke({
        width: 2.5,
        color: 0xfacc15,
        alpha: 0.65,
      });
    }

    // 無敵閃爍
    const blinkHide = p.invincibleTimer > 0 && !isDashing && Math.floor(state.timeSec * 24) % 2 === 0;
    if (!blinkHide) {
      g.rect(p.x, p.y, p.width, p.height)
        .fill({ color: 0x0f172a })
        .stroke({ width: 2.5, color: bodyColor });
      // 護目鏡光條
      g.rect(p.x + p.width - 12, p.y + 8, 10, 5).fill({ color: 0xffffff });
    }

    // 6. 揮砍刀光弧線
    if (p.attackAnimTimer > 0) {
      const wStats = getWeaponStats(p.weaponLevel);
      const slashAlpha = p.attackAnimTimer / 0.16;
      const sx = p.x + p.width * 0.6;
      const sy = p.y + p.height / 2;
      g.arc(sx, sy, wStats.reachWidth * 0.78, -Math.PI * 0.42, Math.PI * 0.42).stroke({
        width: 6 + p.weaponLevel * 1.5,
        color: isOverdrive ? 0xfacc15 : 0x38bdf8,
        alpha: slashAlpha,
      });
    }
  }
}
