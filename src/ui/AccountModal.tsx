import { useEffect, useState } from 'react';
import { LogOut, User, UserCheck, X } from 'lucide-react';
import type { OAuthProvider } from '../lib/api.ts';
import { isSupabaseConfigured } from '../lib/supabase.ts';
import { useGameStore } from '../store/gameStore.ts';

interface AccountModalProps {
  onClose: () => void;
}

const PROVIDERS: Array<{ id: OAuthProvider; label: string; bg: string; color: string; border: string }> = [
  { id: 'google', label: 'Google', bg: '#ffffff', color: '#111827', border: '#e5e7eb' },
  { id: 'facebook', label: 'Facebook', bg: '#1877f2', color: '#ffffff', border: '#1877f2' },
  { id: 'github', label: 'GitHub', bg: '#1f2937', color: '#f9fafb', border: '#374151' },
  { id: 'discord', label: 'Discord', bg: '#5865f2', color: '#ffffff', border: '#5865f2' },
];

export function AccountModal({ onClose }: AccountModalProps) {
  const nickname = useGameStore((s) => s.nickname);
  const isAnonymous = useGameStore((s) => s.isAnonymous);
  const authProvider = useGameStore((s) => s.authProvider);
  const authEmail = useGameStore((s) => s.authEmail);
  const setNickname = useGameStore((s) => s.setNickname);
  const signInWithProvider = useGameStore((s) => s.signInWithProvider);
  const signOutAdmin = useGameStore((s) => s.signOutAdmin);

  const [nickDraft, setNickDraft] = useState(nickname);
  const [nickMsg, setNickMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyProvider, setBusyProvider] = useState<OAuthProvider | null>(null);

  useEffect(() => {
    setNickDraft(nickname);
  }, [nickname]);

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await setNickname(nickDraft);
    setNickMsg(ok ? '暱稱已更新！' : isSupabaseConfigured ? '更新失敗' : '已暫存於本機（離線模式）');
    setTimeout(() => setNickMsg(null), 2000);
  };

  const handleOAuth = async (provider: OAuthProvider, mode: 'auto' | 'signin' = 'auto') => {
    if (!isSupabaseConfigured) {
      setError('尚未設定 Supabase 環境變數，目前為離線模式。');
      return;
    }
    setError(null);
    setBusyProvider(provider);
    const res = await signInWithProvider(provider, mode);
    if (!res.ok) {
      setBusyProvider(null);
      setError(res.error ?? '登入失敗，請稍後再試');
    }
  };

  const handleSignOut = async () => {
    await signOutAdmin();
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 650,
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
          maxWidth: 420,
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
            <User size={20} color="#38bdf8" />
            <div>
              <div style={{ fontSize: 16, fontWeight: 800 }}>玩家帳號</div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>
                {isAnonymous ? '目前為遊客身分（免登入即可玩）' : `已登入（${authProvider}${authEmail ? ` ・ ${authEmail}` : ''}）`}
              </div>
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

        {/* 暱稱 */}
        <form onSubmit={handleSaveNickname} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <input
            type="text"
            maxLength={20}
            value={nickDraft}
            onChange={(e) => setNickDraft(e.target.value)}
            placeholder="排行榜顯示暱稱（最多 20 字）"
            style={{
              flex: 1,
              background: '#090d16',
              border: '1px solid #334155',
              borderRadius: 8,
              padding: '8px 10px',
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
              background: '#0284c7',
              border: 'none',
              borderRadius: 8,
              padding: '8px 12px',
              color: '#fff',
              fontWeight: 700,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            <UserCheck size={14} /> 儲存
          </button>
        </form>
        {nickMsg && <div style={{ fontSize: 11, color: '#34d399', marginBottom: 10 }}>{nickMsg}</div>}

        <div style={{ borderTop: '1px solid #1e293b', margin: '14px 0', paddingTop: 14 }}>
          <div style={{ fontSize: 12, color: '#cbd5e1', fontWeight: 700, marginBottom: 10 }}>
            {isAnonymous ? '綁定／登入帳號以跨裝置保留紀錄' : '切換其他登入方式'}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={busyProvider !== null || !isSupabaseConfigured}
                onClick={() => void handleOAuth(p.id, isAnonymous ? 'auto' : 'signin')}
                style={{
                  padding: '9px 12px',
                  borderRadius: 8,
                  border: `1px solid ${p.border}`,
                  background: p.bg,
                  color: p.color,
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: busyProvider !== null || !isSupabaseConfigured ? 'not-allowed' : 'pointer',
                  opacity: busyProvider !== null && busyProvider !== p.id ? 0.5 : 1,
                }}
              >
                {busyProvider === p.id ? '跳轉中...' : p.label}
              </button>
            ))}
          </div>

          {!isSupabaseConfigured && (
            <div style={{ marginTop: 10, fontSize: 11, color: '#94a3b8' }}>
              尚未設定 Supabase 環境變數，設定後即可啟用第三方登入。
            </div>
          )}
          {error && <div style={{ marginTop: 10, fontSize: 12, color: '#f87171' }}>{error}</div>}
        </div>

        {!isAnonymous && (
          <button
            type="button"
            onClick={() => void handleSignOut()}
            style={{
              width: '100%',
              display: 'inline-flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 6,
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid rgba(244, 63, 94, 0.45)',
              background: 'rgba(136, 19, 55, 0.25)',
              color: '#fda4af',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <LogOut size={14} /> 登出（切換回遊客）
          </button>
        )}
      </div>
    </div>
  );
}
