import { useEffect, useState } from 'react';
import {
  Infinity as InfinityIcon,
  MessageSquare,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  Sword,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { fetchRatingSummaries, type StageRatingSummary } from '../lib/api.ts';
import { isSupabaseConfigured } from '../lib/supabase.ts';
import { useGameStore } from '../store/gameStore.ts';
import { AccountModal } from './AccountModal.tsx';
import { LeaderboardModal } from './LeaderboardModal.tsx';
import { StageRatingPanel } from './StageRatingPanel.tsx';

export function StageSelect() {
  const project = useGameStore((s) => s.project);
  const endlessHighScore = useGameStore((s) => s.endlessHighScore);
  const stageHighScores = useGameStore((s) => s.stageHighScores);
  const muted = useGameStore((s) => s.muted);
  const isAdmin = useGameStore((s) => s.isAdmin);
  const nickname = useGameStore((s) => s.nickname);
  const isAnonymous = useGameStore((s) => s.isAnonymous);
  const startStage = useGameStore((s) => s.startStage);
  const startEndless = useGameStore((s) => s.startEndless);
  const openEditor = useGameStore((s) => s.openEditor);
  const openAdmin = useGameStore((s) => s.openAdmin);
  const toggleMute = useGameStore((s) => s.toggleMute);

  const [summaries, setSummaries] = useState<Record<string, StageRatingSummary>>({});
  const [leaderboardTarget, setLeaderboardTarget] = useState<{ stageId: string; title: string } | null>(null);
  const [ratingTarget, setRatingTarget] = useState<{ stageId: string; name: string } | null>(null);
  const [showAccount, setShowAccount] = useState(false);

  const refreshSummaries = () => {
    if (!isSupabaseConfigured) return;
    void fetchRatingSummaries().then(setSummaries);
  };

  useEffect(() => {
    refreshSummaries();
  }, []);

  return (
    <div
      style={{
        height: '100%',
        overflowY: 'auto',
        background: 'radial-gradient(circle at 20% 20%, #172554 0%, #090d16 65%)',
        color: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: 24,
        boxSizing: 'border-box',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <div style={{ width: '100%', maxWidth: 820, margin: 'auto 0' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
          <div>
            <h1
              style={{
                margin: 0,
                fontSize: 42,
                fontWeight: 900,
                letterSpacing: '0.1em',
                background: 'linear-gradient(90deg, #00f0ff, #c084fc)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              RUSH SLASH
            </h1>
            <p style={{ margin: '4px 0 0', color: '#94a3b8', fontSize: 14 }}>
              2D 橫向高速跑酷砍殺 ・ 雙軌武器／奧義進化
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => setShowAccount(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '10px 14px',
                borderRadius: 10,
                border: isAnonymous ? '1px solid #334155' : '1px solid rgba(56, 189, 248, 0.55)',
                background: isAnonymous ? 'rgba(15, 23, 42, 0.85)' : 'rgba(8, 145, 178, 0.22)',
                color: isAnonymous ? '#e2e8f0' : '#7dd3fc',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              <User size={16} /> {isAnonymous ? '登入 / 遊客' : nickname}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid #334155',
                background: 'rgba(15, 23, 42, 0.85)',
                color: '#e2e8f0',
                cursor: 'pointer',
              }}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <button
              type="button"
              onClick={openEditor}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 16px',
                borderRadius: 10,
                border: '1px solid rgba(192, 132, 252, 0.5)',
                background: 'rgba(88, 28, 135, 0.35)',
                color: '#e9d5ff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Wrench size={18} /> {isAdmin ? '關卡編輯器' : '編輯器展示'}
            </button>
            <button
              type="button"
              onClick={openAdmin}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid rgba(250, 204, 21, 0.4)',
                background: 'rgba(113, 63, 18, 0.25)',
                color: '#fde047',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <ShieldCheck size={17} /> 後台
            </button>
          </div>
        </div>

        {/* 雙軌機制簡明說明 */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 12,
            marginBottom: 24,
          }}
        >
          <div
            style={{
              background: 'rgba(15, 23, 42, 0.72)',
              border: '1px solid rgba(34, 211, 238, 0.3)',
              borderRadius: 12,
              padding: '12px 16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#22d3ee', fontWeight: 700, fontSize: 14 }}>
              <Sword size={16} /> 武器核心升級
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
              Lv.2 連斬擴大 → Lv.3 穿透劍氣波 → Lv.4+ 雙重劍氣消彈幕
            </div>
          </div>

          <div
            style={{
              background: 'rgba(15, 23, 42, 0.72)',
              border: '1px solid rgba(192, 132, 252, 0.3)',
              borderRadius: 12,
              padding: '12px 16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#c084fc', fontWeight: 700, fontSize: 14 }}>
              <Sparkles size={16} /> 奧義核心升級
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
              Lv.1 瞬閃居合 → Lv.2 全屏裂空切片 → Lv.3+ 極限超載狀態
            </div>
          </div>
        </div>

        {/* 無限模式入口 */}
        <div
          onClick={startEndless}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') startEndless();
          }}
          style={{
            background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.25), rgba(6, 182, 212, 0.2))',
            border: '1px solid rgba(56, 189, 248, 0.5)',
            borderRadius: 14,
            padding: '18px 22px',
            marginBottom: 20,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: 'pointer',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 20, fontWeight: 800 }}>
              <InfinityIcon size={24} color="#00f0ff" /> 無限跑酷模式（Chunk 動態拼接）
            </div>
            <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 4 }}>
              隨距離自動提升難度，共收錄 {project.chunks.length} 組地圖片段
            </div>
          </div>
          <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#facc15', fontWeight: 700 }}>
              <Trophy size={16} /> 最高分：{endlessHighScore.toLocaleString()}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLeaderboardTarget({ stageId: 'endless', title: '無限跑酷模式' });
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '4px 9px',
                  borderRadius: 6,
                  border: '1px solid rgba(250, 204, 21, 0.45)',
                  background: 'rgba(15, 23, 42, 0.7)',
                  color: '#fde047',
                  cursor: 'pointer',
                }}
              >
                <Trophy size={12} /> 排行榜
              </button>
              <span style={{ fontSize: 12, color: '#38bdf8' }}>點擊出發 →</span>
            </div>
          </div>
        </div>

        {/* 關卡列表 */}
        <h3 style={{ margin: '0 0 12px', fontSize: 14, color: '#94a3b8', letterSpacing: '0.06em' }}>
          自訂關卡（STAGE MODE）
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
          {project.stages.map((stage) => {
            const summary = summaries[stage.id];
            const best = stageHighScores[stage.id] ?? 0;
            return (
              <div
                key={stage.id}
                style={{
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid #1e293b',
                  borderRadius: 12,
                  padding: '14px 16px',
                  color: '#f8fafc',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <button
                  type="button"
                  onClick={() => startStage(stage.id)}
                  style={{
                    textAlign: 'left',
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{stage.name}</div>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                      目標距離：{stage.goalX ?? 0} px ・ 敵人：{stage.enemies.length}
                    </div>
                  </div>
                  <Play size={20} color="#00f0ff" />
                </button>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: 8,
                    borderTop: '1px solid #1e293b',
                    fontSize: 11,
                    color: '#94a3b8',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Star size={12} fill={summary ? '#facc15' : 'transparent'} color="#facc15" />
                    {summary ? `${summary.avg_stars.toFixed(1)} (${summary.rating_count})` : '尚無評分'}
                    {best > 0 && <span style={{ marginLeft: 6, color: '#facc15' }}>最佳 {best.toLocaleString()}</span>}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => setLeaderboardTarget({ stageId: stage.id, title: stage.name })}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        background: 'rgba(30, 41, 59, 0.9)',
                        border: '1px solid #334155',
                        borderRadius: 6,
                        padding: '3px 7px',
                        color: '#fde047',
                        fontSize: 11,
                        cursor: 'pointer',
                      }}
                    >
                      <Trophy size={11} /> 排行
                    </button>
                    <button
                      type="button"
                      onClick={() => setRatingTarget({ stageId: stage.id, name: stage.name })}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        background: 'rgba(30, 41, 59, 0.9)',
                        border: '1px solid #334155',
                        borderRadius: 6,
                        padding: '3px 7px',
                        color: '#d8b4fe',
                        fontSize: 11,
                        cursor: 'pointer',
                      }}
                    >
                      <MessageSquare size={11} /> 評價
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {showAccount && <AccountModal onClose={() => setShowAccount(false)} />}
      {leaderboardTarget && (
        <LeaderboardModal
          stageId={leaderboardTarget.stageId}
          title={leaderboardTarget.title}
          onClose={() => setLeaderboardTarget(null)}
        />
      )}
      {ratingTarget && (
        <StageRatingPanel
          stageId={ratingTarget.stageId}
          stageName={ratingTarget.name}
          onClose={() => setRatingTarget(null)}
          onSubmitted={refreshSummaries}
        />
      )}
    </div>
  );
}
