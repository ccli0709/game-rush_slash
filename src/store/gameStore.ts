import { create } from 'zustand';
import { get, set } from 'idb-keyval';
import { ProjectDataSchema, type BgThemeId, type LevelData, type ProjectData } from '../core/index.ts';
import defaultStagesJson from '../data/stages.json';
import defaultChunksJson from '../data/chunks.json';

const IDB_PROJECT_KEY = 'rush-slash-project-v1';
const IDB_HIGHSCORE_KEY = 'rush-slash-endless-highscore-v1';

const DEFAULT_PROJECT: ProjectData = ProjectDataSchema.parse({
  version: 1,
  stages: defaultStagesJson,
  chunks: defaultChunksJson,
});

export type AppScreen = 'menu' | 'playing' | 'editor';
export type PlayMode = 'stage' | 'endless';

export interface PlaySessionConfig {
  mode: PlayMode;
  stageId: string;
  startX?: number;
  returnToEditor?: boolean;
}

interface GameStoreState {
  screen: AppScreen;
  project: ProjectData;
  hydrated: boolean;
  endlessHighScore: number;
  playConfig: PlaySessionConfig;
  lastBgTheme: BgThemeId;
  muted: boolean;

  hydrate: () => Promise<void>;
  startStage: (stageId: string, options?: { startX?: number; returnToEditor?: boolean }) => void;
  startEndless: () => void;
  openEditor: () => void;
  backToMenu: () => void;
  toggleMute: () => void;
  setLastBgTheme: (theme: BgThemeId) => void;
  updateEndlessHighScore: (score: number) => void;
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
  playConfig: {
    mode: 'stage',
    stageId: DEFAULT_PROJECT.stages[0]?.id ?? 'stage-1',
  },
  lastBgTheme: 'night_bamboo',
  muted: false,

  hydrate: async () => {
    if (getState().hydrated) return;
    try {
      const [savedProject, savedHigh] = await Promise.all([
        get<unknown>(IDB_PROJECT_KEY),
        get<number>(IDB_HIGHSCORE_KEY),
      ]);
      const parsed = savedProject ? ProjectDataSchema.safeParse(savedProject) : null;
      setState({
        project: parsed?.success ? parsed.data : DEFAULT_PROJECT,
        endlessHighScore: typeof savedHigh === 'number' ? savedHigh : 0,
        hydrated: true,
      });
    } catch {
      setState({ hydrated: true });
    }
  },

  startStage: (stageId, options) =>
    setState({
      screen: 'playing',
      playConfig: {
        mode: 'stage',
        stageId,
        startX: options?.startX,
        returnToEditor: options?.returnToEditor,
      },
    }),

  startEndless: () =>
    setState({
      screen: 'playing',
      playConfig: {
        mode: 'endless',
        stageId: '',
      },
    }),

  openEditor: () => setState({ screen: 'editor' }),

  backToMenu: () => setState({ screen: 'menu' }),

  toggleMute: () => setState((s) => ({ muted: !s.muted })),

  setLastBgTheme: (lastBgTheme) => setState({ lastBgTheme }),

  updateEndlessHighScore: (score) => {
    if (score > getState().endlessHighScore) {
      setState({ endlessHighScore: score });
      void set(IDB_HIGHSCORE_KEY, score);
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
