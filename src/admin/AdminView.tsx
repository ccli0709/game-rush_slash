import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import {
  adminApproveScore,
  adminDeleteScore,
  adminFetchPlayers,
  adminFetchRatings,
  adminFetchScores,
  adminSetPlayerBan,
  adminSetRatingHidden,
  type LeaderboardEntry,
  type PlayerProfile,
  type StageRatingEntry,
} from '../lib/api.ts';
import { isSupabaseConfigured } from '../lib/supabase.ts';
import { useGameStore } from '../store/gameStore.ts';

type AdminTab = 'scores' | 'players' | 'ratings';

export default function AdminView() {
  const isAdmin = useGameStore((s) => s.isAdmin);
  const nickname = useGameStore((s) => s.nickname);
  const backToMenu = useGameStore((s) => s.backToMenu);
  const signInAdmin = useGameStore((s) => s.signInAdmin);
  const signOutAdmin = useGameStore((s) => s.signOutAdmin);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<AdminTab>('scores');
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [scores, setScores] = useState<LeaderboardEntry[]>([]);
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [ratings, setRatings] = useState<StageRatingEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const loadTabData = useCallback(async () => {
    if (!isAdmin || !isSupabaseConfigured) return;
    setLoading(true);
    try {
      if (tab === 'scores') {
        setScores(await adminFetchScores(onlyFlagged));
      } else if (tab === 'players') {
        setPlayers(await adminFetchPlayers());
      } else {
        setRatings(await adminFetchRatings());
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, tab, onlyFlagged]);

  useEffect(() => {
    void loadTabData();
  }, [loadTabData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    const res = await signInAdmin(email, password);
    setLoggingIn(false);
    if (!res.ok) {
      setLoginError(res.error ?? '登入失敗');
    } else {
      setPassword('');
    }
  };

  if (!isAdmin) {
    return (
      <div
        style={{
          height: '100%',
          display: 'grid',
          placeItems: 'center',
          background: 'radial-gradient(circle at 20% 20%, #1e1b4b 0%, #090d16 70%)',
          color: '#f8fafc',
          padding: 24,
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 400,
            background: '#0f172a',
            border: '1px solid rgba(250, 204, 21, 0.4)',
            borderRadius: 16,
            padding: 28,
            boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: 'rgba(250, 204, 21, 0.14)',
                border: '1px solid rgba(250, 204, 21, 0.45)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Lock size={20} color="#facc15" />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>權限不足（請登入管理員）</h2>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>管理後台受 Supabase RLS 保護</div>
            </div>
          </div>

          {!isSupabaseConfigured && (
            <div
              style={{
                marginBottom: 14,
                padding: '8px 12px',
                borderRadius: 8,
                background: 'rgba(244, 63, 94, 0.15)',
                border: '1px solid rgba(244, 63, 94, 0.4)',
                color: '#fda4af',
                fontSize: 12,
              }}
            >
              尚未設定 Supabase 環境變數（VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY）。
            </div>
          )}

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="管理員 Email"
              style={inputStyle}
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="密碼"
              style={inputStyle}
            />
            {loginError && <div style={{ fontSize: 12, color: '#f87171' }}>{loginError}</div>}
            <button
              type="submit"
              disabled={loggingIn || !isSupabaseConfigured}
              style={{
                padding: '10px 14px',
                borderRadius: 8,
                border: 'none',
                background: '#facc15',
                color: '#090d16',
                fontWeight: 800,
                cursor: loggingIn ? 'not-allowed' : 'pointer',
              }}
            >
              {loggingIn ? '驗證中...' : '登入管理後台'}
            </button>
          </form>

          <button
            type="button"
            onClick={backToMenu}
            style={{
              marginTop: 14,
              width: '100%',
              display: 'inline-flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 6,
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid #334155',
              background: 'transparent',
              color: '#cbd5e1',
              cursor: 'pointer',
              fontSize: 13,
            }}
          >
            <ArrowLeft size={15} /> 返回主選單
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#090d16',
        color: '#f8fafc',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '12px 20px',
          background: '#0f172a',
          borderBottom: '1px solid #1e293b',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" onClick={backToMenu} style={btnStyle}>
            <ArrowLeft size={15} /> 選單
          </button>
          <ShieldCheck size={20} color="#facc15" />
          <strong>管理後台</strong>
          <span style={{ fontSize: 12, color: '#94a3b8' }}>({nickname})</span>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={() => void loadTabData()} style={btnStyle}>
            <RefreshCw size={14} /> 重新整理
          </button>
          <button
            type="button"
            onClick={() => void signOutAdmin()}
            style={{ ...btnStyle, borderColor: 'rgba(244, 63, 94, 0.45)', color: '#fda4af' }}
          >
            <LogOut size={14} /> 登出管理員
          </button>
        </div>
      </header>

      <div style={{ display: 'flex', gap: 8, padding: '12px 20px', borderBottom: '1px solid #1e293b', alignItems: 'center' }}>
        {(['scores', 'players', 'ratings'] as AdminTab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            style={{
              ...btnStyle,
              background: tab === t ? 'rgba(0, 240, 255, 0.16)' : '#0f172a',
              borderColor: tab === t ? '#00f0ff' : '#334155',
              color: tab === t ? '#00f0ff' : '#cbd5e1',
            }}
          >
            {t === 'scores' && '排行榜與異常審核'}
            {t === 'players' && '玩家管理'}
            {t === 'ratings' && '關卡評價管理'}
          </button>
        ))}

        {tab === 'scores' && (
          <label style={{ marginLeft: 'auto', fontSize: 12, color: '#fde047', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={onlyFlagged}
              onChange={(e) => setOnlyFlagged(e.target.checked)}
            />
            只看異常標記 (is_flagged)
          </label>
        )}
      </div>

      <main style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
        {loading ? (
          <div style={{ color: '#94a3b8', fontSize: 13 }}>載入中...</div>
        ) : tab === 'scores' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {scores.length === 0 && <div style={{ color: '#64748b', fontSize: 13 }}>尚無分數紀錄。</div>}
            {scores.map((s) => (
              <div
                key={`${s.user_id}-${s.stage_id}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: '#0f172a',
                  border: s.is_flagged ? '1px solid #f59e0b' : '1px solid #1e293b',
                  fontSize: 13,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>{s.nickname}</strong>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>[{s.stage_id}]</span>
                    {s.is_flagged && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#facc15', background: 'rgba(245,158,11,0.18)', padding: '2px 6px', borderRadius: 4 }}>
                        <AlertTriangle size={12} /> {s.flag_reason || 'flagged'}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                    分數 {s.best_score.toLocaleString()} ・ 距離 {Math.floor(s.distance)}m ・ 擊殺 {s.kills} ・ 連段 {s.max_combo} ・ 時間 {s.best_time_ms ? `${(s.best_time_ms / 1000).toFixed(1)}s` : '-'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {s.is_flagged && (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApproveScore(s.user_id, s.stage_id);
                        void loadTabData();
                      }}
                      style={{ ...btnStyle, borderColor: '#10b981', color: '#34d399' }}
                    >
                      <CheckCircle2 size={13} /> 放行
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeleteScore(s.user_id, s.stage_id);
                      void loadTabData();
                    }}
                    style={{ ...btnStyle, borderColor: '#f43f5e', color: '#fda4af' }}
                  >
                    <Trash2 size={13} /> 刪除
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : tab === 'players' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {players.map((p) => (
              <div
                key={p.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: '#0f172a',
                  border: p.is_banned ? '1px solid #f43f5e' : '1px solid #1e293b',
                  fontSize: 13,
                }}
              >
                <div>
                  <strong>{p.nickname}</strong>{' '}
                  <span style={{ fontSize: 11, color: p.role === 'admin' ? '#facc15' : '#64748b' }}>({p.role})</span>
                  {p.is_banned && <span style={{ marginLeft: 8, fontSize: 11, color: '#f87171' }}>BANNED</span>}
                  <div style={{ fontSize: 11, color: '#475569' }}>{p.id}</div>
                </div>
                {p.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await adminSetPlayerBan(p.id, !p.is_banned);
                      void loadTabData();
                    }}
                    style={{
                      ...btnStyle,
                      borderColor: p.is_banned ? '#10b981' : '#f43f5e',
                      color: p.is_banned ? '#34d399' : '#fda4af',
                    }}
                  >
                    <Ban size={13} /> {p.is_banned ? '解封' : '封鎖'}
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {ratings.length === 0 && <div style={{ color: '#64748b', fontSize: 13 }}>尚無評價。</div>}
            {ratings.map((r) => (
              <div
                key={`${r.user_id}-${r.stage_id}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: '#0f172a',
                  border: r.is_hidden ? '1px solid #64748b' : '1px solid #1e293b',
                  opacity: r.is_hidden ? 0.6 : 1,
                  fontSize: 13,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>{r.nickname}</strong>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>[{r.stage_id}]</span>
                    <span style={{ display: 'inline-flex', gap: 1 }}>
                      {[1, 2, 3, 4, 5].map((v) => (
                        <Star key={v} size={12} fill={v <= r.stars ? '#facc15' : 'transparent'} color={v <= r.stars ? '#facc15' : '#334155'} />
                      ))}
                    </span>
                    {r.is_hidden && <span style={{ fontSize: 11, color: '#94a3b8' }}>已隱藏</span>}
                  </div>
                  <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>{r.comment || '(無文字短評)'}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminSetRatingHidden(r.user_id, r.stage_id, !r.is_hidden);
                    void loadTabData();
                  }}
                  style={btnStyle}
                >
                  {r.is_hidden ? <Eye size={13} /> : <EyeOff size={13} />}
                  {r.is_hidden ? '顯示' : '隱藏'}
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  background: '#090d16',
  border: '1px solid #334155',
  borderRadius: 8,
  padding: '10px 12px',
  color: '#f8fafc',
  fontSize: 13,
};

const btnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '6px 12px',
  borderRadius: 8,
  border: '1px solid #334155',
  background: '#0f172a',
  color: '#e2e8f0',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
};
