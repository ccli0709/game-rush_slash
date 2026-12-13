import { Application, Container, Graphics, Sprite, Texture, TilingSprite } from 'pixi.js';
import type { SimulationState } from '../engine/index.ts';
import {
  getBgThemeMeta,
  getVolcanoPhase,
  getWeaponStats,
  TEXTURE_SLOTS,
  VOLCANO_ERUPT_HEIGHT,
  type BgThemeId,
  type TextureKey,
  type TextureMap,
} from '../core/index.ts';
import { createDefaultTextureCanvas } from './defaultTextures.ts';
import { ParticleFx } from './ParticleFx.ts';

function createHaloTexture(): Texture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.45)');
    grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  return Texture.from(canvas);
}

function parseHexColor(hex: string, fallback: number): number {
  const clean = hex.replace('#', '');
  const parsed = Number.parseInt(clean, 16);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function loadImageTexture(dataUrl: string): Promise<Texture | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const tex = Texture.from(img);
      tex.source.scaleMode = 'nearest';
      resolve(tex);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function resolveTextureMap(overrides?: TextureMap): Promise<Record<TextureKey, Texture>> {
  const entries = await Promise.all(
    TEXTURE_SLOTS.map(async (slot) => {
      const customUrl = overrides?.[slot.key];
      if (customUrl && customUrl.startsWith('data:image/')) {
        const customTex = await loadImageTexture(customUrl);
        if (customTex) {
          return [slot.key, customTex] as const;
        }
      }
      const canvas = createDefaultTextureCanvas(slot.key);
      const tex = Texture.from(canvas);
      tex.source.scaleMode = 'nearest';
      return [slot.key, tex] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<TextureKey, Texture>;
}

interface BgLayerGroup {
  container: Container;
  sky: TilingSprite;
  far: TilingSprite;
  mid: TilingSprite;
}

function createBgLayerGroup(
  textures: Record<TextureKey, Texture>,
  themeId: BgThemeId,
  width: number,
  height: number,
): BgLayerGroup {
  const meta = getBgThemeMeta(themeId);
  const container = new Container();
  const sky = new TilingSprite({ texture: textures[meta.skyKey], width, height });
  const far = new TilingSprite({ texture: textures[meta.farKey], width, height });
  const mid = new TilingSprite({ texture: textures[meta.midKey], width, height });
  container.addChild(sky, far, mid);
  return { container, sky, far, mid };
}

function applyBgLayerTextures(
  group: BgLayerGroup,
  textures: Record<TextureKey, Texture>,
  themeId: BgThemeId,
): void {
  const meta = getBgThemeMeta(themeId);
  group.sky.texture = textures[meta.skyKey];
  group.far.texture = textures[meta.farKey];
  group.mid.texture = textures[meta.midKey];
}

function updateBgLayerParallax(
  group: BgLayerGroup,
  cameraX: number,
  viewW: number,
  viewH: number,
): void {
  const sSky = viewH / group.sky.texture.height;
  group.sky.width = viewW;
  group.sky.height = viewH;
  group.sky.tileScale.set(sSky);
  group.sky.tilePosition.x = -cameraX * 0.06;

  const sFar = viewH / group.far.texture.height;
  group.far.width = viewW;
  group.far.height = viewH;
  group.far.tileScale.set(sFar);
  group.far.tilePosition.x = -cameraX * 0.2;

  const sMid = viewH / group.mid.texture.height;
  group.mid.width = viewW;
  group.mid.height = viewH;
  group.mid.tileScale.set(sMid);
  group.mid.tilePosition.x = -cameraX * 0.42;
}

/**
 * PixiJS v8 渲染器：SFC《影子傳說》風像素貼圖 + 多主題背景淡入淡出 + 刀光/粒子/閃白特效。
 */
export class PixiStage {
  private app: Application | null = null;
  private destroyed = false;
  private textures: Record<TextureKey, Texture> | null = null;

  private bgContainer = new Container();
  private bgPrevGroup: BgLayerGroup | null = null;
  private bgCurrentGroup: BgLayerGroup | null = null;
  private currentBgTheme: BgThemeId = 'night_bamboo';
  private bgFadeProgress = 1;

  private worldContainer = new Container();
  private terrainLayer = new Container();
  private terrainPool: TilingSprite[] = [];
  private hazardPool: TilingSprite[] = [];
  private terrainOverlay = new Graphics();

  private haloLayer = new Container();
  private haloTexture: Texture | null = null;
  private haloSpritePool: Sprite[] = [];
  private playerHaloSprite: Sprite | null = null;

  private spriteLayer = new Container();
  private entitySpritePool: Sprite[] = [];
  private playerSprite: Sprite | null = null;
  private entityOverlay = new Graphics();

  private fxGraphics = new Graphics();
  private flashGraphics = new Graphics();
  private particles = new ParticleFx();

  private shakeTimer = 0;
  private shakeIntensity = 0;
  private flashAlpha = 0;
  private flashColor = 0xffffff;
  private dashSliceTimer = 0;
  private bgColor = 0x090817;
  private trailPoints: Array<{ x: number; y: number }> = [];

  async mount(
    host: HTMLElement,
    theme?: { bgColor: string; accentColor: string; bgTheme?: BgThemeId },
    textureOverrides?: TextureMap,
    prevBgTheme?: BgThemeId,
  ): Promise<void> {
    if (theme) {
      this.bgColor = parseHexColor(theme.bgColor, 0x090817);
    }
    const targetBgTheme: BgThemeId = theme?.bgTheme ?? 'night_bamboo';
    this.currentBgTheme = targetBgTheme;

    const app = new Application();
    await app.init({
      resizeTo: host,
      backgroundColor: this.bgColor,
      antialias: false,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });

    if (this.destroyed) {
      app.destroy(true);
      return;
    }

    const textures = await resolveTextureMap(textureOverrides);
    if (this.destroyed) {
      app.destroy(true);
      return;
    }

    this.app = app;
    this.textures = textures;
    host.appendChild(app.canvas);

    // 雙組三層視差背景（支援主題切換淡入淡出 Crossfade）
    const shouldCrossfade = prevBgTheme !== undefined && prevBgTheme !== targetBgTheme;
    this.bgPrevGroup = createBgLayerGroup(
      textures,
      shouldCrossfade ? prevBgTheme : targetBgTheme,
      app.screen.width,
      app.screen.height,
    );
    this.bgCurrentGroup = createBgLayerGroup(
      textures,
      targetBgTheme,
      app.screen.width,
      app.screen.height,
    );

    if (shouldCrossfade) {
      this.bgFadeProgress = 0;
      this.bgPrevGroup.container.visible = true;
      this.bgPrevGroup.container.alpha = 1;
      this.bgCurrentGroup.container.alpha = 0;
    } else {
      this.bgFadeProgress = 1;
      this.bgPrevGroup.container.visible = false;
      this.bgPrevGroup.container.alpha = 0;
      this.bgCurrentGroup.container.alpha = 1;
    }

    this.bgContainer.addChild(this.bgPrevGroup.container, this.bgCurrentGroup.container);

    this.haloTexture = createHaloTexture();
    this.playerHaloSprite = new Sprite(this.haloTexture);
    this.playerHaloSprite.anchor.set(0.5, 0.5);
    this.playerHaloSprite.tint = 0xfacc15;

    this.playerSprite = new Sprite(textures.player);
    this.playerSprite.anchor.set(0.5, 0.5);

    this.worldContainer.addChild(
      this.terrainLayer,
      this.terrainOverlay,
      this.haloLayer,
      this.spriteLayer,
      this.playerHaloSprite,
      this.playerSprite,
      this.entityOverlay,
      this.fxGraphics,
    );
    app.stage.addChild(this.bgContainer, this.worldContainer, this.flashGraphics);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.haloTexture) {
      this.haloTexture.destroy(true);
      this.haloTexture = null;
    }
    this.haloSpritePool = [];
    this.playerHaloSprite = null;
    if (this.app) {
      this.app.destroy(true);
      this.app = null;
    }
    this.textures = null;
  }

  private getWorldScale(viewH: number): number {
    return Math.max(0.45, Math.min(1.4, viewH / 640));
  }

  getViewportSize(): { width: number; height: number } {
    if (!this.app) return { width: 1280, height: 720 };
    return {
      width: this.app.screen.width,
      height: this.app.screen.height,
    };
  }

  getWorldViewportSize(): { width: number; height: number } {
    if (!this.app) return { width: 1280, height: 640 };
    const scale = this.getWorldScale(this.app.screen.height);
    return {
      width: this.app.screen.width / scale,
      height: this.app.screen.height / scale,
    };
  }

  render(state: SimulationState, dt: number): void {
    if (!this.app || !this.textures || this.destroyed) return;

    const viewW = this.app.screen.width;
    const viewH = this.app.screen.height;
    const scale = this.getWorldScale(viewH);
    const worldViewW = viewW / scale;
    const worldViewH = viewH / scale;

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
        case 'boss_defeated':
          this.triggerShake(0.35, 12);
          this.flashColor = 0xfacc15;
          this.flashAlpha = 0.45;
          this.particles.spawnBurst(ev.x, ev.y, 0xc084fc, 32, 420);
          this.particles.spawnBurst(ev.x, ev.y, 0xfacc15, 24, 340);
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
            this.particles.spawnScreenSlices(state.cameraX, worldViewW, worldViewH);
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

    // 2. 更新三層視差背景貼圖與淡入淡出
    this.updateParallaxBg(state.cameraX, viewW, viewH, dt);

    // 3. 攝影機定位 + 震動偏移
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      shakeX = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * 2 * this.shakeIntensity;
    }

    this.worldContainer.scale.set(scale);
    this.worldContainer.position.set(-state.cameraX * scale + shakeX, shakeY);

    // 4. 繪製地形、尖刺與終點門
    this.drawTerrain(state, worldViewW);

    // 5. 繪製實體貼圖（寶物、怪物、主角）與光效
    this.drawEntities(state);

    // 6. 更新粒子（大招期間持續播放背景全畫面斬擊線特效）
    if (state.player.dashTimer > 0) {
      this.dashSliceTimer -= dt;
      if (this.dashSliceTimer <= 0) {
        this.dashSliceTimer = 0.18;
        this.particles.spawnScreenSlices(state.cameraX, worldViewW, worldViewH);
      }
    } else {
      this.dashSliceTimer = 0;
    }
    this.particles.updateAndDraw(this.fxGraphics, dt);

    // 7. 全螢幕閃白衰減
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

  /**
   * 動態切換背景主題並觸發淡入淡出（Crossfade）。
   */
  transitionToBgTheme(nextTheme: BgThemeId): void {
    if (!this.textures || !this.bgPrevGroup || !this.bgCurrentGroup) return;
    if (nextTheme === this.currentBgTheme) return;
    applyBgLayerTextures(this.bgPrevGroup, this.textures, this.currentBgTheme);
    applyBgLayerTextures(this.bgCurrentGroup, this.textures, nextTheme);
    this.currentBgTheme = nextTheme;
    this.bgFadeProgress = 0;
    this.bgPrevGroup.container.visible = true;
    this.bgPrevGroup.container.alpha = 1;
    this.bgCurrentGroup.container.alpha = 0;
  }

  private updateParallaxBg(cameraX: number, viewW: number, viewH: number, dt: number): void {
    if (!this.bgCurrentGroup || !this.bgPrevGroup) return;

    if (this.bgFadeProgress < 1) {
      this.bgFadeProgress = Math.min(1, this.bgFadeProgress + dt / 0.85);
      this.bgCurrentGroup.container.alpha = this.bgFadeProgress;
      this.bgPrevGroup.container.alpha = 1 - this.bgFadeProgress;
      if (this.bgFadeProgress >= 1) {
        this.bgPrevGroup.container.visible = false;
      } else {
        updateBgLayerParallax(this.bgPrevGroup, cameraX, viewW, viewH);
      }
    }

    updateBgLayerParallax(this.bgCurrentGroup, cameraX, viewW, viewH);
  }

  private getTerrainSprite(index: number, texture: Texture): TilingSprite {
    let sp = this.terrainPool[index];
    if (!sp) {
      sp = new TilingSprite({ texture, width: 32, height: 32 });
      this.terrainPool[index] = sp;
      this.terrainLayer.addChild(sp);
    } else if (sp.texture !== texture) {
      sp.texture = texture;
    }
    sp.visible = true;
    return sp;
  }

  private getHazardSprite(index: number, texture: Texture): TilingSprite {
    let sp = this.hazardPool[index];
    if (!sp) {
      sp = new TilingSprite({ texture, width: 16, height: 20 });
      this.hazardPool[index] = sp;
      this.terrainLayer.addChild(sp);
    } else if (sp.texture !== texture) {
      sp.texture = texture;
    }
    sp.visible = true;
    return sp;
  }

  private getEntitySprite(index: number, texture: Texture): Sprite {
    let sp = this.entitySpritePool[index];
    if (!sp) {
      sp = new Sprite(texture);
      this.entitySpritePool[index] = sp;
      this.spriteLayer.addChild(sp);
    } else if (sp.texture !== texture) {
      sp.texture = texture;
    }
    sp.visible = true;
    return sp;
  }

  private getHaloSprite(index: number): Sprite {
    let sp = this.haloSpritePool[index];
    if (!sp) {
      sp = new Sprite(this.haloTexture!);
      sp.anchor.set(0.5, 0.5);
      this.haloSpritePool[index] = sp;
      this.haloLayer.addChild(sp);
    }
    sp.visible = true;
    return sp;
  }

  private drawTerrain(state: SimulationState, worldViewW: number): void {
    const tex = this.textures!;
    const minX = state.cameraX - 200;
    const maxX = state.cameraX + worldViewW + 300;

    let pIdx = 0;
    for (const p of state.platforms) {
      if (p.x + p.width < minX || p.x > maxX) continue;
      const targetTex = p.type === 'oneway' ? tex.platform_oneway : tex.platform_solid;
      const sp = this.getTerrainSprite(pIdx++, targetTex);
      sp.position.set(p.x, p.y);
      sp.width = p.width;
      sp.height = p.height;
    }
    for (let i = pIdx; i < this.terrainPool.length; i++) {
      this.terrainPool[i].visible = false;
    }

    let hIdx = 0;
    const g = this.terrainOverlay;
    g.clear();
    for (const h of state.hazards) {
      if (h.x + h.width < minX || h.x > maxX) continue;
      if (h.kind === 'poison') {
        // 毒池：暗綠毒液池 + 亮綠波紋 + 冒泡動畫
        g.roundRect(h.x, h.y + 4, h.width, 20, 6).fill({ color: 0x15803d, alpha: 0.78 });
        g.roundRect(h.x + 2, h.y + 3, Math.max(8, h.width - 4), 7, 4).fill({
          color: 0x4ade80,
          alpha: 0.55 + Math.sin(state.timeSec * 5 + h.x) * 0.15,
        });
        g.rect(h.x, h.y + 20, h.width, 3).fill({ color: 0x22c55e, alpha: 0.4 });
        const bubbleCount = Math.max(2, Math.floor(h.width / 22));
        for (let i = 0; i < bubbleCount; i++) {
          const phase = (state.timeSec * 1.6 + i * 0.73 + h.x * 0.03) % 1;
          const bx = h.x + 10 + ((i + 0.5) / bubbleCount) * Math.max(8, h.width - 20);
          const by = h.y + 16 - phase * 22;
          const br = 2 + Math.sin(phase * Math.PI) * 3.5;
          g.circle(bx, by, br)
            .fill({ color: 0x86efac, alpha: (1 - phase) * 0.85 })
            .stroke({ width: 1, color: 0xdcfce7, alpha: (1 - phase) * 0.9 });
        }
        continue;
      }

      if (h.kind === 'volcano') {
        // 火山：岩石火山口 + 紅橙蓄力警告 + 間歇向上噴發岩漿柱
        const { phase, progress } = getVolcanoPhase(state.timeSec, h.x);
        const cx = h.x + h.width / 2;
        const rumble = phase === 'warning' ? Math.sin(state.timeSec * 48) * (1.5 + progress * 2) : 0;

        // 火山錐底座
        g.moveTo(h.x - 4 + rumble, h.y + 24)
          .lineTo(h.x + h.width * 0.22 + rumble, h.y)
          .lineTo(h.x + h.width * 0.78 + rumble, h.y)
          .lineTo(h.x + h.width + 4 + rumble, h.y + 24)
          .closePath()
          .fill({ color: 0x292524 })
          .stroke({ width: 2, color: phase === 'idle' ? 0x57534e : 0xef4444 });

        // 火山口岩漿輝光
        g.roundRect(h.x + h.width * 0.2, h.y - 2, h.width * 0.6, 8, 4).fill({
          color: phase === 'erupting' ? 0xfef08a : phase === 'warning' ? 0xf97316 : 0xb91c1c,
          alpha: phase === 'idle' ? 0.65 : 0.95,
        });

        if (phase === 'warning') {
          // 噴發前向上冒出的紅橙警示火花與微弱光柱
          g.rect(h.x + 8, h.y - 28 * progress - 8, Math.max(8, h.width - 16), 28 * progress + 8).fill({
            color: 0xf97316,
            alpha: 0.18 + progress * 0.22,
          });
          for (let i = 0; i < 3; i++) {
            const sp = (state.timeSec * 3.5 + i * 0.4 + h.x) % 1;
            g.circle(cx + (i - 1) * 10, h.y - 4 - sp * 42, 3 * (1 - sp * 0.5)).fill({
              color: 0xfacc15,
              alpha: (1 - sp) * 0.9,
            });
          }
        } else if (phase === 'erupting') {
          // 噴發中：高壓向上岩漿柱
          const colH =
            VOLCANO_ERUPT_HEIGHT *
            (progress < 0.12 ? progress / 0.12 : progress > 0.85 ? (1 - progress) / 0.15 : 1);
          const colW = Math.max(16, h.width - 8);
          const colX = cx - colW / 2;
          const colY = h.y - colH;
          const wobble = Math.sin(state.timeSec * 36 + h.x) * 3;

          // 外層紅暈
          g.roundRect(colX - 5 + wobble * 0.4, colY - 6, colW + 10, colH + 10, 10).fill({
            color: 0xef4444,
            alpha: 0.42,
          });
          // 中層橘紅岩漿
          g.roundRect(colX + wobble * 0.6, colY, colW, colH + 4, 8).fill({
            color: 0xf97316,
            alpha: 0.88,
          });
          // 內層黃白核心
          g.roundRect(cx - colW * 0.24 + wobble, colY + 6, colW * 0.48, Math.max(8, colH - 4), 6).fill({
            color: 0xfef08a,
            alpha: 0.92,
          });
          // 頂端飛濺火球
          for (let i = 0; i < 4; i++) {
            const pT = (state.timeSec * 4.5 + i * 0.28 + h.x) % 1;
            const spread = (i - 1.5) * 14 * pT;
            g.circle(cx + spread, colY - 4 - Math.sin(pT * Math.PI) * 26, 3.5 * (1 - pT * 0.5)).fill({
              color: i % 2 === 0 ? 0xfacc15 : 0xef4444,
              alpha: 1 - pT * 0.8,
            });
          }
        }
        continue;
      }

      const sp = this.getHazardSprite(hIdx++, tex.hazard_spike);
      sp.position.set(h.x, h.y);
      sp.width = h.width;
      sp.height = 20;
      // 尖刺底部低透明度紅橙警示線，強化暗色場景辨識度
      g.rect(h.x, h.y + 15, h.width, 5).fill({ color: 0xef4444, alpha: 0.2 });
      g.rect(h.x, h.y + 18, h.width, 2).fill({ color: 0xf97316, alpha: 0.5 });
    }
    for (let i = hIdx; i < this.hazardPool.length; i++) {
      this.hazardPool[i].visible = false;
    }

    if (state.mode === 'stage' && state.goalX !== undefined) {
      const gx = state.goalX;
      // 終點朱紅鳥居光柱
      g.rect(gx - 8, 80, 16, 520).fill({ color: 0xef4444, alpha: 0.28 });
      g.rect(gx - 3, 80, 6, 520).fill({ color: 0xfacc15, alpha: 0.9 });
      g.circle(gx, 140, 20).stroke({ width: 3, color: 0xfef08a });
    }
  }

  private drawCrescentBlade(
    g: Graphics,
    originX: number,
    centerY: number,
    reachWidth: number,
    reachHeight: number,
    color: number,
    alpha: number,
    flipY: boolean,
  ): void {
    const halfH = reachHeight / 2;
    const tipX = originX + reachWidth * 0.22;
    const outerMidX = originX + reachWidth;
    const innerMidX = originX + reachWidth * 0.52;
    const sign = flipY ? -1 : 1;

    const topY = centerY - halfH * sign;
    const botY = centerY + halfH * sign;

    // 外層半月能量體
    g.moveTo(tipX, topY)
      .quadraticCurveTo(outerMidX + 12, centerY, tipX, botY)
      .quadraticCurveTo(innerMidX, centerY, tipX, topY)
      .fill({ color, alpha: alpha * 0.85 });

    // 內層純白銳利刃鋒
    const bladeInnerX = originX + reachWidth * 0.78;
    g.moveTo(tipX + 6, topY + 6 * sign)
      .quadraticCurveTo(outerMidX + 10, centerY, tipX + 6, botY - 6 * sign)
      .quadraticCurveTo(bladeInnerX, centerY, tipX + 6, topY + 6 * sign)
      .fill({ color: 0xffffff, alpha: alpha * 0.92 });
  }

  private drawEntities(state: SimulationState): void {
    const tex = this.textures!;
    const g = this.entityOverlay;
    g.clear();

    let sIdx = 0;
    let hIdx = 0;
    const pulse = Math.sin(state.timeSec * 6) * 3;

    // 1. 寶物貼圖（浮動 + 微幅脈動縮放 + 能力道具綠色微光暈）
    for (const t of state.treasures) {
      if (t.collected) continue;
      const key: TextureKey =
        t.kind === 'weapon_core'
          ? 'treasure_weapon_core'
          : t.kind === 'ultimate_core'
            ? 'treasure_ultimate_core'
            : t.kind === 'heal'
              ? 'treasure_heal'
              : 'treasure_gem';
      const sp = this.getEntitySprite(sIdx++, tex[key]);
      sp.anchor.set(0.5, 0.5);
      const bobScale = 1 + Math.sin(state.timeSec * 7 + t.x * 0.05) * 0.08;
      const cx = t.x + t.width / 2;
      const cy = t.y + t.height / 2 + pulse;
      sp.position.set(cx, cy);
      sp.width = t.width * bobScale;
      sp.height = t.height * bobScale;
      sp.rotation = Math.sin(state.timeSec * 4 + t.x) * 0.1;
      sp.alpha = 1;

      if (this.haloTexture) {
        const halo = this.getHaloSprite(hIdx++);
        if (t.kind === 'gem') {
          const haloSize = Math.max(t.width, t.height) * 2.4 * bobScale;
          halo.position.set(cx, cy);
          halo.width = haloSize;
          halo.height = haloSize;
          halo.tint = 0xfef08a;
          halo.alpha = 0.25;
        } else {
          const haloSize = Math.max(t.width, t.height) * 2.9 * bobScale;
          halo.position.set(cx, cy);
          halo.width = haloSize;
          halo.height = haloSize;
          halo.tint = 0x22c55e;
          halo.alpha = 0.5 + Math.sin(state.timeSec * 6 + t.x * 0.05) * 0.1;
        }
      }
    }

    // 2. 敵人貼圖 + 移動與攻擊動態動畫 + 血條
    for (const e of state.enemies) {
      if (!e.alive) continue;
      const key: TextureKey =
        e.kind === 'walker'
          ? 'enemy_walker'
          : e.kind === 'flyer'
            ? 'enemy_flyer'
            : e.kind === 'charger'
              ? 'enemy_charger'
              : e.kind === 'boss_shogun'
                ? 'boss_shogun'
                : e.kind === 'boss_oni'
                  ? 'boss_oni'
                  : 'enemy_turret';
      const sp = this.getEntitySprite(sIdx++, tex[key]);
      sp.anchor.set(0.5, 0.5);

      let drawX = e.x + e.width / 2;
      let drawY = e.y + e.height / 2;
      let scaleX = 1;
      let scaleY = 1;
      let rot = 0;

      if (e.kind === 'walker') {
        const step = state.timeSec * 12 + e.spawnX * 0.03;
        drawY -= Math.abs(Math.sin(step)) * 4;
        rot = Math.sin(step) * 0.09;
        scaleX = e.facing < 0 ? 1 : -1;
        scaleY = 1 + Math.sin(step * 2) * 0.05;
      } else if (e.kind === 'flyer') {
        const flap = state.timeSec * 16 + e.spawnX * 0.02;
        scaleX = 1 + Math.sin(flap) * 0.14;
        scaleY = 1 - Math.sin(flap) * 0.12;
        rot = Math.cos(flap * 0.5) * 0.1;
      } else if (e.kind === 'charger') {
        if (e.triggered) {
          // 衝鋒攻擊態：壓低前傾拉長 + 高速震動
          drawY += 3 + Math.sin(state.timeSec * 40) * 1.5;
          scaleX = 1.18;
          scaleY = 0.88;
          rot = -0.14;
          // 橘紅衝鋒殘影線
          g.moveTo(e.x + e.width, e.y + e.height * 0.35)
            .lineTo(e.x + e.width + 26, e.y + e.height * 0.35)
            .stroke({ width: 3, color: 0xf97316, alpha: 0.7 });
          g.moveTo(e.x + e.width, e.y + e.height * 0.68)
            .lineTo(e.x + e.width + 18, e.y + e.height * 0.68)
            .stroke({ width: 2, color: 0xfacc15, alpha: 0.6 });
        } else {
          // 待機微蓄力
          const breath = Math.sin(state.timeSec * 6 + e.spawnX);
          scaleX = 1 + breath * 0.04;
          scaleY = 1 - breath * 0.04;
        }
      } else if (e.kind === 'boss_shogun' || e.kind === 'boss_oni') {
        const isShogun = e.kind === 'boss_shogun';
        const breath = Math.sin(state.timeSec * 5 + e.spawnX * 0.01);
        drawY += breath * 4;
        scaleX = 1 + breath * 0.04;
        scaleY = 1 - breath * 0.04;
        const interval = isShogun ? 1.7 : 1.4;
        if (e.triggered && e.aiTimer > interval - 0.35) {
          // 攻擊前蓄力微震與前傾
          drawX += Math.sin(state.timeSec * 50) * 2.5;
          rot = -0.08;
        }
      } else {
        // turret：攻擊蓄力脈動 + 發射後座力
        if (e.aiTimer > 1.55) {
          const chargeRatio = Math.min(1, (e.aiTimer - 1.55) / 0.55);
          const pulseCharge = 1 + Math.sin(state.timeSec * 30) * 0.06 * chargeRatio;
          scaleX = pulseCharge;
          scaleY = pulseCharge;
          // 砲口蓄力發光球
          g.circle(e.x - 4, e.y + e.height * 0.38, 4 + chargeRatio * 7).fill({
            color: 0xfacc15,
            alpha: 0.35 + chargeRatio * 0.55,
          });
        } else if (e.aiTimer < 0.22) {
          const recoil = (0.22 - e.aiTimer) / 0.22;
          drawX += recoil * 6;
          scaleX = 1 - recoil * 0.14;
          scaleY = 1 + recoil * 0.14;
        }
      }

      sp.position.set(drawX, drawY);
      sp.width = e.width * Math.abs(scaleX);
      sp.height = e.height * scaleY;
      if (scaleX < 0) {
        sp.scale.x = -Math.abs(sp.scale.x);
      }
      sp.rotation = rot;
      sp.alpha = 1;

      if (this.haloTexture) {
        const halo = this.getHaloSprite(hIdx++);
        const isBoss = e.kind === 'boss_shogun' || e.kind === 'boss_oni';
        const isThreat =
          isBoss ||
          (e.kind === 'charger' && e.triggered) ||
          (e.kind === 'turret' && e.aiTimer > 1.55);
        const haloSize = Math.max(e.width, e.height) * (isBoss ? 2.4 : isThreat ? 2.65 : 2.35);
        halo.position.set(drawX, drawY);
        halo.width = haloSize;
        halo.height = haloSize;
        halo.tint = isBoss ? 0xdc2626 : 0xef4444;
        halo.alpha = isBoss ? 0.56 : isThreat ? 0.55 : 0.38;
      }

      if (e.hp < e.maxHp || e.kind === 'boss_shogun' || e.kind === 'boss_oni') {
        const isBoss = e.kind === 'boss_shogun' || e.kind === 'boss_oni';
        const ratio = Math.max(0, e.hp / e.maxHp);
        const barH = isBoss ? 6 : 4;
        const barY = isBoss ? e.y - 12 : e.y - 8;
        g.rect(e.x, barY, e.width, barH).fill({ color: 0x1e293b });
        g.rect(e.x, barY, e.width * ratio, barH).fill({ color: isBoss ? 0xc084fc : 0xf43f5e });
      }
    }

    for (let i = sIdx; i < this.entitySpritePool.length; i++) {
      this.entitySpritePool[i].visible = false;
    }
    for (let i = hIdx; i < this.haloSpritePool.length; i++) {
      this.haloSpritePool[i].visible = false;
    }

    // 3. 敵方彈幕（手里劍光彈）
    for (const proj of state.projectiles) {
      g.circle(proj.x, proj.y, proj.radius)
        .fill({ color: 0xf43f5e })
        .stroke({ width: 2, color: 0xfef08a });
    }

    // 4. 飛翔半月劍氣波
    for (const wave of state.slashWaves) {
      this.drawCrescentBlade(
        g,
        wave.x - wave.width * 0.2,
        wave.y + wave.height / 2,
        wave.width * 1.15,
        wave.height,
        wave.canDestroyProjectiles ? 0xfacc15 : 0x22d3ee,
        0.95,
        false,
      );
    }

    // 5. 主角殘影與移動/跳躍/攻擊動畫
    const p = state.player;
    this.trailPoints.push({ x: p.x + p.width / 2, y: p.y + p.height / 2 });
    if (this.trailPoints.length > 9) {
      this.trailPoints.shift();
    }

    const isOverdrive = p.overdriveTimer > 0;
    const isDashing = p.dashTimer > 0;
    const trailColor = isDashing ? 0xfacc15 : isOverdrive ? 0xc084fc : 0xef4444;

    for (let i = 0; i < this.trailPoints.length - 1; i++) {
      const pt = this.trailPoints[i];
      const alpha = ((i + 1) / this.trailPoints.length) * (isDashing ? 0.55 : 0.25);
      g.rect(pt.x - p.width * 0.35, pt.y - p.height * 0.35, p.width * 0.7, p.height * 0.7).fill({
        color: trailColor,
        alpha,
      });
    }

    if (isOverdrive) {
      const auraR = 30 + Math.sin(state.timeSec * 14) * 5;
      g.circle(p.x + p.width / 2, p.y + p.height / 2, auraR).stroke({
        width: 2.5,
        color: 0xfacc15,
        alpha: 0.7,
      });
    }

    if (p.poisonTimer > 0) {
      const pcx = p.x + p.width / 2;
      const pcy = p.y + p.height / 2;
      g.circle(pcx, pcy, 24 + Math.sin(state.timeSec * 10) * 3).stroke({
        width: 2,
        color: 0x4ade80,
        alpha: 0.65,
      });
      for (let i = 0; i < 2; i++) {
        const bt = (state.timeSec * 2 + i * 0.5) % 1;
        g.circle(pcx + (i === 0 ? -12 : 12), pcy + 12 - bt * 28, 3 * (1 - bt * 0.4)).fill({
          color: 0x86efac,
          alpha: (1 - bt) * 0.85,
        });
      }
    }

    const blinkHide = p.invincibleTimer > 0 && !isDashing && Math.floor(state.timeSec * 24) % 2 === 0;
    if (this.playerSprite) {
      let drawX = p.x + p.width / 2;
      let drawY = p.y + p.height / 2;
      let scaleX = 1;
      let scaleY = 1;
      let rot = 0.08;

      if (isDashing) {
        // 大招旋轉隨機衝撞：高速自轉 + 微放大衝擊感
        scaleX = 1.18;
        scaleY = 1.05;
        rot = state.timeSec * 28;
      } else if (p.attackAnimTimer > 0) {
        const swingRatio = 1 - p.attackAnimTimer / 0.16;
        drawX += Math.sin(swingRatio * Math.PI) * 6;
        scaleX = 1.16;
        scaleY = 0.92;
        rot = p.comboStep === 1 ? -0.1 + swingRatio * 0.34 : 0.32 - swingRatio * 0.24;
      } else if (p.grounded) {
        const runCycle = state.timeSec * 18;
        drawY -= Math.abs(Math.sin(runCycle)) * 5;
        scaleX = 1 + Math.sin(runCycle * 2) * 0.06;
        scaleY = 1 - Math.sin(runCycle * 2) * 0.06;
        rot = 0.12 + Math.sin(runCycle) * 0.07;
      } else if (!p.doubleJumpAvailable && p.vy < 180) {
        // 二段跳空中快速前滾翻
        rot = state.timeSec * 18;
        scaleX = 0.94;
        scaleY = 1.06;
      } else if (p.vy < 0) {
        // 上升拉伸
        scaleX = 0.88;
        scaleY = 1.14;
        rot = -0.08;
      } else {
        // 下落準備落地
        scaleX = 1.08;
        scaleY = 0.92;
        rot = 0.14;
      }

      this.playerSprite.visible = !blinkHide;
      this.playerSprite.position.set(drawX, drawY);
      this.playerSprite.width = (p.width + 8) * scaleX;
      this.playerSprite.height = p.height * scaleY;
      this.playerSprite.rotation = rot;

      if (this.playerHaloSprite) {
        const haloPulse = 1 + Math.sin(state.timeSec * 5) * 0.06;
        const haloSize =
          Math.max(p.width + 8, p.height) * (isOverdrive || isDashing ? 2.85 : 2.55) * haloPulse;
        this.playerHaloSprite.visible = true;
        this.playerHaloSprite.position.set(drawX, drawY);
        this.playerHaloSprite.width = haloSize;
        this.playerHaloSprite.height = haloSize;
        this.playerHaloSprite.alpha = blinkHide ? 0.24 : isOverdrive || isDashing ? 0.62 : 0.44;
      }
    }

    // 6. 半月斬擊（基準 1.5 倍主角高度，隨武器等級放大與拉遠）
    if (p.attackAnimTimer > 0) {
      const wStats = getWeaponStats(p.weaponLevel);
      const progress = 1 - p.attackAnimTimer / 0.16;
      const slashAlpha = Math.max(0, 1 - progress * 0.82);
      const flip = p.comboStep === 1;
      // 斬擊隨進度向前推遠一點，強化速度與射程感
      const forwardPush = progress * (10 + p.weaponLevel * 3);
      const slashColor = isOverdrive
        ? 0xfacc15
        : p.weaponLevel >= 4
          ? 0xc084fc
          : p.weaponLevel >= 3
            ? 0x22d3ee
            : 0x38bdf8;

      // 主半月斬
      this.drawCrescentBlade(
        g,
        p.x + p.width * 0.45 + forwardPush,
        p.y + p.height / 2,
        wStats.reachWidth,
        wStats.reachHeight,
        slashColor,
        slashAlpha,
        flip,
      );

      // 殘影副半月（Lv.2+ 更具氣勢）
      if (p.weaponLevel >= 2 && progress > 0.15) {
        this.drawCrescentBlade(
          g,
          p.x + p.width * 0.35 + forwardPush * 0.6,
          p.y + p.height / 2,
          wStats.reachWidth * 0.92,
          wStats.reachHeight * 0.92,
          0x7dd3fc,
          slashAlpha * 0.45,
          flip,
        );
      }
    }
  }
}
