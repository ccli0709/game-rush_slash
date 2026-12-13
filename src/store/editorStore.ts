import { create } from 'zustand';
import { temporal } from 'zundo';
import {
  GRID_SIZE,
  LevelSchema,
  type EnemyKind,
  type HazardKind,
  type LevelData,
  type PlatformType,
  type TreasureKind,
} from '../core/index.ts';

export type EditorTool =
  | 'select'
  | 'erase'
  | 'platform_solid'
  | 'platform_oneway'
  | 'spike'
  | 'poison'
  | 'volcano'
  | 'enemy_walker'
  | 'enemy_flyer'
  | 'enemy_charger'
  | 'enemy_turret'
  | 'enemy_boss_shogun'
  | 'enemy_boss_oni'
  | 'treasure_weapon_core'
  | 'treasure_ultimate_core'
  | 'treasure_heal'
  | 'treasure_gem'
  | 'set_goal';

export type SelectedEntityRef =
  | { category: 'platform'; id: string }
  | { category: 'enemy'; id: string }
  | { category: 'treasure'; id: string }
  | { category: 'hazard'; id: string }
  | null;

interface EditorStoreState {
  draft: LevelData;
  tool: EditorTool;
  selected: SelectedEntityRef;
  snapToGrid: boolean;
  showGhostArc: boolean;
  cameraX: number;
  cameraY: number;
  zoom: number;
  dirty: boolean;

  loadLevel: (level: LevelData) => void;
  createBlankLevel: (mode: 'stage' | 'chunk') => void;
  setTool: (tool: EditorTool) => void;
  setSelected: (selected: SelectedEntityRef) => void;
  toggleSnap: () => void;
  toggleGhostArc: () => void;
  setCamera: (x: number, y: number, zoom?: number) => void;
  markSaved: () => void;

  updateDraftMeta: (patch: Partial<LevelData>) => void;
  addPlatform: (x: number, y: number, width: number, height: number, type: PlatformType) => void;
  addHazard: (x: number, y: number, width: number, kind?: HazardKind) => void;
  addEnemy: (kind: EnemyKind, x: number, y: number) => void;
  addTreasure: (kind: TreasureKind, x: number, y: number) => void;
  updateSelectedEntity: (patch: Record<string, unknown>) => void;
  deleteEntity: (ref: NonNullable<SelectedEntityRef>) => void;
}

function makeDefaultStage(): LevelData {
  return LevelSchema.parse({
    id: `stage-${Date.now()}`,
    name: '新自訂關卡',
    mode: 'stage',
    goalX: 2400,
    spawnY: 380,
    platforms: [{ id: 'p-start', x: 0, y: 448, width: 640, height: 48, type: 'solid' }],
  });
}

function makeDefaultChunk(): LevelData {
  return LevelSchema.parse({
    id: `chunk-${Date.now()}`,
    name: '新無限片段',
    mode: 'chunk',
    spawnY: 380,
    chunkMeta: { width: 800, entryY: 448, exitY: 448, difficulty: 1 },
    platforms: [{ id: 'p-start', x: 0, y: 448, width: 800, height: 48, type: 'solid' }],
  });
}

export function snapValue(v: number, enabled: boolean): number {
  return enabled ? Math.round(v / GRID_SIZE) * GRID_SIZE : Math.round(v);
}

