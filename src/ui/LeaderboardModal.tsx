import { useEffect, useState } from 'react';
import { Crown, Trophy, UserCheck, X } from 'lucide-react';
import { fetchLeaderboard, fetchMyBestScore, type LeaderboardEntry } from '../lib/api.ts';
import { isSupabaseConfigured } from '../lib/supabase.ts';
import { useGameStore } from '../store/gameStore.ts';

interface LeaderboardModalProps {
  stageId: string;
  title: string;
  onClose: () => void;
}

export function LeaderboardModal({ stageId, title, onClose }: LeaderboardModalProps) {
  const userId = useGameStore((s) => s.userId);
  const nickname = useGameStore((s) => s.nickname);
  const setNickname = useGameStore((s) => s.setNickname);
  const endlessHighScore = useGameStore((s) => s.endlessHighScore);
  const stageHighScores = useGameStore((s) => s.stageHighScores);

  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [myBest, setMyBest] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [nickDraft, setNickDraft] = useState(nickname);
  const [nickSaved, setNickSaved] = useState(false);

  const localBest = stageId === 'endless' ? endlessHighScore : (stageHighScores[stageId] ?? 0);

  useEffect(() => {
    setNickDraft(nickname);
  }, [nickname]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      if (!isSupabaseConfigured) {
        if (alive) {
          setEntries([]);
          setMyBest(localBest);
          setLoading(false);
        }
        return;
      }
      const [list, mine] = await Promise.all([
        fetchLeaderboard(stageId, 10),
        userId ? fetchMyBestScore(stageId, userId) : Promise.resolve(null),
      ]);
      if (alive) {
        setEntries(list);
        setMyBest(mine ?? localBest);
        setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [stageId, userId, localBest]);

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await setNickname(nickDraft);
    if (ok) {
      setNickSaved(true);
      setTimeout(() => setNickSaved(false), 1800);
      if (isSupabaseConfigured) {
        const list = await fetchLeaderboard(stageId, 10);
        setEntries(list);
      }
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 600,
        background: 'rgba(5, 8, 15, 0.8)',
        backdropFilter: 'blur(6px)',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 460,
          background: '#0f172a',
          border: '1px solid rgba(56, 189, 248, 0.45)',
          borderRadius: 16,
          padding: 20,
          color: '#f8fafc',
          boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={20} color="#facc15" />
            <div>
              <div style={{ fontSize: 16, fontWeight: 800 }}>排行榜 Top 10</div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>{title}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: '1px solid #334155',
              borderRadius: 8,
              color: '#94a3b8',
              padding: 6,
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* 暱稱設定 */}
        <form onSubmit={handleSaveNickname} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <input
            type="text"
            maxLength={20}
            value={nickDraft}
            onChange={(e) => setNickDraft(e.target.value)}
            placeholder="輸入上榜暱稱（最多 20 字）"
            style={{
              flex: 1,
              background: '#090d16',
              border: '1px solid #334155',
              borderRadius: 8,
              padding: '7px 10px',
              color: '#f8fafc',
              fontSize: 13,
            }}
          />
          <button
            type="submit"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              background: nickSaved ? '#10b981' : '#0284c7',
              border: 'none',
              borderRadius: 8,
              padding: '7px 12px',
              color: '#fff',
              fontWeight: 700,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            <UserCheck size={14} /> {nickSaved ? '已更新' : '設定暱稱'}
          </button>
        </form>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 12,
            color: '#cbd5e1',
            background: 'rgba(30, 41, 59, 0.7)',
            borderRadius: 8,
            padding: '8px 12px',
            marginBottom: 12,
          }}
        >
          <span>我的最佳紀錄</span>
          <strong style={{ color: '#facc15' }}>{(myBest ?? localBest).toLocaleString()}</strong>
        </div>

        {loading ? (
          <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
            載入排行榜中...
          </div>
        ) : !isSupabaseConfigured ? (
          <div style={{ padding: 18, textAlign: 'center', color: '#94a3b8', fontSize: 12, lineHeight: 1.6 }}>
            目前為離線模式（尚未設定 Supabase 環境變數）。
            <br />
            本機紀錄已暫存於瀏覽器 IndexedDB。
          </div>
        ) : entries.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
            目前還沒有紀錄，成為第一個上榜的玩家吧！
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
            {entries.map((entry, idx) => {
              const isMe = userId !== null && entry.user_id === userId;
              const rankColor =
                idx === 0 ? '#facc15' : idx === 1 ? '#e2e8f0' : idx === 2 ? '#fb923c' : '#64748b';
              return (
                <div
                  key={`${entry.user_id}-${entry.stage_id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: isMe ? 'rgba(6, 182, 212, 0.16)' : 'rgba(15, 23, 42, 0.85)',
                    border: isMe ? '1px solid rgba(34, 211, 238, 0.6)' : '1px solid #1e293b',
                    fontSize: 13,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      style={{
                        width: 24,
                        fontWeight: 900,
                        color: rankColor,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 2,
                      }}
                    >
                      {idx === 0 ? <Crown size={14} /> : `#${idx + 1}`}
                    </span>
                    <span style={{ fontWeight: isMe ? 800 : 600 }}>
                      {entry.nickname}
                      {isMe && <span style={{ marginLeft: 6, fontSize: 11, color: '#22d3ee' }}>(你)</span>}
                    </span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 800, color: '#facc15', fontVariantNumeric: 'tabular-nums' }}>
                      {entry.best_score.toLocaleString()}
                    </div>
                    <div style={{ fontSize: 10, color: '#64748b' }}>
                      {Math.floor(entry.distance)}m ・ {entry.max_combo} combo
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
