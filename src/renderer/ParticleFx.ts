import type { Graphics } from 'pixi.js';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: number;
  life: number;
  maxLife: number;
}

interface SlashLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: number;
  width: number;
  life: number;
  maxLife: number;
}

/**
 * 輕量幾何粒子與全屏切片特效系統。
 */
export class ParticleFx {
  private particles: Particle[] = [];
  private slashLines: SlashLine[] = [];

  spawnBurst(x: number, y: number, color: number, count = 12, speed = 260): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.4 + Math.random() * 0.8);
      const maxLife = 0.24 + Math.random() * 0.22;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 3 + Math.random() * 4,
        color,
        life: maxLife,
        maxLife,
      });
    }
  }

  spawnScreenSlices(cameraX: number, viewWidth: number, viewHeight: number): void {
    for (let i = 0; i < 9; i++) {
      const y1 = Math.random() * viewHeight;
      const y2 = y1 + (Math.random() - 0.5) * 240;
      const maxLife = 0.28 + Math.random() * 0.14;
      this.slashLines.push({
        x1: cameraX - 40,
        y1,
        x2: cameraX + viewWidth + 40,
        y2,
        color: i % 2 === 0 ? 0xfacc15 : 0xc084fc,
        width: 3 + Math.random() * 4,
        life: maxLife,
        maxLife,
      });
    }
  }

  updateAndDraw(g: Graphics, dt: number): void {
    g.clear();

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const alpha = Math.max(0, p.life / p.maxLife);
      g.rect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size).fill({
        color: p.color,
        alpha,
      });
    }

    for (let i = this.slashLines.length - 1; i >= 0; i--) {
      const line = this.slashLines[i];
      line.life -= dt;
      if (line.life <= 0) {
        this.slashLines.splice(i, 1);
        continue;
      }
      const alpha = Math.max(0, line.life / line.maxLife);
      g.moveTo(line.x1, line.y1)
        .lineTo(line.x2, line.y2)
        .stroke({ width: line.width * alpha, color: line.color, alpha });
    }
  }
}
