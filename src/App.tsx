import { lazy, Suspense, useEffect } from 'react';
import { Smartphone } from 'lucide-react';
import { useGameStore } from './store/gameStore.ts';
import { parseHashRoute } from './lib/useHashRoute.ts';
import { GameCanvas } from './ui/GameCanvas.tsx';
import { StageSelect } from './ui/StageSelect.tsx';
import { useViewportGuard } from './ui/useViewportGuard.ts';

const EditorView = lazy(() => import('./editor/EditorView.tsx'));
const AdminView = lazy(() => import('./admin/AdminView.tsx'));

export function App() {
  const screen = useGameStore((s) => s.screen);
  const hydrate = useGameStore((s) => s.hydrate);
  const applyRouteState = useGameStore((s) => s.applyRouteState);
  const { width, height, isPortraitBlocked } = useViewportGuard();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const syncFromHash = () => {
      const parsed = parseHashRoute(window.location.hash);
      applyRouteState(parsed.screen, { mode: parsed.mode, stageId: parsed.stageId });
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [applyRouteState]);

  let content: React.ReactNode;

  if (screen === 'playing') {
    content = <GameCanvas />;
  } else if (screen === 'editor') {
    content = (
      <Suspense
        fallback={
          <div
            style={{
              display: 'grid',
              placeItems: 'center',
              width: `${width}px`,
              height: `${height}px`,
              color: '#94a3b8',
              fontFamily: 'system-ui, sans-serif',
            }}
          >
            載入後台地圖編輯器...
          </div>
        }
      >
        <EditorView />
      </Suspense>
    );
  } else if (screen === 'admin') {
    content = (
      <Suspense
        fallback={
          <div
            style={{
              display: 'grid',
              placeItems: 'center',
              width: `${width}px`,
              height: `${height}px`,
              color: '#94a3b8',
              fontFamily: 'system-ui, sans-serif',
            }}
          >
            載入管理後台...
          </div>
        }
      >
        <AdminView />
      </Suspense>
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
