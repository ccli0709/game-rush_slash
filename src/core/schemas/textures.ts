import { z } from 'zod';

export const BgThemeIdSchema = z.enum(['night_bamboo', 'sunny_mountain', 'ruined_castle']);
export type BgThemeId = z.infer<typeof BgThemeIdSchema>;

export const BG_THEMES = [
  {
    id: 'night_bamboo',
    label: '夜晚竹林',
    skyKey: 'bg_sky',
    farKey: 'bg_far',
    midKey: 'bg_mid',
  },
  {
    id: 'sunny_mountain',
    label: '晴空岩山',
    skyKey: 'bg_sunny_sky',
    farKey: 'bg_sunny_far',
    midKey: 'bg_sunny_mid',
  },
  {
    id: 'ruined_castle',
    label: '破敗古堡',
    skyKey: 'bg_castle_sky',
    farKey: 'bg_castle_far',
    midKey: 'bg_castle_mid',
  },
] as const;

export function getBgThemeMeta(themeId: BgThemeId) {
  return BG_THEMES.find((t) => t.id === themeId) ?? BG_THEMES[0];
}

export const TEXTURE_SLOTS = [
  // 背景主題：夜晚竹林（預設）
  { key: 'bg_sky', label: '遠景（夜空滿月）', category: 'background', bgTheme: 'night_bamboo', defaultWidth: 320, defaultHeight: 180 },
  { key: 'bg_far', label: '中遠（遠山古城）', category: 'background', bgTheme: 'night_bamboo', defaultWidth: 320, defaultHeight: 180 },
  { key: 'bg_mid', label: '中景（暗青竹林）', category: 'background', bgTheme: 'night_bamboo', defaultWidth: 256, defaultHeight: 180 },

  // 背景主題：晴空岩山
  { key: 'bg_sunny_sky', label: '遠景（晴空流雲）', category: 'background', bgTheme: 'sunny_mountain', defaultWidth: 320, defaultHeight: 180 },
  { key: 'bg_sunny_far', label: '中遠（峻峭岩山）', category: 'background', bgTheme: 'sunny_mountain', defaultWidth: 320, defaultHeight: 180 },
  { key: 'bg_sunny_mid', label: '中景（松林岩丘）', category: 'background', bgTheme: 'sunny_mountain', defaultWidth: 256, defaultHeight: 180 },

  // 背景主題：破敗古堡
  { key: 'bg_castle_sky', label: '遠景（血月暮雲）', category: 'background', bgTheme: 'ruined_castle', defaultWidth: 320, defaultHeight: 180 },
  { key: 'bg_castle_far', label: '中遠（殘破城樓）', category: 'background', bgTheme: 'ruined_castle', defaultWidth: 320, defaultHeight: 180 },
  { key: 'bg_castle_mid', label: '中景（斷壁枯林）', category: 'background', bgTheme: 'ruined_castle', defaultWidth: 256, defaultHeight: 180 },

  // 主角
  { key: 'player', label: '主角（忍者）', category: 'entity', defaultWidth: 32, defaultHeight: 40 },

  // 地形
  { key: 'platform_solid', label: '實心平台（古城石垣）', category: 'terrain', defaultWidth: 32, defaultHeight: 32 },
  { key: 'platform_oneway', label: '單向平台（和風竹橋）', category: 'terrain', defaultWidth: 32, defaultHeight: 16 },
  { key: 'hazard_spike', label: '尖刺障礙（竹槍鐵菱）', category: 'terrain', defaultWidth: 16, defaultHeight: 20 },

  // 怪物
  { key: 'enemy_walker', label: '怪物：浪人武士', category: 'enemy', defaultWidth: 32, defaultHeight: 36 },
  { key: 'enemy_flyer', label: '怪物：烏天狗飛忍', category: 'enemy', defaultWidth: 32, defaultHeight: 28 },
  { key: 'enemy_charger', label: '怪物：疾風赤忍', category: 'enemy', defaultWidth: 36, defaultHeight: 36 },
  { key: 'enemy_turret', label: '怪物：忍法砲台塔', category: 'enemy', defaultWidth: 32, defaultHeight: 38 },

  // BOSS
  { key: 'boss_shogun', label: 'BOSS：鬼將軍・魔影大名', category: 'boss', defaultWidth: 64, defaultHeight: 64 },
  { key: 'boss_oni', label: 'BOSS：紅蓮妖鬼', category: 'boss', defaultWidth: 64, defaultHeight: 64 },

  // 寶物
  { key: 'treasure_weapon_core', label: '寶物：秘傳卷軸（武器）', category: 'treasure', defaultWidth: 24, defaultHeight: 24 },
  { key: 'treasure_ultimate_core', label: '寶物：勾玉寶珠（奧義）', category: 'treasure', defaultWidth: 24, defaultHeight: 24 },
  { key: 'treasure_heal', label: '寶物：藥葫蘆（補血）', category: 'treasure', defaultWidth: 24, defaultHeight: 24 },
  { key: 'treasure_gem', label: '寶物：小判金幣（分數）', category: 'treasure', defaultWidth: 24, defaultHeight: 24 },
] as const;

export type TextureKey = (typeof TEXTURE_SLOTS)[number]['key'];
export type TextureCategory = (typeof TEXTURE_SLOTS)[number]['category'];

export const TextureMapSchema = z.record(z.string(), z.string()).default({});
export type TextureMap = z.infer<typeof TextureMapSchema>;
