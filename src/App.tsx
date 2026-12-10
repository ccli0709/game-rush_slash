import { useEffect } from 'react';
import { useGameStore } from './store/gameStore.ts';
import { GameCanvas } from './ui/GameCanvas.tsx';
import { StageSelect } from './ui/StageSelect.tsx';

export function App() {
  const screen = useGameStore((s) => s.screen);
  const hydrate = useGameStore((s) => s.hydrate);
  const backToMenu = useGameStore((s) => s.backToMenu);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (screen === 'playing') {
    return <GameCanvas />;
  }

  if (screen === 'editor') {
    return (
      <main
        style={{
          display: 'grid',
          placeItems: 'center',
          width: '100vw',
          height: '100vh',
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
  }

  return <StageSelect />;
}
