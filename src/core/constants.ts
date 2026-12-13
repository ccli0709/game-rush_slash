/** 固定模擬頻率（60Hz） */
export const FIXED_FPS = 60;
export const FIXED_DT = 1 / FIXED_FPS;

/** 編輯器與地圖基準網格尺寸（px） */
export const GRID_SIZE = 32;

/** 主角物理與碰撞箱參數（world px / sec） */
export const PLAYER_WIDTH = 28;
export const PLAYER_HEIGHT = 44;
export const BASE_RUN_SPEED = 320;
export const GRAVITY = 2100;
export const MAX_FALL_SPEED = 980;
export const JUMP_VELOCITY = -680;
export const DOUBLE_JUMP_VELOCITY = -600;
/** 鬆開跳躍鍵時的上升速度衰減係數（實現可變跳躍高度） */
export const JUMP_CUT_MULTIPLIER = 0.48;

/** 手感寬容時間（秒） */
export const COYOTE_TIME_SEC = 0.09;
export const JUMP_BUFFER_SEC = 0.1;

/** 戰鬥與大招常數 */
export const MAX_PLAYER_HP = 5;
export const MAX_ULTIMATE_ENERGY = 100;
export const HURT_INVINCIBLE_SEC = 0.9;
export const COMBO_TIMEOUT_SEC = 3.0;

/** 大招旋轉隨機衝撞常數 */
export const ULTIMATE_DURATION_SEC = 3;
export const ULTIMATE_BOUNCE_SPEED = 2300;

/** 頓幀（Hitstop）幀數（以 60Hz 計） */
export const HITSTOP_LIGHT_FRAMES = 2;
export const HITSTOP_KILL_FRAMES = 3;
export const HITSTOP_ULTIMATE_FRAMES = 5;

/** 障礙物傷害與計時參數 */
export const SPIKE_DAMAGE = 1;
export const POISON_DAMAGE = 0.5;
export const POISON_DURATION_SEC = 3.0;
export const POISON_TICK_SEC = 0.9;
export const VOLCANO_DAMAGE = 2;
export const VOLCANO_CYCLE_SEC = 3.2;
export const VOLCANO_WARN_START_SEC = 1.5;
export const VOLCANO_ERUPT_START_SEC = 2.2;
export const VOLCANO_ERUPT_HEIGHT = 160;

/** BOSS 擊殺獎勵常數 */
export const BOSS_SHOGUN_BONUS_SCORE = 1000;
export const BOSS_ONI_BONUS_SCORE = 1500;
export const ENERGY_ON_BOSS_KILL = 50;

/** 集氣基礎值 */
export const ENERGY_ON_HIT = 8;
export const ENERGY_ON_KILL = 15;
export const ENERGY_ON_ULTIMATE_CORE = 50;
export const ENERGY_ON_GEM = 5;
