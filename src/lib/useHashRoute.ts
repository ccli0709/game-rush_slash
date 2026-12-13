import type { AppScreen, PlayMode } from '../store/gameStore.ts';

export interface ParsedRoute {
  screen: AppScreen;
  mode?: PlayMode;
  stageId?: string;
}

/**
 * 將 window.location.hash 解析為 App 路由狀態（相容 GitHub Pages sub-path）。
 * 支援格式：
 * - `#/` 或空值 -> menu
 * - `#/play/endless` -> playing (endless)
 * - `#/play/<stageId>` -> playing (stage)
 * - `#/editor` -> editor
 * - `#/admin` -> admin
 */
export function parseHashRoute(hash: string): ParsedRoute {
  const cleaned = hash.replace(/^#/, '').replace(/^\/+/, '').trim();
  if (!cleaned) return { screen: 'menu' };

  const parts = cleaned.split('/').filter(Boolean);
  const head = parts[0];

  if (head === 'editor') return { screen: 'editor' };
  if (head === 'admin') return { screen: 'admin' };
  if (head === 'play') {
    const target = parts[1];
    if (target === 'endless') {
      return { screen: 'playing', mode: 'endless', stageId: '' };
    }
    if (target) {
      return { screen: 'playing', mode: 'stage', stageId: decodeURIComponent(target) };
    }
  }
  return { screen: 'menu' };
}

export function buildHashRoute(
  screen: AppScreen,
  playConfig?: { mode: PlayMode; stageId: string },
): string {
  if (screen === 'editor') return '#/editor';
  if (screen === 'admin') return '#/admin';
  if (screen === 'playing' && playConfig) {
    if (playConfig.mode === 'endless') return '#/play/endless';
    return `#/play/${encodeURIComponent(playConfig.stageId)}`;
  }
  return '#/';
}
