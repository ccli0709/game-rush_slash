import { getSupabase } from './supabase.ts';

export type OAuthProvider = 'google' | 'facebook' | 'github' | 'discord';

export interface PlayerProfile {
  id: string;
  nickname: string;
  role: 'player' | 'admin';
  is_banned: boolean;
  created_at?: string;
}

export interface SessionInfo {
  profile: PlayerProfile;
  isAnonymous: boolean;
  provider: string;
  email: string | null;
}

export interface LeaderboardEntry {
  user_id: string;
  stage_id: string;
  best_score: number;
  best_time_ms: number | null;
  kills: number;
  max_combo: number;
  distance: number;
  is_flagged?: boolean;
  flag_reason?: string | null;
  updated_at: string;
  nickname: string;
}

export interface StageRatingSummary {
  stage_id: string;
  avg_stars: number;
  rating_count: number;
}

export interface StageRatingEntry {
  user_id: string;
  stage_id: string;
  stars: number;
  comment: string;
  is_hidden: boolean;
  updated_at: string;
  nickname: string;
}

export interface SubmitScorePayload {
  runId: string;
  score: number;
  clientTimeSec: number;
  distance: number;
  kills: number;
  maxCombo: number;
  treasures: number;
  cleared: boolean;
}

function getRedirectUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

function inferOAuthNickname(user: { user_metadata?: Record<string, unknown> }): string | null {
  const meta = user.user_metadata ?? {};
  const raw =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    (typeof meta.user_name === 'string' && meta.user_name) ||
    (typeof meta.preferred_username === 'string' && meta.preferred_username) ||
    null;
  return raw ? raw.trim().slice(0, 20) : null;
}

export async function ensureAnonymousSession(): Promise<SessionInfo | null> {
  const sb = getSupabase();
  if (!sb) return null;

  const { data: sessionData } = await sb.auth.getSession();
  let user = sessionData.session?.user ?? null;

  if (!user) {
    const { data, error } = await sb.auth.signInAnonymously();
    if (error || !data.user) {
      return null;
    }
    user = data.user;
  }

  const isAnonymous = Boolean(user.is_anonymous);
  const provider =
    (typeof user.app_metadata?.provider === 'string' && user.app_metadata.provider) ||
    (isAnonymous ? 'anonymous' : 'email');

  const existingProfile = await fetchMyProfile();
  const suggestedNick =
    !isAnonymous && (!existingProfile || existingProfile.nickname === 'Anonymous')
      ? inferOAuthNickname(user)
      : null;

  const { data: profile, error: profileErr } = await sb.rpc('ensure_profile', {
    p_nickname: suggestedNick,
  });

  const resolvedProfile: PlayerProfile =
    !profileErr && profile
      ? (profile as PlayerProfile)
      : existingProfile ?? {
          id: user.id,
          nickname: suggestedNick ?? 'Anonymous',
          role: 'player',
          is_banned: false,
        };

  return {
    profile: resolvedProfile,
    isAnonymous,
    provider,
    email: user.email ?? null,
  };
}

/**
 * 第三方 OAuth 登入／綁定：
 * - 若目前是匿名遊客，優先使用 linkIdentity() 升級帳號並保留原有最高分與評價。
 * - 若未啟用 Manual Linking 或該社群帳號已存在，可改由 directSignIn = true 直接登入。
 */
export async function signInOrLinkOAuth(
  provider: OAuthProvider,
  mode: 'auto' | 'signin' = 'auto',
): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: '尚未設定 Supabase 連線資訊' };

  const redirectTo = getRedirectUrl();
  const { data: sessionData } = await sb.auth.getSession();
  const currentUser = sessionData.session?.user ?? null;

  if (mode === 'auto' && currentUser?.is_anonymous) {
    const { error } = await sb.auth.linkIdentity({
      provider,
      options: { redirectTo },
    });
    if (!error) return { ok: true, error: null };

    // 若後端尚未開啟 Manual Linking 或該帳號已被其他帳號綁定，自動退回一般登入
    const msg = error.message.toLowerCase();
    const shouldFallback =
      msg.includes('manual linking') ||
      msg.includes('already') ||
      msg.includes('identity');
    if (!shouldFallback) {
      return { ok: false, error: error.message };
    }
  }

  const { error } = await sb.auth.signInWithOAuth({
    provider,
    options: { redirectTo },
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, error: null };
}

export async function fetchMyProfile(): Promise<PlayerProfile | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data: sessionData } = await sb.auth.getSession();
  const uid = sessionData.session?.user.id;
  if (!uid) return null;

  const { data, error } = await sb
    .from('profiles')
    .select('id, nickname, role, is_banned, created_at')
    .eq('id', uid)
    .maybeSingle();

  if (error || !data) return null;
  return data as PlayerProfile;
}

