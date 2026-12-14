import type {
  EnemyKind,
  EnemyStatsMap,
  Hazard,
  LevelData,
  Platform,
  TreasureKind,
} from '../core/index.ts';

export interface PlayerInput {
  /** 跳躍鍵目前是否按住（用於可變高度） */
  jumpHeld: boolean;
  /** 本幀是否剛按下跳躍 */
  jumpPressed: boolean;
  /** 下鍵是否按住（搭配跳躍穿落單向平台） */
  downHeld: boolean;
  /** 本幀是否觸發一般攻擊 */
  attackPressed: boolean;
  /** 本幀是否觸發大招 */
  ultimatePressed: boolean;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  doubleJumpAvailable: boolean;
  dropThroughTimer: number;
  attackCooldown: number;
  attackAnimTimer: number;
  comboStep: number;
  weaponLevel: number;
  ultimateLevel: number;
  energy: number;
  invincibleTimer: number;
  /** 大招衝刺剩餘時間 */
  dashTimer: number;
  /** 本次大招彈射路徑已命中的敵人 ID（每次反彈清空，避免 BOSS 每幀無限吃傷） */
  dashHitIds: string[];
  /** Lv.3+ 極限超載剩餘時間 */
  overdriveTimer: number;
  /** 毒池持續中毒剩餘時間 */
  poisonTimer: number;
  /** 毒池下次扣血倒數 */
  poisonTickTimer: number;
}

export interface ActiveEnemy {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  baseY: number;
  spawnX: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  damage: number;
  patrolRange: number;
  facing: -1 | 1;
  aiTimer: number;
  triggered: boolean;
  alive: boolean;
}

export interface ActiveTreasure {
  id: string;
  kind: TreasureKind;
  x: number;
  y: number;
  width: number;
  height: number;
  collected: boolean;
}

export interface SlashWave {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  damage: number;
  canDestroyProjectiles: boolean;
  ttl: number;
  hitIds: string[];
}

export interface EnemyProjectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  ttl: number;
}

export type GameEvent =
  | { type: 'jump'; isDouble: boolean; x: number; y: number }
  | { type: 'attack'; level: number; x: number; y: number; width: number; height: number }
  | { type: 'hit_enemy'; enemyId: string; damage: number; killed: boolean; x: number; y: number }
  | {
      type: 'boss_defeated';
      kind: 'boss_shogun' | 'boss_oni';
      bonusScore: number;
      x: number;
      y: number;
    }
  | { type: 'ultimate'; kind: 'dash_slash' | 'shockwave_nova' | 'overdrive'; x: number; y: number }
  | { type: 'collect_treasure'; kind: TreasureKind; x: number; y: number }
  | { type: 'player_hurt'; hp: number; x: number; y: number }
  | { type: 'stage_clear'; score: number }
  | { type: 'game_over'; score: number; distance: number };

export interface SimulationState {
  mode: 'stage' | 'endless';
  status: 'playing' | 'cleared' | 'gameover';
  tick: number;
  timeSec: number;
  hitstopFrames: number;
  cameraX: number;
  viewportWidth: number;
  viewportHeight: number;
  /** 關卡模式終點 X；無限模式為 undefined */
  goalX: number | undefined;
  /** 無限模式目前已接續到的最右端 X */
  nextChunkX: number;
  prevChunkExitY: number;
  score: number;
  combo: number;
  maxCombo: number;
  comboTimer: number;
  kills: number;
  treasuresCollected: number;
  distance: number;
  startX: number;
  nextEntitySeq: number;
  player: PlayerState;
  platforms: Platform[];
  hazards: Hazard[];
  enemies: ActiveEnemy[];
  treasures: ActiveTreasure[];
  slashWaves: SlashWave[];
  projectiles: EnemyProjectile[];
  /** Chunk 池（僅無限模式使用） */
  chunkPool: LevelData[];
  /** 怪物/BOSS 基準屬性覆寫表（來自貼圖管理） */
  enemyStats: EnemyStatsMap;
  /** 本幀產生的事件（供 Renderer / SynthAudio 消費） */
  events: GameEvent[];
}
