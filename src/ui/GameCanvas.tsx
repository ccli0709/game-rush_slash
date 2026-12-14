import { useCallback, useEffect, useRef, useState } from 'react';
import { FIXED_DT } from '../core/index.ts';
import {
  createEndlessSimulation,
  createStageSimulation,
  stepSimulation,
  type PlayerInput,
  type SimulationState,
} from '../engine/index.ts';
import { PixiStage } from '../renderer/PixiStage.ts';
import { SynthAudio } from '../renderer/SynthAudio.ts';
import { startRun, submitScore } from '../lib/api.ts';
import { useGameStore } from '../store/gameStore.ts';
import { GameHUD, type HudSnapshot } from './GameHUD.tsx';
import { LeaderboardModal } from './LeaderboardModal.tsx';
import { useViewportGuard } from './useViewportGuard.ts';

function extractHud(sim: SimulationState): HudSnapshot {
  const progressRatio =
    sim.mode === 'stage' && sim.goalX !== undefined && sim.goalX > sim.startX
      ? Math.max(0, Math.min(1, (sim.player.x - sim.startX) / (sim.goalX - sim.startX)))
      : null;

  return {
    status: sim.status,
    hp: sim.player.hp,
    maxHp: sim.player.maxHp,
    energy: sim.player.energy,
    weaponLevel: sim.player.weaponLevel,
    ultimateLevel: sim.player.ultimateLevel,
    overdriveTimer: sim.player.overdriveTimer,
    poisonTimer: sim.player.poisonTimer,
    score: sim.score,
    distance: sim.distance,
    combo: sim.combo,
    progressRatio,
  };
}

