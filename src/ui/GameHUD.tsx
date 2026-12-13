import { useEffect, useRef, useState } from 'react';
import { Flame, Heart, Pause, Play, RotateCcw, ShieldAlert, Sparkles, Sword, Trophy, Volume2, VolumeX, Wrench } from 'lucide-react';
import { MAX_ULTIMATE_ENERGY } from '../core/index.ts';
import { StageRatingPanel } from './StageRatingPanel.tsx';

function computeClearRank(hp: number, maxHp: number, score: number): { rank: string; color: string } {
  const hpRatio = maxHp > 0 ? hp / maxHp : 0;
  if (hpRatio >= 0.8 && score >= 4000) return { rank: 'S', color: '#facc15' };
  if (hpRatio >= 0.6 && score >= 2800) return { rank: 'A', color: '#34d399' };
  if (hpRatio >= 0.4) return { rank: 'B', color: '#38bdf8' };
  return { rank: 'C', color: '#cbd5e1' };
}

function getWeaponBannerText(lv: number): string {
  if (lv === 2) return 'WEAPON Lv.2 — 雙連斬・範圍擴大!';
  if (lv === 3) return 'WEAPON Lv.3 — 穿透劍氣解鎖!';
  if (lv === 4) return 'WEAPON Lv.4 — 雙重劍氣・消彈!';
  return `WEAPON Lv.${lv} — 極限威力提升!`;
}

function getUltimateBannerText(lv: number): string {
  if (lv === 2) return 'ULTIMATE Lv.2 — 全屏裂空切片!';
  if (lv === 3) return 'ULTIMATE Lv.3 — 極限超載覺醒!';
  return `ULTIMATE Lv.${lv} — 超載延長・威力暴增!`;
}

export interface HudSnapshot {
  status: 'playing' | 'cleared' | 'gameover';
  hp: number;
  maxHp: number;
  energy: number;
  weaponLevel: number;
  ultimateLevel: number;
  overdriveTimer: number;
  poisonTimer: number;
  score: number;
  distance: number;
  combo: number;
  progressRatio: number | null;
}

interface GameHUDProps {
  hud: HudSnapshot;
  muted: boolean;
  paused?: boolean;
  isMobile?: boolean;
  returnToEditor?: boolean;
  stageId?: string;
  stageName?: string;
  scoreSyncStatus?: 'idle' | 'syncing' | 'saved' | 'new_best' | 'offline' | 'error';
  onOpenLeaderboard?: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onUltimate: () => void;
  onRetry: () => void;
  onBack: () => void;
}

