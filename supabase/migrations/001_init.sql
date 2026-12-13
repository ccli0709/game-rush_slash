-- Rush Slash Online Schema (M0)
-- 適用於 Supabase PostgreSQL SQL Editor 一次執行

-- 0. 必要擴充
create extension if not exists pgcrypto;

-- 1. 玩家資料（對應 auth.users）
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null default 'Anonymous' check (char_length(trim(nickname)) between 1 and 20),
  role text not null default 'player' check (role in ('player', 'admin')),
  is_banned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. 局次稽核表（start_run 簽發一次性 nonce，submit_score 消費）
create table if not exists public.game_runs (
  run_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  stage_id text not null check (char_length(stage_id) between 1 and 64),
  mode text not null check (mode in ('stage', 'endless')),
  goal_x double precision,
  started_at timestamptz not null default now(),
  consumed boolean not null default false,
  consumed_at timestamptz,
  client_time_sec double precision,
  server_elapsed_ms integer,
  score integer,
  distance double precision,
  kills integer,
  max_combo integer,
  treasures_collected integer,
  is_flagged boolean not null default false,
  flag_reason text
);

create index if not exists idx_game_runs_user_started
  on public.game_runs (user_id, started_at desc);

create index if not exists idx_game_runs_flagged
  on public.game_runs (is_flagged, consumed_at desc)
  where is_flagged = true;

-- 3. 最高分排行榜（無盡模式 stage_id = 'endless'）
create table if not exists public.high_scores (
  user_id uuid not null references public.profiles(id) on delete cascade,
  stage_id text not null check (char_length(stage_id) between 1 and 64),
  best_score integer not null check (best_score >= 0),
  best_time_ms integer check (best_time_ms is null or best_time_ms >= 0),
  kills integer not null default 0 check (kills >= 0),
  max_combo integer not null default 0 check (max_combo >= 0),
  distance double precision not null default 0 check (distance >= 0),
  is_flagged boolean not null default false,
  flag_reason text,
  updated_at timestamptz not null default now(),
  primary key (user_id, stage_id)
);

create index if not exists idx_high_scores_board
  on public.high_scores (stage_id, best_score desc, updated_at asc)
  where is_flagged = false;

-- 4. 關卡評價（每人每關一筆，可覆寫）
create table if not exists public.stage_ratings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  stage_id text not null check (char_length(stage_id) between 1 and 64),
  stars smallint not null check (stars between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 300),
  is_hidden boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, stage_id)
);

create index if not exists idx_stage_ratings_stage
  on public.stage_ratings (stage_id, updated_at desc)
  where is_hidden = false;

-- 5. Helper Functions
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and is_banned = false
  );
$$;

create or replace function public.ensure_profile(p_nickname text default null)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean text := nullif(trim(coalesce(p_nickname, '')), '');
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into public.profiles (id, nickname)
  values (v_uid, coalesce(left(v_clean, 20), 'Anonymous'))
  on conflict (id) do update
    set nickname = case
      when v_clean is not null then left(v_clean, 20)
      else public.profiles.nickname
    end,
    updated_at = now()
  returning * into v_profile;

  return v_profile;
end;
$$;