export function GameCanvas() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const project = useGameStore((s) => s.project);
  const playConfig = useGameStore((s) => s.playConfig);
  const muted = useGameStore((s) => s.muted);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const backToMenu = useGameStore((s) => s.backToMenu);
  const openEditor = useGameStore((s) => s.openEditor);
  const updateEndlessHighScore = useGameStore((s) => s.updateEndlessHighScore);
  const updateStageHighScore = useGameStore((s) => s.updateStageHighScore);

  const [runKey, setRunKey] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [scoreSyncStatus, setScoreSyncStatus] = useState<'idle' | 'syncing' | 'saved' | 'new_best' | 'offline' | 'error'>('idle');
  const [hud, setHud] = useState<HudSnapshot>({
    status: 'playing',
    hp: 5,
    maxHp: 5,
    energy: 0,
    weaponLevel: 1,
    ultimateLevel: 1,
    overdriveTimer: 0,
    poisonTimer: 0,
    score: 0,
    distance: 0,
    combo: 0,
    progressRatio: 0,
  });

  const audioRef = useRef<SynthAudio | null>(null);
  if (!audioRef.current) {
    audioRef.current = new SynthAudio();
  }
  const queuedUltimateRef = useRef(false);
  const { width: viewWidth, height: viewHeight, isMobile, isPortraitBlocked } = useViewportGuard();
  const pausedRef = useRef(isPortraitBlocked || paused);
  pausedRef.current = isPortraitBlocked || paused;
  const statusRef = useRef(hud.status);
  statusRef.current = hud.status;

  const togglePause = useCallback(() => {
    if (statusRef.current !== 'playing' || isPortraitBlocked) return;
    setPaused((p) => !p);
  }, [isPortraitBlocked]);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  const handleBack = useCallback(() => {
    if (playConfig.returnToEditor) {
      openEditor();
    } else {
      backToMenu();
    }
  }, [playConfig.returnToEditor, openEditor, backToMenu]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const stageData =
      project.stages.find((s) => s.id === playConfig.stageId) ?? project.stages[0];
    const activeStageId = playConfig.mode === 'endless' ? 'endless' : (stageData?.id ?? 'stage-1');

    const pixi = new PixiStage();
    let sim: SimulationState;
    if (playConfig.mode === 'endless' || !stageData) {
      sim = createEndlessSimulation(project.chunks, { enemyStats: project.enemyStats });
    } else {
      sim = createStageSimulation(stageData, {
        startX: playConfig.startX,
        enemyStats: project.enemyStats,
      });
    }

    setHud(extractHud(sim));
    setScoreSyncStatus('idle');
    setShowLeaderboard(false);

    // 開局向後端申請一次性 nonce（試玩模式不記錄）
    let activeRunId: string | null = null;
    if (!playConfig.returnToEditor) {
      void startRun(activeStageId, playConfig.mode, stageData?.goalX).then((id) => {
        if (!disposed) activeRunId = id;
      });
    }

    const held = {
      jump: false,
      down: false,
    };
    const queued = {
      jump: false,
      attack: false,
      ultimate: false,
    };
    const jumpTouchIds = new Set<number>();
    let lastTouchAt = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      switch (e.code) {
        case 'Space':
        case 'KeyW':
        case 'ArrowUp':
          if (pausedRef.current) return;
          e.preventDefault();
          held.jump = true;
          queued.jump = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          if (pausedRef.current) return;
          held.down = true;
          break;
        case 'KeyJ':
          if (pausedRef.current) return;
          queued.attack = true;
          break;
        case 'KeyZ':
          if (sim.status === 'playing' && !isPortraitBlocked) {
            setPaused((prev) => !prev);
          }
          break;
        case 'KeyK':
        case 'KeyX':
          if (pausedRef.current) return;
          queued.ultimate = true;
          break;
        case 'Escape':
          handleBack();
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.code) {
        case 'Space':
        case 'KeyW':
        case 'ArrowUp':
          held.jump = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          held.down = false;
          break;
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (pausedRef.current) return;
      if (Date.now() - lastTouchAt < 500) return;
      if ((e.target as HTMLElement)?.closest('button')) return;
      if (e.button === 0) queued.attack = true;
      if (e.button === 2) queued.ultimate = true;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (pausedRef.current) return;
      if ((e.target as HTMLElement)?.closest('button')) return;
      e.preventDefault();
      lastTouchAt = Date.now();
      const halfWidth = window.innerWidth / 2;

      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.clientX < halfWidth) {
          jumpTouchIds.add(touch.identifier);
          held.jump = true;
          queued.jump = true;
        } else {
          queued.attack = true;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        jumpTouchIds.delete(e.changedTouches[i].identifier);
      }
      if (jumpTouchIds.size === 0) {
        held.jump = false;
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    host.addEventListener('mousedown', onMouseDown);
    host.addEventListener('touchstart', onTouchStart, { passive: false });
    host.addEventListener('touchend', onTouchEnd);
    host.addEventListener('touchcancel', onTouchEnd);
    host.addEventListener('contextmenu', onContextMenu);

    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let accumulator = 0;
    let recordedHigh = false;

    const prevBgTheme = useGameStore.getState().lastBgTheme;
  const targetBgTheme = stageData?.theme.bgTheme ?? 'night_bamboo';
  useGameStore.getState().setLastBgTheme(targetBgTheme);

  void pixi.mount(host, stageData?.theme, project.textures, prevBgTheme).then(() => {
      if (disposed) return;

      const loop = (now: number) => {
        if (disposed) return;

        // 直向鎖定時暫停模擬並重置時間基準，切回橫向時無縫續接
        if (pausedRef.current) {
          lastTime = now;
          accumulator = 0;
          pixi.render(sim, 0);
          rafId = requestAnimationFrame(loop);
          return;
        }

        const frameDt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;
        accumulator += frameDt;

        const vp = pixi.getWorldViewportSize();
        sim.viewportWidth = vp.width;
        sim.viewportHeight = vp.height;

        let stepped = false;
        while (accumulator >= FIXED_DT) {
          const input: PlayerInput = {
            jumpHeld: held.jump,
            jumpPressed: queued.jump,
            downHeld: held.down,
            attackPressed: queued.attack,
            ultimatePressed: queued.ultimate || queuedUltimateRef.current,
          };
          queued.jump = false;
          queued.attack = false;
          queued.ultimate = false;
          queuedUltimateRef.current = false;

          stepSimulation(sim, input);
          audioRef.current?.playEvents(sim.events);
          pixi.render(sim, FIXED_DT);

          accumulator -= FIXED_DT;
          stepped = true;
        }

        if (!stepped) {
          pixi.render(sim, 0);
        } else {
          setHud(extractHud(sim));
          if (sim.status !== 'playing' && !recordedHigh) {
            recordedHigh = true;
            if (sim.mode === 'endless') {
              updateEndlessHighScore(sim.score);
            } else {
              updateStageHighScore(activeStageId, sim.score);
            }

            if (!playConfig.returnToEditor) {
              if (!activeRunId) {
                setScoreSyncStatus('offline');
              } else {
                setScoreSyncStatus('syncing');
                void submitScore({
                  runId: activeRunId,
                  score: sim.score,
                  clientTimeSec: sim.timeSec,
                  distance: sim.distance,
                  kills: sim.kills,
                  maxCombo: sim.maxCombo,
                  treasures: sim.treasuresCollected,
                  cleared: sim.status === 'cleared',
                }).then((res) => {
                  if (disposed) return;
                  if (res.accepted) {
                    setScoreSyncStatus(res.newBest ? 'new_best' : 'saved');
                  } else if (res.error === 'offline') {
                    setScoreSyncStatus('offline');
                  } else {
                    setScoreSyncStatus('error');
                  }
                });
              }
            }
          }
        }

        rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      host.removeEventListener('mousedown', onMouseDown);
      host.removeEventListener('touchstart', onTouchStart);
      host.removeEventListener('touchend', onTouchEnd);
      host.removeEventListener('touchcancel', onTouchEnd);
      host.removeEventListener('contextmenu', onContextMenu);
      pixi.destroy();
    };
  }, [project, playConfig, runKey, handleBack, updateEndlessHighScore, updateStageHighScore, isPortraitBlocked]);

  const activeStageData =
    project.stages.find((s) => s.id === playConfig.stageId) ?? project.stages[0];
  const activeStageId = playConfig.mode === 'endless' ? 'endless' : (activeStageData?.id ?? 'stage-1');
  const activeStageName =
    playConfig.mode === 'endless' ? '無限跑酷模式' : (activeStageData?.name ?? activeStageId);

  return (
    <div
      style={{
        position: 'relative',
        width: `${viewWidth}px`,
        height: `${viewHeight}px`,
        overflow: 'hidden',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      <div ref={hostRef} style={{ width: '100%', height: '100%' }} />
      <GameHUD
        hud={hud}
        muted={muted}
        paused={paused}
        isMobile={isMobile}
        returnToEditor={playConfig.returnToEditor}
        stageId={activeStageId}
        stageName={activeStageName}
        scoreSyncStatus={scoreSyncStatus}
        onOpenLeaderboard={() => setShowLeaderboard(true)}
        onToggleMute={toggleMute}
        onTogglePause={togglePause}
        onUltimate={() => {
          if (!pausedRef.current) {
            queuedUltimateRef.current = true;
          }
        }}
        onRetry={() => {
          setPaused(false);
          setRunKey((k) => k + 1);
        }}
        onBack={() => {
          setPaused(false);
          handleBack();
        }}
      />
      {showLeaderboard && (
        <LeaderboardModal
          stageId={activeStageId}
          title={activeStageName}
          onClose={() => setShowLeaderboard(false)}
        />
      )}
    </div>
  );
}