export function GameHUD({
  hud,
  muted,
  paused = false,
  isMobile = false,
  returnToEditor,
  stageId,
  stageName,
  scoreSyncStatus = 'idle',
  onOpenLeaderboard,
  onToggleMute,
  onTogglePause,
  onUltimate,
  onRetry,
  onBack,
}: GameHUDProps) {
  const ultReady = hud.energy >= MAX_ULTIMATE_ENERGY;
  const prevWeaponRef = useRef(hud.weaponLevel);
  const prevUltRef = useRef(hud.ultimateLevel);
  const [banner, setBanner] = useState<{ text: string; color: string } | null>(null);

  useEffect(() => {
    if (hud.weaponLevel > prevWeaponRef.current) {
      setBanner({ text: getWeaponBannerText(hud.weaponLevel), color: '#22d3ee' });
      const timer = setTimeout(() => setBanner(null), 2200);
      prevWeaponRef.current = hud.weaponLevel;
      return () => clearTimeout(timer);
    }
    prevWeaponRef.current = hud.weaponLevel;
    return undefined;
  }, [hud.weaponLevel]);

  useEffect(() => {
    if (hud.ultimateLevel > prevUltRef.current) {
      setBanner({ text: getUltimateBannerText(hud.ultimateLevel), color: '#facc15' });
      const timer = setTimeout(() => setBanner(null), 2400);
      prevUltRef.current = hud.ultimateLevel;
      return () => clearTimeout(timer);
    }
    prevUltRef.current = hud.ultimateLevel;
    return undefined;
  }, [hud.ultimateLevel]);

  const clearRank = computeClearRank(hud.hp, hud.maxHp, hud.score);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '16px 20px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      {/* 頂部 HUD */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
        {/* 左側：狀態視窗（上）+ 暫停按鈕（下），皆靠齊左上 */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
          <div
            style={{
              background: 'rgba(9, 13, 22, 0.78)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              borderRadius: 10,
              padding: '10px 14px',
              minWidth: 220,
              backdropFilter: 'blur(6px)',
            }}
          >
          {/* HP */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
            {Array.from({ length: hud.maxHp }).map((_, i) => {
              const full = hud.hp >= i + 1;
              const half = !full && hud.hp >= i + 0.5;
              return (
                <span key={i} style={{ position: 'relative', display: 'inline-flex', width: 18, height: 18 }}>
                  <Heart
                    size={18}
                    fill={full ? '#f43f5e' : 'transparent'}
                    color={full || half ? '#fb7185' : '#475569'}
                  />
                  {half && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: 9,
                        height: 18,
                        overflow: 'hidden',
                        display: 'inline-flex',
                      }}
                    >
                      <Heart size={18} fill="#f43f5e" color="#fb7185" />
                    </span>
                  )}
                </span>
              );
            })}
            {hud.poisonTimer > 0 && (
              <span
                style={{
                  marginLeft: 4,
                  fontSize: 11,
                  fontWeight: 700,
                  color: '#4ade80',
                  background: 'rgba(21, 128, 61, 0.35)',
                  border: '1px solid rgba(74, 222, 128, 0.5)',
                  padding: '2px 6px',
                  borderRadius: 4,
                }}
              >
                中毒 {hud.poisonTimer.toFixed(1)}s
              </span>
            )}
            {hud.overdriveTimer > 0 && (
              <span
                style={{
                  marginLeft: 8,
                  fontSize: 11,
                  fontWeight: 700,
                  color: '#facc15',
                  background: 'rgba(168, 85, 247, 0.35)',
                  padding: '2px 6px',
                  borderRadius: 4,
                }}
              >
                OVERDRIVE {hud.overdriveTimer.toFixed(1)}s
              </span>
            )}
          </div>

          {/* 雙軌等級 */}
          <div style={{ display: 'flex', gap: 14, fontSize: 12, marginBottom: 8 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#22d3ee', fontWeight: 600 }}>
              <Sword size={14} /> 武器 Lv.{hud.weaponLevel}
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#c084fc', fontWeight: 600 }}>
              <Sparkles size={14} /> 奧義 Lv.{hud.ultimateLevel}
            </span>
          </div>

          {/* 大招能量條 */}
          <div style={{ position: 'relative', height: 12, background: '#1e293b', borderRadius: 6, overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.min(100, (hud.energy / MAX_ULTIMATE_ENERGY) * 100)}%`,
                height: '100%',
                background: ultReady
                  ? 'linear-gradient(90deg, #a855f7, #facc15)'
                  : 'linear-gradient(90deg, #0284c7, #a855f7)',
                transition: 'width 60ms linear',
              }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginTop: 4, color: '#94a3b8' }}>
            <span>大招能量</span>
            <span style={{ color: ultReady ? '#facc15' : '#cbd5e1', fontWeight: ultReady ? 700 : 400 }}>
              {ultReady ? 'READY [K / X]' : `${Math.floor(hud.energy)}%`}
            </span>
          </div>
          </div>

          {hud.status === 'playing' && (
            <button
              type="button"
              onClick={onTogglePause}
              title={paused ? '繼續遊戲 (Z)' : '暫停遊戲 (Z)'}
              style={{
                pointerEvents: 'auto',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                padding: '7px 12px',
                borderRadius: 10,
                border: paused ? '1px solid #facc15' : '1px solid rgba(56, 189, 248, 0.4)',
                background: paused ? 'rgba(250, 204, 21, 0.18)' : 'rgba(9, 13, 22, 0.82)',
                color: paused ? '#facc15' : '#e2e8f0',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                backdropFilter: 'blur(6px)',
                touchAction: 'manipulation',
              }}
            >
              {paused ? <Play size={15} /> : <Pause size={15} />}
              <span>{paused ? '繼續' : '暫停'}</span>
              {!isMobile && <span style={{ fontSize: 10, opacity: 0.75 }}>[Z]</span>}
            </button>
          )}
        </div>

        {/* 中間：關卡進度條 */}
        {hud.progressRatio !== null && (
          <div
            style={{
              flex: 1,
              maxWidth: 320,
              background: 'rgba(9, 13, 22, 0.78)',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              borderRadius: 10,
              padding: '8px 14px',
            }}
          >
            <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>
              <span>關卡進度</span>
              <span>{Math.floor(hud.progressRatio * 100)}%</span>
            </div>
            <div style={{ height: 6, background: '#1e293b', borderRadius: 3, overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.min(100, hud.progressRatio * 100)}%`,
                  height: '100%',
                  background: '#34d399',
                }}
              />
            </div>
          </div>
        )}

        {/* 右側：分數、距離、Combo 與控制鈕 */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div
            style={{
              background: 'rgba(9, 13, 22, 0.78)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              borderRadius: 10,
              padding: '10px 14px',
              textAlign: 'right',
              minWidth: 150,
            }}
          >
            <div style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc', fontVariantNumeric: 'tabular-nums' }}>
              {hud.score.toLocaleString()}
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>{Math.floor(hud.distance)} m</div>
            {hud.combo >= 2 && (
              <div style={{ marginTop: 4, fontSize: 13, fontWeight: 800, color: '#facc15' }}>
                {hud.combo} COMBO
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'auto', alignItems: 'flex-end' }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={onToggleMute}
                title={muted ? '開啟音效' : '靜音'}
                style={{
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid #334155',
                  color: '#e2e8f0',
                  borderRadius: 8,
                  padding: 8,
                  cursor: 'pointer',
                }}
              >
                {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
              <button
                type="button"
                onClick={onBack}
                style={{
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid #334155',
                  color: '#e2e8f0',
                  borderRadius: 8,
                  padding: '6px 10px',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                {returnToEditor ? '返回編輯' : '選單'}
              </button>
            </div>

            {hud.status === 'playing' && (
              <button
                type="button"
                disabled={!ultReady}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (ultReady) onUltimate();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  minWidth: 96,
                  padding: '10px 14px',
                  borderRadius: 12,
                  border: ultReady ? '2px solid #facc15' : '1px solid #334155',
                  background: ultReady
                    ? 'linear-gradient(135deg, #9333ea, #eab308)'
                    : 'rgba(15, 23, 42, 0.72)',
                  color: ultReady ? '#ffffff' : '#64748b',
                  fontWeight: 800,
                  fontSize: 13,
                  letterSpacing: '0.04em',
                  cursor: ultReady ? 'pointer' : 'not-allowed',
                  boxShadow: ultReady ? '0 0 18px rgba(250, 204, 21, 0.55)' : 'none',
                  touchAction: 'manipulation',
                }}
              >
                <Flame size={16} />
                {ultReady ? '大招 ULT' : `${Math.floor(hud.energy)}%`}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 升級進化提示徽章 */}
      {banner && hud.status === 'playing' && (
        <div
          style={{
            position: 'absolute',
            top: 86,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(9, 13, 22, 0.9)',
            border: `2px solid ${banner.color}`,
            color: banner.color,
            padding: '8px 20px',
            borderRadius: 999,
            fontSize: 15,
            fontWeight: 900,
            letterSpacing: '0.06em',
            boxShadow: `0 0 24px ${banner.color}66`,
            whiteSpace: 'nowrap',
          }}
        >
          {banner.text}
        </div>
      )}

      {/* 底部操作提示（手機模式隱藏） */}
      {hud.status === 'playing' && !isMobile && (
        <div
          style={{
            alignSelf: 'center',
            fontSize: 12,
            color: 'rgba(203, 213, 225, 0.72)',
            background: 'rgba(9, 13, 22, 0.6)',
            padding: '5px 14px',
            borderRadius: 999,
          }}
        >
          [Space / W] 跳躍・二段跳 ｜ [S + Space] 穿落平台 ｜ [J / 左鍵] 斬擊 ｜ [K / X / 右鍵] 大招 ｜ [Z] 暫停
        </div>
      )}

      {/* 暫停遮罩 */}
      {hud.status === 'playing' && paused && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(5, 8, 15, 0.62)',
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'auto',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            style={{
              background: '#0f172a',
              border: '1px solid #facc15',
              borderRadius: 14,
              padding: '24px 32px',
              textAlign: 'center',
              minWidth: 280,
              boxShadow: '0 20px 50px rgba(0,0,0,0.55)',
            }}
          >
            <h2 style={{ margin: '0 0 8px', fontSize: 24, color: '#facc15', letterSpacing: '0.08em' }}>
              已暫停
            </h2>
            <p style={{ margin: '0 0 18px', fontSize: 13, color: '#94a3b8' }}>
              {isMobile ? '點擊繼續按鈕恢復遊戲' : '按 Z 或點擊按鈕繼續遊戲'}
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={onTogglePause}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 16px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#00f0ff',
                  color: '#090d16',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Play size={15} /> 繼續
              </button>
              <button
                type="button"
                onClick={onRetry}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 14px',
                  borderRadius: 8,
                  border: '1px solid #334155',
                  background: '#1e293b',
                  color: '#f8fafc',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={15} /> 重來
              </button>
              <button
                type="button"
                onClick={onBack}
                style={{
                  padding: '9px 14px',
                  borderRadius: 8,
                  border: '1px solid #334155',
                  background: '#1e293b',
                  color: '#f8fafc',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {returnToEditor ? '返回編輯' : '選單'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 結算畫面 */}
      {hud.status !== 'playing' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(5, 8, 15, 0.78)',
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'auto',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            style={{
              background: '#0f172a',
              border: `2px solid ${hud.status === 'cleared' ? '#34d399' : '#f43f5e'}`,
              borderRadius: 16,
              padding: '28px 36px',
              textAlign: 'center',
              minWidth: 320,
              boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
              {hud.status === 'cleared' ? (
                <Sparkles size={40} color="#34d399" />
              ) : (
                <ShieldAlert size={40} color="#f43f5e" />
              )}
            </div>
            <h2 style={{ margin: '0 0 8px', fontSize: 26, color: '#f8fafc' }}>
              {hud.status === 'cleared' ? 'STAGE CLEAR!' : 'GAME OVER'}
            </h2>
            {hud.status === 'cleared' && (
              <div
                style={{
                  display: 'inline-block',
                  marginBottom: 12,
                  padding: '4px 16px',
                  borderRadius: 999,
                  border: `2px solid ${clearRank.color}`,
                  color: clearRank.color,
                  fontSize: 18,
                  fontWeight: 900,
                  letterSpacing: '0.08em',
                }}
              >
                RANK {clearRank.rank}
              </div>
            )}
            <p style={{ margin: '0 0 8px', color: '#94a3b8', fontSize: 14 }}>
              分數：<strong style={{ color: '#facc15' }}>{hud.score.toLocaleString()}</strong> ｜ 推進距離：
              <strong style={{ color: '#38bdf8' }}>{Math.floor(hud.distance)} m</strong>
            </p>
            {!returnToEditor && scoreSyncStatus !== 'idle' && (
              <div
                style={{
                  marginBottom: 14,
                  fontSize: 12,
                  fontWeight: 700,
                  color:
                    scoreSyncStatus === 'new_best'
                      ? '#facc15'
                      : scoreSyncStatus === 'saved'
                        ? '#34d399'
                        : scoreSyncStatus === 'error'
                          ? '#f87171'
                          : '#94a3b8',
                }}
              >
                {scoreSyncStatus === 'syncing' && '正在上傳成績...'}
                {scoreSyncStatus === 'new_best' && '新紀錄已更新至雲端排行榜！'}
                {scoreSyncStatus === 'saved' && '成績已記錄（未超過個人最佳）'}
                {scoreSyncStatus === 'offline' && '離線模式：成績已暫存於本機'}
                {scoreSyncStatus === 'error' && '雲端同步失敗（本機已暫存）'}
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={onRetry}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '10px 18px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#00f0ff',
                  color: '#090d16',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={16} /> 再來一次
              </button>
              {!returnToEditor && onOpenLeaderboard && (
                <button
                  type="button"
                  onClick={onOpenLeaderboard}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '10px 16px',
                    borderRadius: 8,
                    border: '1px solid rgba(250, 204, 21, 0.5)',
                    background: 'rgba(113, 63, 18, 0.35)',
                    color: '#fde047',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Trophy size={16} /> 排行榜
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '10px 18px',
                  borderRadius: 8,
                  border: '1px solid #334155',
                  background: '#1e293b',
                  color: '#f8fafc',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {returnToEditor ? (
                  <>
                    <Wrench size={16} /> 返回編輯器
                  </>
                ) : (
                  '返回選單'
                )}
              </button>
            </div>
            {!returnToEditor && stageId && stageName && stageId !== 'endless' && (
              <StageRatingPanel stageId={stageId} stageName={stageName} compact />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
