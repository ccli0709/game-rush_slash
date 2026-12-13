import type { GameEvent } from '../engine/index.ts';

/**
 * Web Audio API 程序化復古/霓虹合成音效器。
 */
export class SynthAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playEvents(events: readonly GameEvent[]): void {
    if (events.length === 0 || this.muted) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'jump':
          this.playJump(ev.isDouble);
          break;
        case 'attack':
          this.playSlash(ev.level);
          break;
        case 'hit_enemy':
          this.playHit(ev.killed);
          break;
        case 'boss_defeated':
          this.playBossDefeated();
          break;
        case 'collect_treasure':
          this.playCollect(ev.kind === 'weapon_core' || ev.kind === 'ultimate_core');
          break;
        case 'ultimate':
          this.playUltimate();
          break;
        case 'player_hurt':
          this.playHurt();
          break;
        case 'stage_clear':
          this.playClear();
          break;
        case 'game_over':
          this.playHurt();
          break;
      }
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playJump(isDouble: boolean): void {
    if (isDouble) {
      this.playTone(360, 760, 0.12, 'triangle', 0.14);
    } else {
      this.playTone(220, 520, 0.11, 'sine', 0.15);
    }
  }

  private playSlash(level: number): void {
    const base = 620 + level * 80;
    this.playTone(base, 140, 0.09, 'sawtooth', 0.11);
  }

  private playHit(killed: boolean): void {
    if (killed) {
      this.playTone(180, 60, 0.12, 'square', 0.15);
      this.playTone(540, 880, 0.09, 'triangle', 0.1, 0.03);
    } else {
      this.playTone(240, 90, 0.07, 'square', 0.11);
    }
  }

  private playCollect(isCore: boolean): void {
    if (isCore) {
      this.playTone(523.25, 659.25, 0.09, 'triangle', 0.16, 0);
      this.playTone(659.25, 783.99, 0.09, 'triangle', 0.16, 0.07);
      this.playTone(783.99, 1046.5, 0.16, 'triangle', 0.18, 0.14);
    } else {
      this.playTone(680, 960, 0.08, 'sine', 0.12);
    }
  }

  private playUltimate(): void {
    this.playTone(140, 42, 0.38, 'sawtooth', 0.24, 0);
    this.playTone(980, 220, 0.28, 'square', 0.15, 0.04);
  }

  private playHurt(): void {
    this.playTone(260, 70, 0.22, 'sawtooth', 0.2);
  }

  private playBossDefeated(): void {
    // 低頻震撼轟鳴 + 上行三連音凱旋和弦
    this.playTone(110, 38, 0.45, 'sawtooth', 0.24, 0);
    this.playTone(523.25, 587.33, 0.14, 'triangle', 0.18, 0.08);
    this.playTone(659.25, 783.99, 0.16, 'triangle', 0.18, 0.18);
    this.playTone(783.99, 1046.5, 0.34, 'triangle', 0.22, 0.28);
  }

  private playClear(): void {
    this.playTone(523.25, 523.25, 0.12, 'triangle', 0.16, 0);
    this.playTone(659.25, 659.25, 0.12, 'triangle', 0.16, 0.1);
    this.playTone(783.99, 1046.5, 0.28, 'triangle', 0.18, 0.2);
  }
}