export async function updateMyNickname(nickname: string): Promise<PlayerProfile | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const trimmed = nickname.trim().slice(0, 20);
  if (!trimmed) return null;

  const { data, error } = await sb.rpc('ensure_profile', {
    p_nickname: trimmed,
  });
  if (error || !data) return null;
  return data as PlayerProfile;
}

export async function signInAdminWithPassword(
  email: string,
  password: string,
): Promise<{ profile: PlayerProfile | null; error: string | null }> {
  const sb = getSupabase();
  if (!sb) return { profile: null, error: '尚未設定 Supabase 連線資訊' };

  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  if (error) return { profile: null, error: error.message };

  const profile = await fetchMyProfile();
  if (!profile || profile.role !== 'admin') {
    return { profile, error: '此帳號不具備管理員（admin）權限' };
  }
  return { profile, error: null };
}

export async function signOutToAnonymous(): Promise<SessionInfo | null> {
  const sb = getSupabase();
  if (!sb) return null;
  await sb.auth.signOut();
  return ensureAnonymousSession();
}

export async function startRun(
  stageId: string,
  mode: 'stage' | 'endless',
  goalX?: number,
): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return null;

  const { data, error } = await sb.rpc('start_run', {
    p_stage_id: stageId,
    p_mode: mode,
    p_goal_x: goalX ?? null,
  });
  if (error || typeof data !== 'string') return null;
  return data;
}

export async function submitScore(
  payload: SubmitScorePayload,
): Promise<{ accepted: boolean; newBest: boolean; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { accepted: false, newBest: false, error: 'offline' };

  const { data, error } = await sb.rpc('submit_score', {
    p_run_id: payload.runId,
    p_score: Math.max(0, Math.floor(payload.score)),
    p_client_time_sec: Math.max(0, payload.clientTimeSec),
    p_distance: Math.max(0, payload.distance),
    p_kills: Math.max(0, Math.floor(payload.kills)),
    p_max_combo: Math.max(0, Math.floor(payload.maxCombo)),
    p_treasures: Math.max(0, Math.floor(payload.treasures)),
    p_cleared: payload.cleared,
  });

  if (error) {
    return { accepted: false, newBest: false, error: error.message };
  }
  const result = data as { accepted?: boolean; new_best?: boolean } | null;
  return {
    accepted: Boolean(result?.accepted),
    newBest: Boolean(result?.new_best),
  };
}

export async function fetchLeaderboard(stageId: string, limit = 10): Promise<LeaderboardEntry[]> {
  const sb = getSupabase();
  if (!sb) return [];

  const { data, error } = await sb
    .from('high_scores')
    .select(
      'user_id, stage_id, best_score, best_time_ms, kills, max_combo, distance, updated_at, profiles!inner(nickname)',
    )
    .eq('stage_id', stageId)
    .eq('is_flagged', false)
    .order('best_score', { ascending: false })
    .order('updated_at', { ascending: true })
    .limit(limit);

  if (error || !data) return [];

  return data.map((row) => {
    const profileRel = row.profiles as { nickname?: string } | { nickname?: string }[] | null;
    const nickname = Array.isArray(profileRel)
      ? (profileRel[0]?.nickname ?? 'Anonymous')
      : (profileRel?.nickname ?? 'Anonymous');
    return {
      user_id: row.user_id as string,
      stage_id: row.stage_id as string,
      best_score: row.best_score as number,
      best_time_ms: row.best_time_ms as number | null,
      kills: row.kills as number,
      max_combo: row.max_combo as number,
      distance: row.distance as number,
      updated_at: row.updated_at as string,
      nickname,
    };
  });
}

