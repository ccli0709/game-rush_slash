import { create } from 'zustand';
import { get, set } from 'idb-keyval';
import { ProjectDataSchema, type BgThemeId, type LevelData, type ProjectData } from '../core/index.ts';
import defaultStagesJson from '../data/stages.json';
import defaultChunksJson from '../data/chunks.json';
import {
  ensureAnonymousSession,
  signInAdminWithPassword,
  signInOrLinkOAuth,
  signOutToAnonymous,
  updateMyNickname,
  type OAuthProvider,
} from '../lib/api.ts';
import { buildHashRoute } from '../lib/useHashRoute.ts';

const IDB_PROJECT_KEY = 'rush-slash-project-v1';
const IDB_HIGHSCORE_KEY = 'rush-slash-endless-highscore-v1';
const IDB_STAGE_SCORES_KEY = 'rush-slash-stage-highscores-v1';

const DEFAULT_PROJECT: ProjectData = ProjectDataSchema.parse({
  version: 1,
  stages: defaultStagesJson,
  chunks: defaultChunksJson,
});

export type AppScreen = 'menu' | 'playing' | 'editor' | 'admin';
export type PlayMode = 'stage' | 'endless';

export interface PlaySessionConfig {
  mode: PlayMode;
  stageId: string;
  startX?: number;
  returnToEditor?: boolean;
}

function syncHash(screen: AppScreen, playConfig?: PlaySessionConfig): void {
  if (typeof window === 'undefined') return;
  const nextHash = buildHashRoute(screen, playConfig);
  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash;
  }
}

interface GameStoreState {
  screen: AppScreen;
  project: ProjectData;
  hydrated: boolean;
  endlessHighScore: number;
  stageHighScores: Record<string, number>;
  playConfig: PlaySessionConfig;
  lastBgTheme: BgThemeId;
  muted: boolean;

  // 雲端身分狀態
  authReady: boolean;
  userId: string | null;
  nickname: string;
  isAdmin: boolean;
  isBanned: boolean;
  isAnonymous: boolean;
  authProvider: string;
  authEmail: string | null;

  hydrate: () => Promise<void>;
  initAuth: () => Promise<void>;
  setNickname: (nickname: string) => Promise<boolean>;
  signInWithProvider: (provider: OAuthProvider, mode?: 'auto' | 'signin') => Promise<{ ok: boolean; error: string | null }>;
  signInAdmin: (email: string, password: string) => Promise<{ ok: boolean; error: string | null }>;
  signOutAdmin: () => Promise<void>;
  applyRouteState: (screen: AppScreen, playConfig?: Partial<PlaySessionConfig>) => void;

  startStage: (stageId: string, options?: { startX?: number; returnToEditor?: boolean }) => void;
  startEndless: () => void;
  openEditor: () => void;
  openAdmin: () => void;
  backToMenu: () => void;
  toggleMute: () => void;
  setLastBgTheme: (theme: BgThemeId) => void;
  updateEndlessHighScore: (score: number) => void;
  updateStageHighScore: (stageId: string, score: number) => void;
  saveProject: (next: ProjectData) => Promise<void>;
  upsertLevel: (level: LevelData) => Promise<void>;
  deleteLevel: (id: string, mode: 'stage' | 'chunk') => Promise<void>;
  resetToDefaults: () => Promise<void>;
}

