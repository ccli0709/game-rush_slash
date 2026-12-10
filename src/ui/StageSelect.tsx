import { Infinity as InfinityIcon, Play, Sparkles, Sword, Trophy, Volume2, VolumeX, Wrench } from 'lucide-react';
import { useGameStore } from '../store/gameStore.ts';

export function StageSelect() {
  const project = useGameStore((s) => s.project);
  const endlessHighScore = useGameStore((s) => s.endlessHighScore);
  const muted = useGameStore((s) => s.muted);
  const startStage = useGameStore((s) => s.startStage);
  const startEndless = useGameStore((s) => s.startEndless);
  const openEditor = useGameStore((s) => s.openEditor);
  const toggleMute = useGameStore((s) => s.toggleMute);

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

          <div style={{ display: 'flex', gap: 10 }}>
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
                padding: '10px 18px',
                borderRadius: 10,
                border: '1px solid rgba(192, 132, 252, 0.5)',
                background: 'rgba(88, 28, 135, 0.35)',
                color: '#e9d5ff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Wrench size={18} /> 後台地圖編輯器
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
          <div style={{ textAlign: 'right' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#facc15', fontWeight: 700 }}>
              <Trophy size={16} /> 最高分：{endlessHighScore.toLocaleString()}
            </div>
            <span style={{ fontSize: 12, color: '#38bdf8' }}>點擊出發 →</span>
          </div>
        </div>

        {/* 關卡列表 */}
        <h3 style={{ margin: '0 0 12px', fontSize: 14, color: '#94a3b8', letterSpacing: '0.06em' }}>
          自訂關卡（STAGE MODE）
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
          {project.stages.map((stage) => (
            <button
              key={stage.id}
              type="button"
              onClick={() => startStage(stage.id)}
              style={{
                textAlign: 'left',
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid #1e293b',
                borderRadius: 12,
                padding: '16px 18px',
                color: '#f8fafc',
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
          ))}
        </div>
      </div>
    </div>
  );
}
