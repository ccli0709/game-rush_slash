import { z } from 'zod';
import { BgThemeIdSchema } from './textures.ts';

export const PlatformTypeSchema = z.enum(['solid', 'oneway']);
export type PlatformType = z.infer<typeof PlatformTypeSchema>;

export const PlatformSchema = z.object({
  id: z.string().min(1),
  x: z.number(),
  y: z.number(),
  width: z.number().min(16),
  height: z.number().min(16),
  type: PlatformTypeSchema.default('solid'),
});
export type Platform = z.infer<typeof PlatformSchema>;

export const EnemyKindSchema = z.enum([
  'walker',
  'flyer',
  'charger',
  'turret',
  'boss_shogun',
  'boss_oni',
]);
export type EnemyKind = z.infer<typeof EnemyKindSchema>;

export const EnemySpawnSchema = z.object({
  id: z.string().min(1),
  kind: EnemyKindSchema,
  x: z.number(),
  y: z.number(),
  hp: z.number().int().positive().default(10),
  patrolRange: z.number().nonnegative().default(120),
});
export type EnemySpawn = z.infer<typeof EnemySpawnSchema>;

export const TreasureKindSchema = z.enum(['weapon_core', 'ultimate_core', 'heal', 'gem']);
export type TreasureKind = z.infer<typeof TreasureKindSchema>;

export const TreasureSpawnSchema = z.object({
  id: z.string().min(1),
  kind: TreasureKindSchema,
  x: z.number(),
  y: z.number(),
});
export type TreasureSpawn = z.infer<typeof TreasureSpawnSchema>;

export const HazardKindSchema = z.enum(['spike', 'poison', 'volcano']);
export type HazardKind = z.infer<typeof HazardKindSchema>;

export const HazardSchema = z.object({
  id: z.string().min(1),
  kind: HazardKindSchema.default('spike'),
  x: z.number(),
  y: z.number(),
  width: z.number().min(16),
});
export type Hazard = z.infer<typeof HazardSchema>;

export const ChunkMetaSchema = z.object({
  width: z.number().positive(),
  entryY: z.number(),
  exitY: z.number(),
  difficulty: z.number().int().min(1).max(5).default(1),
});
export type ChunkMeta = z.infer<typeof ChunkMetaSchema>;

export const LevelThemeSchema = z.object({
  bgColor: z.string().default('#090d16'),
  accentColor: z.string().default('#00f0ff'),
  bgTheme: BgThemeIdSchema.default('night_bamboo'),
});
export type LevelTheme = z.infer<typeof LevelThemeSchema>;

export const LevelModeSchema = z.enum(['stage', 'chunk']);
export type LevelMode = z.infer<typeof LevelModeSchema>;

export const EnemyBaseStatsSchema = z.object({
  hp: z.number().int().min(1),
  damage: z.number().min(0.5),
});
export type EnemyBaseStats = z.infer<typeof EnemyBaseStatsSchema>;

export const EnemyStatsMapSchema = z.record(z.string(), EnemyBaseStatsSchema).default({});
export type EnemyStatsMap = z.infer<typeof EnemyStatsMapSchema>;

export const LevelSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    mode: LevelModeSchema,
    goalX: z.number().positive().optional(),
    chunkMeta: ChunkMetaSchema.optional(),
    difficulty: z.number().int().min(1).max(5).default(1),
    spawnY: z.number().default(360),
    theme: LevelThemeSchema.default({
      bgColor: '#090d16',
      accentColor: '#00f0ff',
      bgTheme: 'night_bamboo',
    }),
    platforms: z.array(PlatformSchema).default([]),
    enemies: z.array(EnemySpawnSchema).default([]),
    treasures: z.array(TreasureSpawnSchema).default([]),
    hazards: z.array(HazardSchema).default([]),
  })
  .superRefine((val, ctx) => {
    if (val.mode === 'stage' && val.goalX === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['goalX'],
        message: 'Stage 模式必須指定終點 goalX',
      });
    }
    if (val.mode === 'chunk' && val.chunkMeta === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['chunkMeta'],
        message: 'Chunk 模式必須提供 chunkMeta',
      });
    }
  });
export type LevelData = z.infer<typeof LevelSchema>;

export const ProjectDataSchema = z.object({
  version: z.literal(1).default(1),
  stages: z.array(LevelSchema).default([]),
  chunks: z.array(LevelSchema).default([]),
  textures: z.record(z.string(), z.string()).default({}),
  enemyStats: EnemyStatsMapSchema,
});
export type ProjectData = z.infer<typeof ProjectDataSchema>;