-- 註冊新帳號（含匿名登入）時自動建立 profile
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, 'Anonymous')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 6. 防作弊 RPC：start_run（簽發一次性 nonce）
create or replace function public.start_run(
  p_stage_id text,
  p_mode text default 'stage',
  p_goal_x double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_banned boolean;
  v_run_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  perform public.ensure_profile(null);

  select is_banned into v_banned from public.profiles where id = v_uid;
  if coalesce(v_banned, false) then
    raise exception 'Account is banned';
  end if;

  if p_mode not in ('stage', 'endless') then
    raise exception 'Invalid mode';
  end if;

  insert into public.game_runs (user_id, stage_id, mode, goal_x)
  values (v_uid, left(trim(p_stage_id), 64), p_mode, p_goal_x)
  returning run_id into v_run_id;

  return v_run_id;
end;
$$;

-- 7. 防作弊 RPC：submit_score（時間/距離/分數合理上限 + 5s Rate Limit + Shadow Flagging）
create or replace function public.submit_score(
  p_run_id uuid,
  p_score integer,
  p_client_time_sec double precision,
  p_distance double precision,
  p_kills integer default 0,
  p_max_combo integer default 0,
  p_treasures integer default 0,
  p_cleared boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_banned boolean;
  v_run public.game_runs;
  v_last_submit timestamptz;
  v_server_ms integer;
  v_flag boolean := false;
  v_reasons text[] := array[]::text[];
  v_hard_cap double precision;
  v_soft_cap double precision;
  v_min_clear_ms double precision;
  v_updated boolean := false;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select is_banned into v_banned from public.profiles where id = v_uid;
  if coalesce(v_banned, false) then
    raise exception 'Account is banned';
  end if;

  if p_score < 0 or p_client_time_sec < 0 or p_distance < 0 or p_kills < 0 or p_max_combo < 0 or p_treasures < 0 then
    raise exception 'Invalid negative telemetry';
  end if;

  -- Rate Limit：同玩家 5 秒內不可重複結算
  select max(consumed_at) into v_last_submit
  from public.game_runs
  where user_id = v_uid and consumed = true;

  if v_last_submit is not null and now() - v_last_submit < interval '5 seconds' then
    raise exception 'Rate limit exceeded';
  end if;

  -- 驗證並鎖定一次性 run_id
  select * into v_run
  from public.game_runs
  where run_id = p_run_id
    and user_id = v_uid
  for update;

  if not found then
    raise exception 'Invalid run_id';
  end if;

  if v_run.consumed then
    raise exception 'Run already consumed';
  end if;

  v_server_ms := greatest(0, floor(extract(epoch from (now() - v_run.started_at)) * 1000)::integer);

  -- 超過 2 小時的 run 標記為過期不允許上榜
  if v_server_ms > 7200000 then
    raise exception 'Run expired';
  end if;

  -- 時間一致性檢查（抓加速 / 偽造 client_time_sec）
  if p_client_time_sec * 1000 > v_server_ms * 1.15 + 2500 then
    v_flag := true;
    v_reasons := array_append(v_reasons, 'client_time_exceeds_server');
  end if;

  -- 距離合理性檢查（基礎跑速 260 px/s，允許衝刺/超載大幅裕度到 650 px/s）
  if p_distance > (greatest(v_server_ms / 1000.0, p_client_time_sec) * 650.0 + 1200.0) then
    v_flag := true;
    v_reasons := array_append(v_reasons, 'distance_speed_anomaly');
  end if;

  -- 關卡模式通關檢查
  if v_run.mode = 'stage' and p_cleared and v_run.goal_x is not null then
    v_min_clear_ms := greatest(1500.0, ((v_run.goal_x - 64.0) / 680.0) * 1000.0);
    if v_server_ms < v_min_clear_ms then
      v_flag := true;
      v_reasons := array_append(v_reasons, 'stage_clear_too_fast');
    end if;
    if p_distance < greatest(0.0, v_run.goal_x - 320.0) then
      v_flag := true;
      v_reasons := array_append(v_reasons, 'stage_distance_too_short');
    end if;
  end if;

  -- 分數上限估算（Shadow Flagging vs Hard Reject）
  -- 依據實際玩法：擊殺 + 寶物 + 連段加成 + 距離/時間自然累積
  v_soft_cap := 1500
    + p_kills * 450
    + p_treasures * 350
    + p_distance * 1.2
    + greatest(v_server_ms / 1000.0, p_client_time_sec) * 180;
  v_hard_cap := v_soft_cap * 3.0 + 5000;

  if p_score > v_hard_cap then
    v_flag := true;
    v_reasons := array_append(v_reasons, 'score_exceeds_hard_cap');
  elsif p_score > v_soft_cap then
    v_flag := true;
    v_reasons := array_append(v_reasons, 'score_exceeds_soft_cap');
  end if;

  -- 記錄本局結果並標記已消費
  update public.game_runs
  set consumed = true,
      consumed_at = now(),
      client_time_sec = p_client_time_sec,
      server_elapsed_ms = v_server_ms,
      score = p_score,
      distance = p_distance,
      kills = p_kills,
      max_combo = p_max_combo,
      treasures_collected = p_treasures,
      is_flagged = v_flag,
      flag_reason = case when array_length(v_reasons, 1) > 0 then array_to_string(v_reasons, ',') else null end
  where run_id = p_run_id;

  -- 僅在分數更高時更新 high_scores（可疑分數以 is_flagged=true 影子寫入，不污染公開榜）
  if not exists (
    select 1 from public.high_scores
    where user_id = v_uid and stage_id = v_run.stage_id
  ) then
    insert into public.high_scores (
      user_id, stage_id, best_score, best_time_ms, kills, max_combo, distance, is_flagged, flag_reason, updated_at
    )
    values (
      v_uid, v_run.stage_id, p_score, v_server_ms, p_kills, p_max_combo, p_distance,
      v_flag,
      case when array_length(v_reasons, 1) > 0 then array_to_string(v_reasons, ',') else null end,
      now()
    );
    v_updated := true;
  else
    update public.high_scores
    set best_score = p_score,
        best_time_ms = v_server_ms,
        kills = p_kills,
        max_combo = p_max_combo,
        distance = p_distance,
        is_flagged = v_flag,
        flag_reason = case when array_length(v_reasons, 1) > 0 then array_to_string(v_reasons, ',') else null end,
        updated_at = now()
    where user_id = v_uid
      and stage_id = v_run.stage_id
      and best_score < p_score;
    v_updated := found;
  end if;

  -- 回傳不揭露門檻細節，防止作弊者反推
  return jsonb_build_object(
    'accepted', true,
    'new_best', v_updated
  );
end;
$$;

-- 8. 關卡評價 RPC（阻擋 banned user）
create or replace function public.upsert_stage_rating(
  p_stage_id text,
  p_stars smallint,
  p_comment text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_banned boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  perform public.ensure_profile(null);

  select is_banned into v_banned from public.profiles where id = v_uid;
  if coalesce(v_banned, false) then
    raise exception 'Account is banned';
  end if;

  if p_stars < 1 or p_stars > 5 then
    raise exception 'Stars must be between 1 and 5';
  end if;

  insert into public.stage_ratings (user_id, stage_id, stars, comment, is_hidden, updated_at)
  values (v_uid, left(trim(p_stage_id), 64), p_stars, left(trim(coalesce(p_comment, '')), 300), false, now())
  on conflict (user_id, stage_id) do update
    set stars = excluded.stars,
        comment = excluded.comment,
        updated_at = now();
end;
$$;

-- 9. 啟用 RLS 與存取策略
alter table public.profiles enable row level security;
alter table public.game_runs enable row level security;
alter table public.high_scores enable row level security;
alter table public.stage_ratings enable row level security;

-- profiles：公開只看 id/nickname（透過欄位或 policy），本人可改自己 nickname，Admin 可全部讀寫
drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all"
  on public.profiles for select
  using (true);

drop policy if exists "profiles_update_own_nickname" on public.profiles;
create policy "profiles_update_own_nickname"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = (select role from public.profiles where id = auth.uid()) and is_banned = (select is_banned from public.profiles where id = auth.uid()));

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all"
  on public.profiles for all
  using (public.is_admin())
  with check (public.is_admin());

-- game_runs：禁止前端直接寫入；僅 Admin 或本人可讀
drop policy if exists "game_runs_select_own_or_admin" on public.game_runs;
create policy "game_runs_select_own_or_admin"
  on public.game_runs for select
  using (auth.uid() = user_id or public.is_admin());

-- high_scores：公開只看未標記紀錄；本人可看自己紀錄；Admin 可全部管理（禁止一般玩家直接 insert/update）
drop policy if exists "high_scores_select_public" on public.high_scores;
create policy "high_scores_select_public"
  on public.high_scores for select
  using (is_flagged = false or auth.uid() = user_id or public.is_admin());

drop policy if exists "high_scores_admin_all" on public.high_scores;
create policy "high_scores_admin_all"
  on public.high_scores for all
  using (public.is_admin())
  with check (public.is_admin());

-- stage_ratings：公開只看未隱藏評價；本人可看自己；Admin 可全部管理
drop policy if exists "stage_ratings_select_public" on public.stage_ratings;
create policy "stage_ratings_select_public"
  on public.stage_ratings for select
  using (is_hidden = false or auth.uid() = user_id or public.is_admin());

drop policy if exists "stage_ratings_admin_all" on public.stage_ratings;
create policy "stage_ratings_admin_all"
  on public.stage_ratings for all
  using (public.is_admin())
  with check (public.is_admin());

-- 明確收回一般角色對 high_scores / game_runs / stage_ratings 的直接寫入權限（必須走 RPC）
revoke insert, update, delete on public.game_runs from anon, authenticated;
revoke insert, update, delete on public.high_scores from anon, authenticated;
revoke insert, update, delete on public.stage_ratings from anon, authenticated;

-- 允許呼叫 RPC
grant execute on function public.ensure_profile(text) to authenticated;
grant execute on function public.start_run(text, text, double precision) to authenticated;
grant execute on function public.submit_score(uuid, integer, double precision, double precision, integer, integer, integer, boolean) to authenticated;
grant execute on function public.upsert_stage_rating(text, smallint, text) to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- 10. 公開查詢 View：關卡平均星等與評論數
create or replace view public.stage_rating_summary as
select
  stage_id,
  round(avg(stars)::numeric, 2) as avg_stars,
  count(*)::integer as rating_count
from public.stage_ratings
where is_hidden = false
group by stage_id;

grant select on public.stage_rating_summary to anon, authenticated;
