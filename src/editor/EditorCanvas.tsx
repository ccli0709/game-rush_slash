import { useEffect, useRef, useState } from 'react';
import { computeJumpArcPoints, GRID_SIZE, PLAYER_HEIGHT, PLAYER_WIDTH, type EnemyKind } from '../core/index.ts';
import { snapValue, useEditorStore, type SelectedEntityRef } from '../store/editorStore.ts';

interface EditorCanvasProps {
  onCursorWorldChange?: (x: number, y: number) => void;
  disableKeyboardPan?: boolean;
  readOnly?: boolean;
}

type DragMode =
  | { kind: 'none' }
  | { kind: 'pan'; startScreenX: number; startScreenY: number; origCamX: number; origCamY: number }
  | { kind: 'draw'; startWorldX: number; startWorldY: number; curWorldX: number; curWorldY: number }
  | {
      kind: 'move';
      ref: NonNullable<SelectedEntityRef>;
      offsetX: number;
      offsetY: number;
    };

export function EditorCanvas({ onCursorWorldChange, disableKeyboardPan = false, readOnly = false }: EditorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);

  const draft = useEditorStore((s) => s.draft);
  const tool = useEditorStore((s) => s.tool);
  const selected = useEditorStore((s) => s.selected);
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const showGhostArc = useEditorStore((s) => s.showGhostArc);
  const cameraX = useEditorStore((s) => s.cameraX);
  const cameraY = useEditorStore((s) => s.cameraY);
  const zoom = useEditorStore((s) => s.zoom);

  const setSelected = useEditorStore((s) => s.setSelected);
  const setCamera = useEditorStore((s) => s.setCamera);
  const addPlatform = useEditorStore((s) => s.addPlatform);
  const addHazard = useEditorStore((s) => s.addHazard);
  const addEnemy = useEditorStore((s) => s.addEnemy);
  const addTreasure = useEditorStore((s) => s.addTreasure);
  const updateDraftMeta = useEditorStore((s) => s.updateDraftMeta);
  const updateSelectedEntity = useEditorStore((s) => s.updateSelectedEntity);
  const deleteEntity = useEditorStore((s) => s.deleteEntity);

  const [hoverWorld, setHoverWorld] = useState<{ x: number; y: number } | null>(null);
  const [drawPreview, setDrawPreview] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const dragRef = useRef<DragMode>({ kind: 'none' });
  const spaceHeldRef = useRef(false);
  const disablePanRef = useRef(disableKeyboardPan);
  disablePanRef.current = disableKeyboardPan;

  useEffect(() => {
    const pressed = new Set<string>();
    let rafId = 0;
    let lastTime = performance.now();

    const stepPan = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!disablePanRef.current && pressed.size > 0) {
        let dx = 0;
        let dy = 0;
        if (pressed.has('KeyA')) dx -= 1;
        if (pressed.has('KeyD')) dx += 1;
        if (pressed.has('KeyW')) dy -= 1;
        if (pressed.has('KeyS')) dy += 1;

        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy);
          const state = useEditorStore.getState();
          const panSpeed = 540 / Math.max(0.35, state.zoom);
          state.setCamera(
            state.cameraX + (dx / len) * panSpeed * dt,
            state.cameraY + (dy / len) * panSpeed * dt,
          );
        }
      }

      if (pressed.size > 0) {
        rafId = requestAnimationFrame(stepPan);
      } else {
        rafId = 0;
      }
    };

    const isEditable = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.code === 'Space') {
        spaceHeldRef.current = true;
        return;
      }

      if (
        !disablePanRef.current &&
        (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD')
      ) {
        e.preventDefault();
        pressed.add(e.code);
        if (!rafId) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(stepPan);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceHeldRef.current = false;
      }
      pressed.delete(e.code);
    };

    const onBlur = () => {
      spaceHeldRef.current = false;
      pressed.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const toWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: sx / zoom + cameraX,
      y: sy / zoom + cameraY,
    };
  };

  const hitTest = (wx: number, wy: number): SelectedEntityRef => {
    for (let i = draft.treasures.length - 1; i >= 0; i--) {
      const t = draft.treasures[i];
      if (wx >= t.x - 4 && wx <= t.x + 28 && wy >= t.y - 4 && wy <= t.y + 28) {
        return { category: 'treasure', id: t.id };
      }
    }
    for (let i = draft.enemies.length - 1; i >= 0; i--) {
      const e = draft.enemies[i];
      const isBoss = e.kind === 'boss_shogun' || e.kind === 'boss_oni';
      const hitW = isBoss ? 68 : 40;
      const hitH = isBoss ? 68 : 42;
      if (wx >= e.x - 4 && wx <= e.x + hitW && wy >= e.y - 4 && wy <= e.y + hitH) {
        return { category: 'enemy', id: e.id };
      }
    }
    for (let i = draft.hazards.length - 1; i >= 0; i--) {
      const h = draft.hazards[i];
      if (wx >= h.x && wx <= h.x + h.width && wy >= h.y && wy <= h.y + 24) {
        return { category: 'hazard', id: h.id };
      }
    }
    for (let i = draft.platforms.length - 1; i >= 0; i--) {
      const p = draft.platforms[i];
      if (wx >= p.x && wx <= p.x + p.width && wy >= p.y && wy <= p.y + p.height) {
        return { category: 'platform', id: p.id };
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    // 中鍵或按住空白鍵左鍵：平移畫布
    if (e.button === 1 || (e.button === 0 && spaceHeldRef.current)) {
      dragRef.current = {
        kind: 'pan',
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        origCamX: cameraX,
        origCamY: cameraY,
      };
      return;
    }

    if (e.button !== 0) return;
    const world = toWorld(e.clientX, e.clientY);
    const sx = snapValue(world.x, snapToGrid);
    const sy = snapValue(world.y, snapToGrid);

    if (readOnly) {
      const hit = hitTest(world.x, world.y);
      setSelected(hit);
      dragRef.current = {
        kind: 'pan',
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        origCamX: cameraX,
        origCamY: cameraY,
      };
      return;
    }

    if (tool === 'select') {
      const hit = hitTest(world.x, world.y);
      setSelected(hit);
      if (hit) {
        let origX = 0;
        let origY = 0;
        if (hit.category === 'platform') {
          const item = draft.platforms.find((p) => p.id === hit.id);
          origX = item?.x ?? 0;
          origY = item?.y ?? 0;
        } else if (hit.category === 'enemy') {
          const item = draft.enemies.find((en) => en.id === hit.id);
          origX = item?.x ?? 0;
          origY = item?.y ?? 0;
        } else if (hit.category === 'treasure') {
          const item = draft.treasures.find((t) => t.id === hit.id);
          origX = item?.x ?? 0;
          origY = item?.y ?? 0;
        } else {
          const item = draft.hazards.find((h) => h.id === hit.id);
          origX = item?.x ?? 0;
          origY = item?.y ?? 0;
        }
        dragRef.current = {
          kind: 'move',
          ref: hit,
          offsetX: world.x - origX,
          offsetY: world.y - origY,
        };
      }
      return;
    }

    if (tool === 'erase') {
      const hit = hitTest(world.x, world.y);
      if (hit) deleteEntity(hit);
      return;
    }

    if (
      tool === 'platform_solid' ||
      tool === 'platform_oneway' ||
      tool === 'spike' ||
      tool === 'poison' ||
      tool === 'volcano'
    ) {
      dragRef.current = {
        kind: 'draw',
        startWorldX: sx,
        startWorldY: sy,
        curWorldX: sx,
        curWorldY: sy,
      };
      const isHazard = tool === 'spike' || tool === 'poison' || tool === 'volcano';
      setDrawPreview({ x: sx, y: sy, width: GRID_SIZE, height: isHazard ? 24 : GRID_SIZE });
      return;
    }

    if (tool.startsWith('enemy_')) {
      const kind = tool.replace('enemy_', '') as EnemyKind;
      addEnemy(kind, sx, sy);
      return;
    }

    if (tool.startsWith('treasure_')) {
      const kind = tool.replace('treasure_', '') as
        | 'weapon_core'
        | 'ultimate_core'
        | 'heal'
        | 'gem';
      addTreasure(kind, sx, sy);
      return;
    }

    if (tool === 'set_goal') {
      if (draft.mode === 'stage') {
        updateDraftMeta({ goalX: Math.max(320, sx) });
      } else if (draft.chunkMeta) {
        updateDraftMeta({
          chunkMeta: { ...draft.chunkMeta, width: Math.max(320, sx) },
        });
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = toWorld(e.clientX, e.clientY);
    setHoverWorld(world);
    onCursorWorldChange?.(Math.round(world.x), Math.round(world.y));

    const drag = dragRef.current;
    if (drag.kind === 'pan') {
      const dx = (e.clientX - drag.startScreenX) / zoom;
      const dy = (e.clientY - drag.startScreenY) / zoom;
      setCamera(drag.origCamX - dx, drag.origCamY - dy);
      return;
    }

    if (drag.kind === 'move') {
      const nextX = snapValue(world.x - drag.offsetX, snapToGrid);
      const nextY = snapValue(world.y - drag.offsetY, snapToGrid);
      updateSelectedEntity({ x: nextX, y: nextY });
      return;
    }

    if (drag.kind === 'draw') {
      const cx = snapValue(world.x, snapToGrid);
      const cy = snapValue(world.y, snapToGrid);
      drag.curWorldX = cx;
      drag.curWorldY = cy;
      const x = Math.min(drag.startWorldX, cx);
      const y = Math.min(drag.startWorldY, cy);
      const width = Math.max(GRID_SIZE, Math.abs(cx - drag.startWorldX));
      const height =
        tool === 'spike' || tool === 'poison' || tool === 'volcano'
          ? 24
          : Math.max(GRID_SIZE / 2, Math.abs(cy - drag.startWorldY));
      setDrawPreview({ x, y, width, height });
    }
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    if (drag.kind === 'draw') {
      const x = Math.min(drag.startWorldX, drag.curWorldX);
      const y = Math.min(drag.startWorldY, drag.curWorldY);
      const rawW = Math.abs(drag.curWorldX - drag.startWorldX);
      const rawH = Math.abs(drag.curWorldY - drag.startWorldY);

      if (tool === 'spike' || tool === 'poison' || tool === 'volcano') {
        addHazard(x, y, rawW < 16 ? (tool === 'volcano' ? 48 : 64) : rawW, tool);
      } else {
        const w = rawW < 16 ? 160 : rawW;
        const h = rawH < 16 ? (tool === 'platform_oneway' ? 20 : 32) : rawH;
        addPlatform(x, y, w, h, tool === 'platform_oneway' ? 'oneway' : 'solid');
      }
      setDrawPreview(null);
    }
    dragRef.current = { kind: 'none' };
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const worldBefore = toWorld(e.clientX, e.clientY);
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextZoom = Math.max(0.35, Math.min(2.2, zoom * factor));
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    setCamera(worldBefore.x - sx / nextZoom, worldBefore.y - sy / nextZoom, nextZoom);
  };

  // 重繪編輯器畫布
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = draft.theme.bgColor || '#090d16';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.scale(zoom, zoom);
      ctx.translate(-cameraX, -cameraY);

      const viewLeft = cameraX;
      const viewRight = cameraX + w / zoom;
      const viewTop = cameraY;
      const viewBottom = cameraY + h / zoom;

      // 1. 網格線
      const startX = Math.floor(viewLeft / GRID_SIZE) * GRID_SIZE;
      const startY = Math.floor(viewTop / GRID_SIZE) * GRID_SIZE;
      for (let gx = startX; gx <= viewRight; gx += GRID_SIZE) {
        ctx.strokeStyle = gx % (GRID_SIZE * 5) === 0 ? '#1e293b' : '#0f172a';
        ctx.lineWidth = 1 / zoom;
        ctx.beginPath();
        ctx.moveTo(gx, viewTop);
        ctx.lineTo(gx, viewBottom);
        ctx.stroke();
      }
      for (let gy = startY; gy <= viewBottom; gy += GRID_SIZE) {
        ctx.strokeStyle = gy % (GRID_SIZE * 5) === 0 ? '#1e293b' : '#0f172a';
        ctx.lineWidth = 1 / zoom;
        ctx.beginPath();
        ctx.moveTo(viewLeft, gy);
        ctx.lineTo(viewRight, gy);
        ctx.stroke();
      }

      // 2. 起點標記
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(64, draft.spawnY, PLAYER_WIDTH, PLAYER_HEIGHT);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '11px system-ui';
      ctx.fillText('SPAWN', 60, draft.spawnY - 6);

      // 3. 終點線或 Chunk 邊界與高度錨點
      if (draft.mode === 'stage' && draft.goalX !== undefined) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(draft.goalX, -200);
        ctx.lineTo(draft.goalX, 900);
        ctx.stroke();
        ctx.fillStyle = '#34d399';
        ctx.fillText(`GOAL (${draft.goalX})`, draft.goalX + 8, 40);
      } else if (draft.mode === 'chunk' && draft.chunkMeta) {
        const cw = draft.chunkMeta.width;
        ctx.strokeStyle = '#c084fc';
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(0, 0, cw, 640);
        ctx.setLineDash([]);
        ctx.fillStyle = '#c084fc';
        ctx.fillText(`ENTRY Y=${draft.chunkMeta.entryY}`, 8, draft.chunkMeta.entryY - 6);
        ctx.fillText(`EXIT Y=${draft.chunkMeta.exitY}`, cw - 90, draft.chunkMeta.exitY - 6);
      }

      // 4. 平台
      for (const p of draft.platforms) {
        const isSel = selected?.category === 'platform' && selected.id === p.id;
        ctx.fillStyle = p.type === 'oneway' ? 'rgba(56, 189, 248, 0.25)' : '#111827';
        ctx.fillRect(p.x, p.y, p.width, p.height);
        ctx.strokeStyle = isSel ? '#facc15' : p.type === 'oneway' ? '#38bdf8' : '#00f0ff';
        ctx.lineWidth = isSel ? 3 : 2;
        ctx.strokeRect(p.x, p.y, p.width, p.height);
      }

      // 5. 障礙物（尖刺 / 毒池 / 火山）
      for (const hz of draft.hazards) {
        const isSel = selected?.category === 'hazard' && selected.id === hz.id;
        if (hz.kind === 'poison') {
          ctx.fillStyle = 'rgba(34, 197, 94, 0.55)';
          ctx.fillRect(hz.x, hz.y + 4, hz.width, 20);
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(hz.x, hz.y + 4, hz.width, 5);
          ctx.font = '10px system-ui';
          ctx.fillText('POISON', hz.x + 2, hz.y - 2);
        } else if (hz.kind === 'volcano') {
          ctx.fillStyle = '#44403c';
          ctx.beginPath();
          ctx.moveTo(hz.x, hz.y + 24);
          ctx.lineTo(hz.x + hz.width * 0.22, hz.y);
          ctx.lineTo(hz.x + hz.width * 0.78, hz.y);
          ctx.lineTo(hz.x + hz.width, hz.y + 24);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(hz.x + hz.width * 0.22, hz.y - 2, hz.width * 0.56, 6);
          // 噴發高度參考虛線框
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(hz.x + 4, hz.y - 160, Math.max(12, hz.width - 8), 160);
          ctx.setLineDash([]);
          ctx.fillStyle = '#fca5a5';
          ctx.font = '10px system-ui';
          ctx.fillText('VOLCANO', hz.x, hz.y - 6);
        } else {
          ctx.fillStyle = '#f43f5e';
          const cnt = Math.max(1, Math.floor(hz.width / 16));
          for (let i = 0; i < cnt; i++) {
            const sx = hz.x + i * 16;
            ctx.beginPath();
            ctx.moveTo(sx, hz.y + 20);
            ctx.lineTo(sx + 8, hz.y);
            ctx.lineTo(sx + 16, hz.y + 20);
            ctx.closePath();
            ctx.fill();
          }
        }
        if (isSel) {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2;
          ctx.strokeRect(hz.x, hz.y, hz.width, 24);
        }
      }

      // 6. 怪物 & BOSS
      for (const en of draft.enemies) {
        const isSel = selected?.category === 'enemy' && selected.id === en.id;
        const isBoss = en.kind === 'boss_shogun' || en.kind === 'boss_oni';
        const ew = isBoss ? 64 : 32;
        const eh = isBoss ? 64 : 36;
        if (en.kind === 'walker' && en.patrolRange > 0) {
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.4)';
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(en.x - en.patrolRange, en.y + 18);
          ctx.lineTo(en.x + en.patrolRange + 30, en.y + 18);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle =
          en.kind === 'walker'
            ? '#ef4444'
            : en.kind === 'flyer'
              ? '#ec4899'
              : en.kind === 'charger'
                ? '#f97316'
                : en.kind === 'boss_shogun'
                  ? '#7e22ce'
                  : en.kind === 'boss_oni'
                    ? '#dc2626'
                    : '#a855f7';
        ctx.fillRect(en.x, en.y, ew, eh);
        if (isBoss) {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2;
          ctx.strokeRect(en.x, en.y, ew, eh);
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = isBoss ? 'bold 11px system-ui' : '10px system-ui';
        ctx.fillText(en.kind.toUpperCase(), en.x, en.y - 4);
        if (isSel) {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2;
          ctx.strokeRect(en.x - 2, en.y - 2, ew + 4, eh + 4);
        }
      }

      // 7. 寶物
      for (const tr of draft.treasures) {
        const isSel = selected?.category === 'treasure' && selected.id === tr.id;
        ctx.fillStyle =
          tr.kind === 'weapon_core'
            ? '#22d3ee'
            : tr.kind === 'ultimate_core'
              ? '#c084fc'
              : tr.kind === 'heal'
                ? '#10b981'
                : '#facc15';
        ctx.beginPath();
        ctx.arc(tr.x + 12, tr.y + 12, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '10px system-ui';
        ctx.fillText(tr.kind, tr.x - 6, tr.y - 4);
        if (isSel) {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2;
          ctx.strokeRect(tr.x - 2, tr.y - 2, 28, 28);
        }
      }

      // 8. 繪製中預覽框
      if (drawPreview) {
        ctx.fillStyle = 'rgba(0, 240, 255, 0.2)';
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 2;
        ctx.fillRect(drawPreview.x, drawPreview.y, drawPreview.width, drawPreview.height);
        ctx.strokeRect(drawPreview.x, drawPreview.y, drawPreview.width, drawPreview.height);
      }

      // 9. Ghost Arc 跳躍拋物線參考線
      if (showGhostArc && hoverWorld && !drawPreview) {
        const singleArc = computeJumpArcPoints(hoverWorld.x, hoverWorld.y, {
          includeDoubleJump: false,
          steps: 55,
        });
        const doubleArc = computeJumpArcPoints(hoverWorld.x, hoverWorld.y, {
          includeDoubleJump: true,
          steps: 85,
        });

        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        singleArc.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();

        ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.beginPath();
        doubleArc.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(host);
    return () => ro.disconnect();
  }, [draft, selected, cameraX, cameraY, zoom, hoverWorld, drawPreview, showGhostArc]);

  return (
    <div ref={hostRef} style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          cursor: tool === 'select' ? 'default' : 'crosshair',
        }}
      />
    </div>
  );
}
