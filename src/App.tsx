import { useEffect } from 'react';
import { Smartphone } from 'lucide-react';
import { useGameStore } from './store/gameStore.ts';
import { GameCanvas } from './ui/GameCanvas.tsx';
import { StageSelect } from './ui/StageSelect.tsx';
import { useViewportGuard } from './ui/useViewportGuard.ts';

export function App() {
  const screen = useGameStore((s) => s.screen);
  const hydrate = useGameStore((s) => s.hydrate);
  const backToMenu = useGameStore((s) => s.backToMenu);
  const { width, height, isPortraitBlocked } = useViewportGuard();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  let content: React.ReactNode;

  if (screen === 'playing') {
    content = <GameCanvas />;
  } else if (screen === 'editor') {
    content = (
      <main
        style={{
          display: 'grid',
          placeItems: 'center',
          width: `${width}px`,
          height: `${height}px`,
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <h2 style={{ color: '#c084fc' }}>後台地圖編輯器（M4 即將實作）</h2>
          <button
            type="button"
            onClick={backToMenu}
            style={{
              padding: '10px 18px',
              borderRadius: 8,
              border: '1px solid #334155',
              background: '#1e293b',
              color: '#f8fafc',
              cursor: 'pointer',
            }}
          >
            返回選單
          </button>
        </div>
      </main>
    );
  } else {
    content = <StageSelect />;
  }

  return (
    <div style={{ position: 'relative', width: `${width}px`, height: `${height}px`, overflow: 'hidden' }}>
      {content}
      {isPortraitBlocked && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(9, 13, 22, 0.96)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            textAlign: 'center',
            color: '#f8fafc',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            backdropFilter: 'blur(8px)',
          }}
        >
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              background: 'rgba(0, 240, 255, 0.12)',
              border: '2px solid #00f0ff',
              display: 'grid',
              placeItems: 'center',
              marginBottom: 20,
              transform: 'rotate(-90deg)',
            }}
          >
            <Smartphone size={36} color="#00f0ff" />
          </div>
          <h2 style={{ margin: '0 0 10px', fontSize: 22, fontWeight: 800, color: '#00f0ff' }}>
            請將裝置轉為橫向畫面
          </h2>
          <p style={{ margin: 0, fontSize: 14, color: '#94a3b8', maxWidth: 280, lineHeight: 1.6 }}>
            本遊戲為 2D 橫向卷軸動作跑酷，直向模式下暫停遊玩。請旋轉手機為橫向即可自動繼續！
          </p>
        </div>
      )}
    </div>
  );
}