export const useEditorStore = create<EditorStoreState>()(
  temporal(
    (setState) => ({
      draft: makeDefaultStage(),
      tool: 'select',
      selected: null,
      snapToGrid: true,
      showGhostArc: true,
      cameraX: -40,
      cameraY: -40,
      zoom: 0.9,
      dirty: false,

      loadLevel: (level) =>
        setState({
          draft: structuredClone(level),
          selected: null,
          cameraX: -40,
          cameraY: -40,
          dirty: false,
        }),

      createBlankLevel: (mode) =>
        setState({
          draft: mode === 'stage' ? makeDefaultStage() : makeDefaultChunk(),
          selected: null,
          cameraX: -40,
          cameraY: -40,
          dirty: true,
        }),

      setTool: (tool) => setState({ tool }),
      setSelected: (selected) => setState({ selected }),
      toggleSnap: () => setState((s) => ({ snapToGrid: !s.snapToGrid })),
      toggleGhostArc: () => setState((s) => ({ showGhostArc: !s.showGhostArc })),
      setCamera: (cameraX, cameraY, zoom) =>
        setState((s) => ({
          cameraX,
          cameraY,
          zoom: zoom ?? s.zoom,
        })),
      markSaved: () => setState({ dirty: false }),

      updateDraftMeta: (patch) =>
        setState((s) => ({
          draft: { ...s.draft, ...patch },
          dirty: true,
        })),

      addPlatform: (x, y, width, height, type) =>
        setState((s) => {
          const id = `p-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          return {
            draft: {
              ...s.draft,
              platforms: [
                ...s.draft.platforms,
                { id, x, y, width: Math.max(16, width), height: Math.max(16, height), type },
              ],
            },
            selected: { category: 'platform', id },
            dirty: true,
          };
        }),

      addHazard: (x, y, width, kind = 'spike') =>
        setState((s) => {
          const id = `h-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          return {
            draft: {
              ...s.draft,
              hazards: [
                ...s.draft.hazards,
                { id, kind, x, y, width: Math.max(16, width) },
              ],
            },
            selected: { category: 'hazard', id },
            dirty: true,
          };
        }),

      addEnemy: (kind, x, y) =>
        setState((s) => {
          const id = `e-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          const defaultHp =
            kind === 'boss_oni'
              ? 160
              : kind === 'boss_shogun'
                ? 120
                : kind === 'turret'
                  ? 24
                  : 14;
          return {
            draft: {
              ...s.draft,
              enemies: [
                ...s.draft.enemies,
                { id, kind, x, y, hp: defaultHp, patrolRange: kind === 'walker' ? 96 : 0 },
              ],
            },
            selected: { category: 'enemy', id },
            dirty: true,
          };
        }),

      addTreasure: (kind, x, y) =>
        setState((s) => {
          const id = `t-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          return {
            draft: {
              ...s.draft,
              treasures: [...s.draft.treasures, { id, kind, x, y }],
            },
            selected: { category: 'treasure', id },
            dirty: true,
          };
        }),

      updateSelectedEntity: (patch) =>
        setState((s) => {
          if (!s.selected) return s;
          const { category, id } = s.selected;
          if (category === 'platform') {
            return {
              dirty: true,
              draft: {
                ...s.draft,
                platforms: s.draft.platforms.map((p) => (p.id === id ? { ...p, ...patch } : p)),
              },
            };
          }
          if (category === 'enemy') {
            return {
              dirty: true,
              draft: {
                ...s.draft,
                enemies: s.draft.enemies.map((e) => (e.id === id ? { ...e, ...patch } : e)),
              },
            };
          }
          if (category === 'treasure') {
            return {
              dirty: true,
              draft: {
                ...s.draft,
                treasures: s.draft.treasures.map((t) => (t.id === id ? { ...t, ...patch } : t)),
              },
            };
          }
          return {
            dirty: true,
            draft: {
              ...s.draft,
              hazards: s.draft.hazards.map((h) => (h.id === id ? { ...h, ...patch } : h)),
            },
          };
        }),

      deleteEntity: (ref) =>
        setState((s) => {
          const clearSelection =
            s.selected?.category === ref.category && s.selected.id === ref.id ? null : s.selected;
          if (ref.category === 'platform') {
            return {
              selected: clearSelection,
              dirty: true,
              draft: { ...s.draft, platforms: s.draft.platforms.filter((p) => p.id !== ref.id) },
            };
          }
          if (ref.category === 'enemy') {
            return {
              selected: clearSelection,
              dirty: true,
              draft: { ...s.draft, enemies: s.draft.enemies.filter((e) => e.id !== ref.id) },
            };
          }
          if (ref.category === 'treasure') {
            return {
              selected: clearSelection,
              dirty: true,
              draft: { ...s.draft, treasures: s.draft.treasures.filter((t) => t.id !== ref.id) },
            };
          }
          return {
            selected: clearSelection,
            dirty: true,
            draft: { ...s.draft, hazards: s.draft.hazards.filter((h) => h.id !== ref.id) },
          };
        }),
    }),
    {
      limit: 50,
      partialize: (state) => ({ draft: state.draft }),
    },
  ),
);
