import { useEffect, useState } from 'react';
import { MessageSquare, Send, Star, X } from 'lucide-react';
import {
  fetchStageRatings,
  upsertStageRating,
  type StageRatingEntry,
} from '../lib/api.ts';
import { isSupabaseConfigured } from '../lib/supabase.ts';
import { useGameStore } from '../store/gameStore.ts';

interface StageRatingPanelProps {
  stageId: string;
  stageName: string;
  compact?: boolean;
  onClose?: () => void;
  onSubmitted?: () => void;
}

export function StageRatingPanel({
  stageId,
  stageName,
  compact = false,
  onClose,
  onSubmitted,
}: StageRatingPanelProps) {
  const userId = useGameStore((s) => s.userId);
  const nickname = useGameStore((s) => s.nickname);
  const setNickname = useGameStore((s) => s.setNickname);

  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [nickDraft, setNickDraft] = useState(nickname);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [ratings, setRatings] = useState<StageRatingEntry[]>([]);

  useEffect(() => {
    setNickDraft(nickname);
  }, [nickname]);

  useEffect(() => {
    if (!isSupabaseConfigured || compact) return;
    let alive = true;
    void fetchStageRatings(stageId, 20).then((list) => {
      if (!alive) return;
      setRatings(list);
      const mine = userId ? list.find((r) => r.user_id === userId) : undefined;
      if (mine) {
        setStars(mine.stars);
        setComment(mine.comment);
      }
    });
    return () => {
      alive = false;
    };
  }, [stageId, userId, compact]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      setStatusMsg('離線模式暫不支援雲端評價');
      return;
    }
    setSubmitting(true);
    setStatusMsg(null);

    if (nickDraft.trim() && nickDraft.trim() !== nickname) {
      await setNickname(nickDraft);
    }

    const res = await upsertStageRating(stageId, stars, comment);
    setSubmitting(false);
    if (res.ok) {
      setStatusMsg('已送出評價！');
      onSubmitted?.();
      if (!compact) {
        const list = await fetchStageRatings(stageId, 20);
        setRatings(list);
      }
    } else {
      setStatusMsg(res.error ?? '送出失敗');
    }
  };

  const formContent = (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, color: '#cbd5e1', fontWeight: 700 }}>
          評價「{stageName}」
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setStars(value)}
              style={{
                background: 'transparent',
                border: 'none',
                padding: 2,
                cursor: 'pointer',
              }}
              aria-label={`給予 ${value} 顆星`}
            >
              <Star
                size={20}
                fill={value <= stars ? '#facc15' : 'transparent'}
                color={value <= stars ? '#facc15' : '#475569'}
              />
            </button>
          ))}
        </div>
      </div>

      {!compact && (
        <input
          type="text"
          maxLength={20}
          value={nickDraft}
          onChange={(e) => setNickDraft(e.target.value)}
          placeholder="暱稱（選填）"
          style={{
            background: '#090d16',
            border: '1px solid #334155',
            borderRadius: 8,
            padding: '7px 10px',
            color: '#f8fafc',
            fontSize: 12,
          }}
        />
      )}

      <div style={{ display: 'flex', gap: 8 }}>
        <input
          type="text"
          maxLength={300}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="寫句短評（手感、難度、建議…最多 300 字）"
          style={{
            flex: 1,
            background: '#090d16',
            border: '1px solid #334155',
            borderRadius: 8,
            padding: '7px 10px',
            color: '#f8fafc',
            fontSize: 12,
          }}
        />
        <button
          type="submit"
          disabled={submitting}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            background: '#a855f7',
            border: 'none',
            borderRadius: 8,
            padding: '7px 12px',
            color: '#fff',
            fontWeight: 700,
            fontSize: 12,
            cursor: submitting ? 'not-allowed' : 'pointer',
          }}
        >
          <Send size={13} /> 送出
        </button>
      </div>
      {statusMsg && (
        <div style={{ fontSize: 11, color: statusMsg.includes('已送出') ? '#34d399' : '#f87171' }}>
          {statusMsg}
        </div>
      )}
    </form>
  );

  if (compact) {
    return (
      <div
        style={{
          marginTop: 14,
          padding: 12,
          borderRadius: 10,
          background: 'rgba(15, 23, 42, 0.72)',
          border: '1px solid #1e293b',
          textAlign: 'left',
        }}
      >
        {formContent}
      </div>
    );
  }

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
          maxWidth: 480,
          background: '#0f172a',
          border: '1px solid rgba(192, 132, 252, 0.45)',
          borderRadius: 16,
          padding: 20,
          color: '#f8fafc',
          boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageSquare size={20} color="#c084fc" />
            <div>
              <div style={{ fontSize: 16, fontWeight: 800 }}>關卡評價與評論</div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>{stageName}</div>
            </div>
          </div>
          {onClose && (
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
          )}
        </div>

        {formContent}

        <div style={{ marginTop: 16, borderTop: '1px solid #1e293b', paddingTop: 12 }}>
          <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 8 }}>
            最新評論（{ratings.length}）
          </div>
          {!isSupabaseConfigured ? (
            <div style={{ fontSize: 12, color: '#64748b', textAlign: 'center', padding: 16 }}>
              離線模式無法讀取其他玩家評論。
            </div>
          ) : ratings.length === 0 ? (
            <div style={{ fontSize: 12, color: '#64748b', textAlign: 'center', padding: 16 }}>
              尚無評論，來留第一則吧！
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
              {ratings.map((r) => (
                <div
                  key={`${r.user_id}-${r.stage_id}`}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'rgba(9, 13, 22, 0.75)',
                    border: '1px solid #1e293b',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#e2e8f0' }}>{r.nickname}</span>
                    <span style={{ display: 'inline-flex', gap: 2 }}>
                      {[1, 2, 3, 4, 5].map((v) => (
                        <Star
                          key={v}
                          size={12}
                          fill={v <= r.stars ? '#facc15' : 'transparent'}
                          color={v <= r.stars ? '#facc15' : '#334155'}
                        />
                      ))}
                    </span>
                  </div>
                  {r.comment && (
                    <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.5 }}>{r.comment}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