export async function fetchMyBestScore(stageId: string, userId: string): Promise<number | null> {
  const sb = getSupabase();
  if (!sb) return null;

  const { data, error } = await sb
    .from('high_scores')
    .select('best_score')
    .eq('stage_id', stageId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return data.best_score as number;
}

export async function fetchRatingSummaries(): Promise<Record<string, StageRatingSummary>> {
  const sb = getSupabase();
  if (!sb) return {};

  const { data, error } = await sb
    .from('stage_rating_summary')
    .select('stage_id, avg_stars, rating_count');

  if (error || !data) return {};
  const map: Record<string, StageRatingSummary> = {};
  for (const row of data) {
    map[row.stage_id as string] = {
      stage_id: row.stage_id as string,
      avg_stars: Number(row.avg_stars),
      rating_count: Number(row.rating_count),
    };
  }
  return map;
}

export async function fetchStageRatings(stageId: string, limit = 20): Promise<StageRatingEntry[]> {
  const sb = getSupabase();
  if (!sb) return [];

  const { data, error } = await sb
    .from('stage_ratings')
    .select('user_id, stage_id, stars, comment, is_hidden, updated_at, profiles!inner(nickname)')
    .eq('stage_id', stageId)
    .eq('is_hidden', false)
    .order('updated_at', { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return data.map((row) => {
    const profileRel = row.profiles as { nickname?: string } | { nickname?: string }[] | null;
    const nickname = Array.isArray(profileRel)
      ? (profileRel[0]?.nickname ?? 'Anonymous')
      : (profileRel?.nickname ?? 'Anonymous');
    return {
      user_id: row.user_id as string,
      stage_id: row.stage_id as string,
      stars: Number(row.stars),
      comment: String(row.comment ?? ''),
      is_hidden: Boolean(row.is_hidden),
      updated_at: row.updated_at as string,
      nickname,
    };
  });
}

export async function upsertStageRating(
  stageId: string,
  stars: number,
  comment: string,
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: '尚未設定 Supabase 連線資訊' };

  const { error } = await sb.rpc('upsert_stage_rating', {
    p_stage_id: stageId,
    p_stars: Math.min(5, Math.max(1, Math.round(stars))),
    p_comment: comment.trim().slice(0, 300),
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------- Admin API（受 RLS is_admin() 保護） ----------

export async function adminFetchPlayers(): Promise<PlayerProfile[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from('profiles')
    .select('id, nickname, role, is_banned, created_at')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error || !data) return [];
  return data as PlayerProfile[];
}

export async function adminSetPlayerBan(userId: string, isBanned: boolean): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const { error } = await sb
    .from('profiles')
    .update({ is_banned: isBanned, updated_at: new Date().toISOString() })
    .eq('id', userId);
  return !error;
}

export async function adminFetchScores(onlyFlagged = false): Promise<LeaderboardEntry[]> {
  const sb = getSupabase();
  if (!sb) return [];
  let query = sb
    .from('high_scores')
    .select(
      'user_id, stage_id, best_score, best_time_ms, kills, max_combo, distance, is_flagged, flag_reason, updated_at, profiles!inner(nickname)',
    )
    .order('is_flagged', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(200);

  if (onlyFlagged) {
    query = query.eq('is_flagged', true);
  }

  const { data, error } = await query;
  if (error || !data) return [];
  return data.map((row) => {
    const profileRel = row.profiles as { nickname?: string } | { nickname?: string }[] | null;
    const nickname = Array.isArray(profileRel)
      ? (profileRel[0]?.nickname ?? 'Anonymous')
      : (profileRel?.nickname ?? 'Anonymous');
    return {
      user_id: row.user_id as string,
      stage_id: row.stage_id as string,
      best_score: row.best_score as number,
      best_time_ms: row.best_time_ms as number | null,
      kills: row.kills as number,
      max_combo: row.max_combo as number,
      distance: row.distance as number,
      is_flagged: Boolean(row.is_flagged),
      flag_reason: (row.flag_reason as string | null) ?? null,
      updated_at: row.updated_at as string,
      nickname,
    };
  });
}

export async function adminApproveScore(userId: string, stageId: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const { error } = await sb
    .from('high_scores')
    .update({ is_flagged: false, flag_reason: null })
    .eq('user_id', userId)
    .eq('stage_id', stageId);
  return !error;
}

export async function adminDeleteScore(userId: string, stageId: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const { error } = await sb
    .from('high_scores')
    .delete()
    .eq('user_id', userId)
    .eq('stage_id', stageId);
  return !error;
}

export async function adminFetchRatings(): Promise<StageRatingEntry[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from('stage_ratings')
    .select('user_id, stage_id, stars, comment, is_hidden, updated_at, profiles!inner(nickname)')
    .order('updated_at', { ascending: false })
    .limit(200);
  if (error || !data) return [];
  return data.map((row) => {
    const profileRel = row.profiles as { nickname?: string } | { nickname?: string }[] | null;
    const nickname = Array.isArray(profileRel)
      ? (profileRel[0]?.nickname ?? 'Anonymous')
      : (profileRel?.nickname ?? 'Anonymous');
    return {
      user_id: row.user_id as string,
      stage_id: row.stage_id as string,
      stars: Number(row.stars),
      comment: String(row.comment ?? ''),
      is_hidden: Boolean(row.is_hidden),
      updated_at: row.updated_at as string,
      nickname,
    };
  });
}

export async function adminSetRatingHidden(
  userId: string,
  stageId: string,
  isHidden: boolean,
): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const { error } = await sb
    .from('stage_ratings')
    .update({ is_hidden: isHidden, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('stage_id', stageId);
  return !error;
}
