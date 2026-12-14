import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import {
  ArrowLeft,
  Download,
  Eraser,
  Flag,
  FolderPlus,
  Grid,
  HardDriveUpload,
  Image as ImageIcon,
  MousePointer,
  Play,
  Redo2,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { BG_THEMES, LevelSchema, type BgThemeId } from '../core/index.ts';
import { useEditorStore, type EditorTool } from '../store/editorStore.ts';
import { useGameStore } from '../store/gameStore.ts';
import { EditorCanvas } from './EditorCanvas.tsx';
import { devSaveData, downloadJson, parseImportedJsonFile } from './io.ts';
import { TextureManagerModal } from './TextureManagerModal.tsx';

const TOOL_GROUPS: Array<{
  title: string;
  accent?: string;
  items: Array<{ id: EditorTool; label: string }>;
  emptyText?: string;
}> = [
  {
    title: '基礎',
    items: [
      { id: 'select', label: '選取 / 移動' },
      { id: 'erase', label: '橡皮擦' },
      { id: 'set_goal', label: '設定終點 / 寬度' },
    ],
  },
  {
    title: '平台',
    accent: '#94a3b8',
    items: [
      { id: 'platform_solid', label: '實心平台 (拖曳)' },
      { id: 'platform_oneway', label: '單向平台 (拖曳)' },
    ],
  },
  {
    title: '障礙物',
    accent: '#f97316',
    items: [
      { id: 'spike', label: '尖刺 (拖曳)' },
      { id: 'poison', label: '毒池 (拖曳)' },
      { id: 'volcano', label: '火山 (拖曳)' },
    ],
  },
  {
    title: '敵人',
    accent: '#f87171',
    items: [
      { id: 'enemy_walker', label: '巡邏兵 Walker' },
      { id: 'enemy_flyer', label: '浮空機 Flyer' },
      { id: 'enemy_charger', label: '衝鋒體 Charger' },
      { id: 'enemy_turret', label: '砲台 Turret' },
    ],
  },
  {
    title: 'BOSS',
    accent: '#c084fc',
    items: [
      { id: 'enemy_boss_shogun', label: '鬼將軍 Shogun' },
      { id: 'enemy_boss_oni', label: '紅蓮妖鬼 Oni' },
    ],
  },
  {
    title: '道具',
    accent: '#4ade80',
    items: [
      { id: 'treasure_weapon_core', label: '武器核心' },
      { id: 'treasure_ultimate_core', label: '奧義核心' },
      { id: 'treasure_heal', label: '補血核心' },
      { id: 'treasure_gem', label: '分數寶石' },
    ],
  },
];

export default function EditorView() {
  const project = useGameStore((s) => s.project);
  const upsertLevel = useGameStore((s) => s.upsertLevel);
  const deleteLevel = useGameStore((s) => s.deleteLevel);
  const saveProject = useGameStore((s) => s.saveProject);
  const startStage = useGameStore((s) => s.startStage);
  const backToMenu = useGameStore((s) => s.backToMenu);
  const isAdmin = useGameStore((s) => s.isAdmin);
  const canEdit = import.meta.env.DEV || isAdmin;

  const draft = useEditorStore((s) => s.draft);
  const tool = useEditorStore((s) => s.tool);
  const selected = useEditorStore((s) => s.selected);
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const showGhostArc = useEditorStore((s) => s.showGhostArc);
  const cameraX = useEditorStore((s) => s.cameraX);
  const zoom = useEditorStore((s) => s.zoom);
  const dirty = useEditorStore((s) => s.dirty);

  const loadLevel = useEditorStore((s) => s.loadLevel);
  const createBlankLevel = useEditorStore((s) => s.createBlankLevel);
  const setTool = useEditorStore((s) => s.setTool);
  const toggleSnap = useEditorStore((s) => s.toggleSnap);
  const toggleGhostArc = useEditorStore((s) => s.toggleGhostArc);
  const markSaved = useEditorStore((s) => s.markSaved);
  const updateDraftMeta = useEditorStore((s) => s.updateDraftMeta);
  const updateSelectedEntity = useEditorStore((s) => s.updateSelectedEntity);
  const deleteEntity = useEditorStore((s) => s.deleteEntity);

  const undo = useStore(useEditorStore.temporal, (s) => s.undo);
  const redo = useStore(useEditorStore.temporal, (s) => s.redo);
  const canUndo = useStore(useEditorStore.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useEditorStore.temporal, (s) => s.futureStates.length > 0);

  const [cursorWorld, setCursorWorld] = useState({ x: 0, y: 0 });
  const [showTextureManager, setShowTextureManager] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const initializedRef = useRef(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  // 初次開啟若草稿不在目前專案內，載入第一張關卡
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const exists =
      project.stages.some((s) => s.id === draft.id) ||
      project.chunks.some((c) => c.id === draft.id);
    if (!exists && project.stages[0]) {
      loadLevel(project.stages[0]);
    }
  }, [project, draft.id, loadLevel]);

  // 快捷鍵：Undo/Redo 與 Delete
  useEffect(() => {
    if (!canEdit) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        e.preventDefault();
        deleteEntity(selected);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canEdit, undo, redo, selected, deleteEntity]);

  const handleSaveToIdb = async (): Promise<boolean> => {
    if (!canEdit) {
      showToast('目前為唯讀展示模式，僅管理員可修改');
      return false;
    }
    const parsed = LevelSchema.safeParse(draft);
    if (!parsed.success) {
      showToast(`儲存失敗：${parsed.error.issues[0]?.message ?? '格式錯誤'}`);
      return false;
    }
    await upsertLevel(parsed.data);
    markSaved();
    showToast('已儲存至瀏覽器 IndexedDB');
    return true;
  };

  const handlePlaytest = async (fromCameraCenter: boolean) => {
    if (canEdit) {
      const ok = await handleSaveToIdb();
      if (!ok) return;
    }
    if (draft.mode === 'chunk') {
      showToast('Chunk 片段僅供無限模式拼接，可切換為 Stage 進行單關試玩');
      return;
    }
    const startX = fromCameraCenter ? Math.max(64, Math.round(cameraX + 360 / zoom)) : 64;
    startStage(draft.id, { startX, returnToEditor: true });
  };

  const handleDevWrite = async () => {
    const ok = await handleSaveToIdb();
    if (!ok) return;
    const latest = useGameStore.getState().project;
    const res1 = await devSaveData('stages.json', latest.stages);
    const res2 = await devSaveData('chunks.json', latest.chunks);
    showToast(res1.ok && res2.ok ? '已直寫 src/data/stages.json & chunks.json' : res1.message);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await parseImportedJsonFile(file);
    if (res.kind === 'error') {
      showToast(res.message);
      return;
    }
    if (res.kind === 'level') {
      loadLevel(res.data);
      await upsertLevel(res.data);
      showToast(`已匯入關卡：${res.data.name}`);
      return;
    }
    await saveProject(res.data);
    if (res.data.stages[0]) loadLevel(res.data.stages[0]);
    showToast(`已匯入整份專案（${res.data.stages.length} 關 / ${res.data.chunks.length} 片段）`);
  };

  const selectedObj = (() => {
    if (!selected) return null;
    if (selected.category === 'platform') return draft.platforms.find((p) => p.id === selected.id) ?? null;
    if (selected.category === 'enemy') return draft.enemies.find((e) => e.id === selected.id) ?? null;
    if (selected.category === 'treasure') return draft.treasures.find((t) => t.id === selected.id) ?? null;
    return draft.hazards.find((h) => h.id === selected.id) ?? null;
  })();

  const allLevels = [...project.stages, ...project.chunks];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        background: '#090d16',
        color: '#e2e8f0',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      {/* 頂部工具列 */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '8px 14px',
          background: '#0f172a',
          borderBottom: '1px solid #1e293b',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" onClick={backToMenu} style={btnStyle}>
            <ArrowLeft size={16} /> 選單
          </button>

          <select
            value={draft.id}
            onChange={(e) => {
              const target = allLevels.find((l) => l.id === e.target.value);
              if (target) loadLevel(target);
            }}
            style={inputStyle}
          >
            <optgroup label="完整關卡 (Stage)">
              {project.stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="無限片段 (Chunk)">
              {project.chunks.map((c) => (
                <option key={c.id} value={c.id}>
                  [Chunk] {c.name}
                </option>
              ))}
            </optgroup>
          </select>

          <button
            type="button"
            disabled={!canEdit}
            onClick={() => createBlankLevel('stage')}
            style={{ ...btnStyle, opacity: canEdit ? 1 : 0.45 }}
            title={canEdit ? '新增 Stage' : '唯讀展示模式'}
          >
            <FolderPlus size={15} /> +關卡
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => createBlankLevel('chunk')}
            style={{ ...btnStyle, opacity: canEdit ? 1 : 0.45 }}
            title={canEdit ? '新增 Chunk' : '唯讀展示模式'}
          >
            <FolderPlus size={15} /> +Chunk
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button type="button" disabled={!canEdit || !canUndo} onClick={() => undo()} style={btnStyle} title="復原 (Ctrl+Z)">
            <Undo2 size={15} />
          </button>
          <button type="button" disabled={!canEdit || !canRedo} onClick={() => redo()} style={btnStyle} title="重做 (Ctrl+Y)">
            <Redo2 size={15} />
          </button>

          <button
            type="button"
            onClick={toggleSnap}
            style={{ ...btnStyle, borderColor: snapToGrid ? '#00f0ff' : '#334155', color: snapToGrid ? '#00f0ff' : '#94a3b8' }}
          >
            <Grid size={15} /> 吸附
          </button>
          <button
            type="button"
            onClick={toggleGhostArc}
            style={{ ...btnStyle, borderColor: showGhostArc ? '#facc15' : '#334155', color: showGhostArc ? '#facc15' : '#94a3b8' }}
          >
            <Sparkles size={15} /> 拋物線
          </button>

          <button
            type="button"
            onClick={() => setShowTextureManager(true)}
            style={{ ...btnStyle, borderColor: '#22d3ee', color: '#67e8f9' }}
            title="管理 SFC 影子傳說風預設貼圖與自訂貼圖覆寫"
          >
            <ImageIcon size={15} /> 貼圖管理
          </button>

          <button
            type="button"
            disabled={!canEdit}
            onClick={() => void handleSaveToIdb()}
            style={{ ...btnStyle, borderColor: dirty && canEdit ? '#facc15' : '#334155', opacity: canEdit ? 1 : 0.45 }}
          >
            <Save size={15} /> {canEdit ? (dirty ? '儲存*' : '已存') : '唯讀'}
          </button>
          <button type="button" onClick={() => downloadJson(`${draft.id}.json`, draft)} style={btnStyle} title="匯出目前關卡 JSON">
            <Download size={15} /> 匯出
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => fileInputRef.current?.click()}
            style={{ ...btnStyle, opacity: canEdit ? 1 : 0.45 }}
            title={canEdit ? '匯入 JSON' : '唯讀展示模式'}
          >
            <Upload size={15} /> 匯入
          </button>
          <input ref={fileInputRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={handleImportFile} />

          {import.meta.env.DEV && (
            <button type="button" onClick={() => void handleDevWrite()} style={{ ...btnStyle, borderColor: '#a855f7', color: '#e9d5ff' }}>
              <HardDriveUpload size={15} /> Dev直寫
            </button>
          )}

          {draft.mode === 'stage' && (
            <>
              <button
                type="button"
                onClick={() => void handlePlaytest(false)}
                style={{ ...btnStyle, background: '#00f0ff', color: '#090d16', fontWeight: 700, border: 'none' }}
              >
                <Play size={15} /> 起點試玩
              </button>
              <button
                type="button"
                onClick={() => void handlePlaytest(true)}
                style={{ ...btnStyle, background: '#38bdf8', color: '#090d16', fontWeight: 700, border: 'none' }}
              >
                <Play size={15} /> 畫面處試玩
              </button>
            </>
          )}
        </div>
      </header>

      {/* 唯讀展示提示橫幅（Production 非 Admin） */}
      {!canEdit && (
        <div
          style={{
            padding: '6px 14px',
            background: 'rgba(113, 63, 18, 0.38)',
            borderBottom: '1px solid rgba(250, 204, 21, 0.35)',
            color: '#fde047',
            fontSize: 12,
            fontWeight: 700,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>展示模式（唯讀）— 可瀏覽真實關卡結構、檢視屬性、切換拋物線輔助線與試玩；僅管理員可修改。</span>
        </div>
      )}

      {/* 主體三欄 */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        {/* 左側工具箱 */}
        <aside
          style={{
            width: 176,
            background: '#0f172a',
            borderRight: '1px solid #1e293b',
            padding: 10,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            opacity: canEdit ? 1 : 0.5,
            pointerEvents: canEdit ? 'auto' : 'none',
          }}
        >
          {TOOL_GROUPS.map((group, idx) => (
            <div
              key={group.title}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                marginTop: idx === 0 ? 0 : 8,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: 0.6,
                  color: group.accent ?? '#94a3b8',
                  padding: '2px 4px',
                  borderBottom: '1px solid #1e293b',
                }}
              >
                {group.title}
              </div>
              {group.items.length > 0 ? (
                group.items.map((item) => {
                  const active = tool === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTool(item.id)}
                      style={{
                        textAlign: 'left',
                        padding: '7px 10px',
                        borderRadius: 7,
                        border: active ? '1px solid #00f0ff' : '1px solid #1e293b',
                        background: active ? 'rgba(0, 240, 255, 0.14)' : '#111827',
                        color: active ? '#00f0ff' : '#cbd5e1',
                        fontSize: 12,
                        fontWeight: active ? 700 : 500,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      {item.id === 'select' && <MousePointer size={13} />}
                      {item.id === 'erase' && <Eraser size={13} />}
                      {item.id === 'set_goal' && <Flag size={13} />}
                      <span>{item.label}</span>
                    </button>
                  );
                })
              ) : (
                <div
                  style={{
                    fontSize: 11,
                    color: '#475569',
                    padding: '6px 10px',
                    borderRadius: 7,
                    border: '1px dashed #1e293b',
                  }}
                >
                  {group.emptyText ?? '尚無項目'}
                </div>
              )}
            </div>
          ))}
          <div style={{ marginTop: 'auto', paddingTop: 10, fontSize: 11, color: '#64748b', lineHeight: 1.5 }}>
            <div>WASD：平移地圖</div>
            <div>中鍵 / Space+左鍵：平移</div>
            <div>滾輪：縮放 ({Math.round(zoom * 100)}%)</div>
            <div>游標：({cursorWorld.x}, {cursorWorld.y})</div>
          </div>
        </aside>

        {/* 中央畫布 */}
        <EditorCanvas
          readOnly={!canEdit}
          disableKeyboardPan={showTextureManager}
          onCursorWorldChange={(x, y) => setCursorWorld({ x, y })}
        />

        {/* 右側屬性檢視器 */}
        <aside
          style={{
            width: 240,
            background: '#0f172a',
            borderLeft: '1px solid #1e293b',
            padding: 12,
            overflowY: 'auto',
            fontSize: 12,
            pointerEvents: canEdit ? 'auto' : 'none',
            opacity: canEdit ? 1 : 0.75,
          }}
        >
          <h4 style={{ margin: '0 0 10px', color: '#38bdf8' }}>關卡屬性</h4>
          <label style={labelStyle}>
            名稱
            <input
              type="text"
              value={draft.name}
              onChange={(e) => updateDraftMeta({ name: e.target.value })}
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            背景主題
            <select
              value={draft.theme.bgTheme ?? 'night_bamboo'}
              onChange={(e) =>
                updateDraftMeta({
                  theme: { ...draft.theme, bgTheme: e.target.value as BgThemeId },
                })
              }
              style={inputStyle}
            >
              {BG_THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label style={labelStyle}>
            起點 Y (spawnY)
            <input
              type="number"
              value={draft.spawnY}
              onChange={(e) => updateDraftMeta({ spawnY: Number(e.target.value) || 0 })}
              style={inputStyle}
            />
          </label>

          {draft.mode === 'stage' ? (
            <>
              <label style={labelStyle}>
                終點 X (goalX)
                <input
                  type="number"
                  value={draft.goalX ?? 2400}
                  onChange={(e) =>
                    updateDraftMeta({ goalX: Math.max(320, Number(e.target.value) || 320) })
                  }
                  style={inputStyle}
                />
              </label>
              <label style={labelStyle}>
                關卡難度 (1~5)
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={draft.difficulty ?? 1}
                  onChange={(e) =>
                    updateDraftMeta({
                      difficulty: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                    })
                  }
                  style={inputStyle}
                />
              </label>
            </>
          ) : (
            draft.chunkMeta && (
              <>
                <label style={labelStyle}>
                  片段寬度 (width)
                  <input
                    type="number"
                    value={draft.chunkMeta.width}
                    onChange={(e) =>
                      updateDraftMeta({
                        chunkMeta: { ...draft.chunkMeta!, width: Math.max(320, Number(e.target.value) || 320) },
                      })
                    }
                    style={inputStyle}
                  />
                </label>
                <label style={labelStyle}>
                  入口高度 (entryY)
                  <input
                    type="number"
                    value={draft.chunkMeta.entryY}
                    onChange={(e) =>
                      updateDraftMeta({
                        chunkMeta: { ...draft.chunkMeta!, entryY: Number(e.target.value) || 0 },
                      })
                    }
                    style={inputStyle}
                  />
                </label>
                <label style={labelStyle}>
                  出口高度 (exitY)
                  <input
                    type="number"
                    value={draft.chunkMeta.exitY}
                    onChange={(e) =>
                      updateDraftMeta({
                        chunkMeta: { ...draft.chunkMeta!, exitY: Number(e.target.value) || 0 },
                      })
                    }
                    style={inputStyle}
                  />
                </label>
                <label style={labelStyle}>
                  難度 (1~5)
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={draft.chunkMeta.difficulty}
                    onChange={(e) =>
                      updateDraftMeta({
                        chunkMeta: {
                          ...draft.chunkMeta!,
                          difficulty: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                        },
                      })
                    }
                    style={inputStyle}
                  />
                </label>
              </>
            )
          )}

          <button
            type="button"
            onClick={async () => {
              await deleteLevel(draft.id, draft.mode);
              const next = useGameStore.getState().project.stages[0];
              if (next) loadLevel(next);
              showToast('已刪除此地圖');
            }}
            style={{ ...btnStyle, marginTop: 8, width: '100%', justifyContent: 'center', color: '#f87171', borderColor: '#7f1d1d' }}
          >
            <Trash2 size={14} /> 刪除此關卡/片段
          </button>

          <hr style={{ border: 'none', borderTop: '1px solid #1e293b', margin: '16px 0' }} />

          <h4 style={{ margin: '0 0 10px', color: '#facc15' }}>選取物件</h4>
          {selected && selectedObj ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ color: '#94a3b8' }}>類型：{selected.category}</div>
              <label style={labelStyle}>
                X
                <input
                  type="number"
                  value={selectedObj.x}
                  onChange={(e) => updateSelectedEntity({ x: Number(e.target.value) || 0 })}
                  style={inputStyle}
                />
              </label>
              <label style={labelStyle}>
                Y
                <input
                  type="number"
                  value={selectedObj.y}
                  onChange={(e) => updateSelectedEntity({ y: Number(e.target.value) || 0 })}
                  style={inputStyle}
                />
              </label>
              {'width' in selectedObj && (
                <label style={labelStyle}>
                  寬度 (width)
                  <input
                    type="number"
                    min={16}
                    value={selectedObj.width}
                    onChange={(e) => updateSelectedEntity({ width: Math.max(16, Number(e.target.value) || 16) })}
                    style={inputStyle}
                  />
                </label>
              )}
              {'height' in selectedObj && (
                <label style={labelStyle}>
                  高度 (height)
                  <input
                    type="number"
                    min={16}
                    value={selectedObj.height}
                    onChange={(e) => updateSelectedEntity({ height: Math.max(16, Number(e.target.value) || 16) })}
                    style={inputStyle}
                  />
                </label>
              )}
              {'hp' in selectedObj && (
                <label style={labelStyle}>
                  生命值 (HP)
                  <input
                    type="number"
                    min={1}
                    value={selectedObj.hp}
                    onChange={(e) => updateSelectedEntity({ hp: Math.max(1, Number(e.target.value) || 1) })}
                    style={inputStyle}
                  />
                </label>
              )}
              {'patrolRange' in selectedObj && (
                <label style={labelStyle}>
                  巡邏半徑 (patrolRange)
                  <input
                    type="number"
                    min={0}
                    value={selectedObj.patrolRange}
                    onChange={(e) => updateSelectedEntity({ patrolRange: Math.max(0, Number(e.target.value) || 0) })}
                    style={inputStyle}
                  />
                </label>
              )}
              <button
                type="button"
                onClick={() => deleteEntity(selected)}
                style={{ ...btnStyle, justifyContent: 'center', color: '#f87171', borderColor: '#7f1d1d' }}
              >
                <Trash2 size={14} /> 刪除物件 (Del)
              </button>
            </div>
          ) : (
            <div style={{ color: '#64748b' }}>使用「選取 / 移動」工具點擊畫布上的物件即可編輯。</div>
          )}
        </aside>
      </div>

      {showTextureManager && (
        <TextureManagerModal
          initialTextures={project.textures}
          initialEnemyStats={project.enemyStats}
          onSave={async (nextTextures, nextEnemyStats) => {
            await saveProject({
              ...project,
              textures: nextTextures,
              enemyStats: nextEnemyStats,
            });
            showToast('貼圖與怪物/BOSS 屬性設定已儲存並套用！');
          }}
          onClose={() => setShowTextureManager(false)}
        />
      )}

      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 20,
            left: '50%',
            transform: 'translateX(-50%)',
            background: '#1e293b',
            border: '1px solid #00f0ff',
            color: '#f8fafc',
            padding: '8px 18px',
            borderRadius: 999,
            fontSize: 13,
            zIndex: 1000,
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

const btnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '6px 10px',
  borderRadius: 7,
  border: '1px solid #334155',
  background: '#111827',
  color: '#e2e8f0',
  fontSize: 12,
  cursor: 'pointer',
};

const inputStyle: React.CSSProperties = {
  background: '#111827',
  border: '1px solid #334155',
  color: '#f8fafc',
  borderRadius: 6,
  padding: '5px 8px',
  fontSize: 12,
  width: '100%',
  boxSizing: 'border-box',
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  marginBottom: 8,
  color: '#94a3b8',
};