export const useGameStore = create<GameStoreState>((setState, getState) => ({
  screen: 'menu',
  project: DEFAULT_PROJECT,
  hydrated: false,
  endlessHighScore: 0,
  stageHighScores: {},
  playConfig: {
    mode: 'stage',
    stageId: DEFAULT_PROJECT.stages[0]?.id ?? 'stage-1',
  },
  lastBgTheme: 'night_bamboo',
  muted: false,

  authReady: false,
  userId: null,
  nickname: 'Anonymous',
  isAdmin: false,
  isBanned: false,
  isAnonymous: true,
  authProvider: 'anonymous',
  authEmail: null,

  hydrate: async () => {
    if (getState().hydrated) return;
    try {
      const [savedProject, savedHigh, savedStageScores] = await Promise.all([
        get<unknown>(IDB_PROJECT_KEY),
        get<number>(IDB_HIGHSCORE_KEY),
        get<Record<string, number>>(IDB_STAGE_SCORES_KEY),
      ]);
      const parsed = savedProject ? ProjectDataSchema.safeParse(savedProject) : null;
      setState({
        project: parsed?.success ? parsed.data : DEFAULT_PROJECT,
        endlessHighScore: typeof savedHigh === 'number' ? savedHigh : 0,
        stageHighScores:
          savedStageScores && typeof savedStageScores === 'object' ? savedStageScores : {},
        hydrated: true,
      });
    } catch {
      setState({ hydrated: true });
    }
    void getState().initAuth();
  },

  initAuth: async () => {
    try {
      const session = await ensureAnonymousSession();
      if (session) {
        setState({
          authReady: true,
          userId: session.profile.id,
          nickname: session.profile.nickname,
          isAdmin: session.profile.role === 'admin' && !session.profile.is_banned,
          isBanned: session.profile.is_banned,
          isAnonymous: session.isAnonymous,
          authProvider: session.provider,
          authEmail: session.email,
        });
      } else {
        setState({ authReady: true });
      }
    } catch {
      setState({ authReady: true });
    }
  },

  signInWithProvider: async (provider, mode = 'auto') => {
    return signInOrLinkOAuth(provider, mode);
  },

  setNickname: async (nickname) => {
    const clean = nickname.trim().slice(0, 20);
    if (!clean) return false;
    setState({ nickname: clean });
    const profile = await updateMyNickname(clean);
    if (profile) {
      setState({
        nickname: profile.nickname,
        isAdmin: profile.role === 'admin' && !profile.is_banned,
        isBanned: profile.is_banned,
      });
      return true;
    }
    return false;
  },

  signInAdmin: async (email, password) => {
    const { profile, error } = await signInAdminWithPassword(email, password);
    if (profile) {
      setState({
        userId: profile.id,
        nickname: profile.nickname,
        isAdmin: profile.role === 'admin' && !profile.is_banned,
        isBanned: profile.is_banned,
        isAnonymous: false,
        authProvider: 'email',
        authEmail: email.trim(),
        authReady: true,
      });
    }
    if (error || !profile || profile.role !== 'admin') {
      return { ok: false, error: error ?? '此帳號沒有管理員權限' };
    }
    return { ok: true, error: null };
  },

  signOutAdmin: async () => {
    const session = await signOutToAnonymous();
    if (session) {
      setState({
        userId: session.profile.id,
        nickname: session.profile.nickname,
        isAdmin: session.profile.role === 'admin' && !session.profile.is_banned,
        isBanned: session.profile.is_banned,
        isAnonymous: session.isAnonymous,
        authProvider: session.provider,
        authEmail: session.email,
      });
    } else {
      setState({
        userId: null,
        nickname: 'Anonymous',
        isAdmin: false,
        isBanned: false,
        isAnonymous: true,
        authProvider: 'anonymous',
        authEmail: null,
      });
    }
  },

  applyRouteState: (screen, playConfig) => {
    if (screen === 'playing' && playConfig?.mode) {
      const fallbackStageId = getState().project.stages[0]?.id ?? 'stage-1';
      setState({
        screen: 'playing',
        playConfig: {
          mode: playConfig.mode,
          stageId:
            playConfig.mode === 'endless' ? '' : (playConfig.stageId ?? fallbackStageId),
        },
      });
      return;
    }
    setState({ screen });
  },

  startStage: (stageId, options) => {
    const nextConfig: PlaySessionConfig = {
      mode: 'stage',
      stageId,
      startX: options?.startX,
      returnToEditor: options?.returnToEditor,
    };
    setState({ screen: 'playing', playConfig: nextConfig });
    if (!options?.returnToEditor) {
      syncHash('playing', nextConfig);
    }
  },

  startEndless: () => {
    const nextConfig: PlaySessionConfig = { mode: 'endless', stageId: '' };
    setState({ screen: 'playing', playConfig: nextConfig });
    syncHash('playing', nextConfig);
  },

  openEditor: () => {
    setState({ screen: 'editor' });
    syncHash('editor');
  },

  openAdmin: () => {
    setState({ screen: 'admin' });
    syncHash('admin');
  },

  backToMenu: () => {
    setState({ screen: 'menu' });
    syncHash('menu');
  },

  toggleMute: () => setState((s) => ({ muted: !s.muted })),

  setLastBgTheme: (lastBgTheme) => setState({ lastBgTheme }),

  updateEndlessHighScore: (score) => {
    if (score > getState().endlessHighScore) {
      setState({ endlessHighScore: score });
      void set(IDB_HIGHSCORE_KEY, score);
    }
  },

  updateStageHighScore: (stageId, score) => {
    const current = getState().stageHighScores;
    if (score > (current[stageId] ?? 0)) {
      const next = { ...current, [stageId]: score };
      setState({ stageHighScores: next });
      void set(IDB_STAGE_SCORES_KEY, next);
    }
  },

  saveProject: async (next) => {
    const validated = ProjectDataSchema.parse(next);
    setState({ project: validated });
    await set(IDB_PROJECT_KEY, validated);
  },

  upsertLevel: async (level) => {
    const current = getState().project;
    const listKey = level.mode === 'stage' ? 'stages' : 'chunks';
    const existing = current[listKey];
    const idx = existing.findIndex((item) => item.id === level.id);
    const updatedList =
      idx >= 0 ? existing.map((item, i) => (i === idx ? level : item)) : [...existing, level];
    await getState().saveProject({
      ...current,
      [listKey]: updatedList,
    });
  },

  deleteLevel: async (id, mode) => {
    const current = getState().project;
    const listKey = mode === 'stage' ? 'stages' : 'chunks';
    await getState().saveProject({
      ...current,
      [listKey]: current[listKey].filter((item) => item.id !== id),
    });
  },

  resetToDefaults: async () => {
    await getState().saveProject(DEFAULT_PROJECT);
  },
}));
