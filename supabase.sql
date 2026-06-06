-- Chef Network — Supabase schema (SQL editor ішінде орындаңыз)
-- Кестелер: registrations, chefs (жас тобы бойынша), products
-- Supabase: Database → Extensions ішінде "pgcrypto" қосылғанын тексеріңіз.
-- Ескерту: SQL Editor «DELETE requires a WHERE clause» қосқан жобаларда массалық жою үшін
-- delete from ... where true; қолданылады (мына файлда сондай жазылған).

create extension if not exists pgcrypto with schema extensions;

-- ─── Турнирге тіркелу ─────────────────────────────────────────────
create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone_number text not null,
  created_at timestamptz not null default now()
);

alter table public.registrations add column if not exists family_name text;
alter table public.registrations add column if not exists given_name text;
alter table public.registrations add column if not exists password_hash text;
alter table public.registrations add column if not exists avatar_url text;
alter table public.registrations add column if not exists age_group text default '25-40';
alter table public.registrations drop constraint if exists registrations_age_group_check;
alter table public.registrations add constraint registrations_age_group_check
  check (age_group in ('18-25', '25-40', '40plus'));

create unique index if not exists registrations_phone_number_uq
  on public.registrations (phone_number);

alter table public.registrations enable row level security;

drop policy if exists "Рұқсат: registrations кіргізу (анон)" on public.registrations;

-- ─── Аспаз рейтингі (жас тобы: 18-25, 25-40, 40+) ───────────────
-- Еск кесте бұрын құрылған болса, create table if not exists оны өзгертпейді.
-- Осындағы миграция age_group, age, chef_rank және шектеулерді қосады / түзетеді.
create table if not exists public.chefs (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  avatar_url text,
  points integer not null default 0,
  age integer not null default 30 check (age >= 18 and age <= 99),
  age_group text not null default '25-40' check (age_group in ('18-25', '25-40', '40plus')),
  chef_rank integer not null default 1,
  created_at timestamptz not null default now(),
  constraint chefs_age_group_chef_rank_key unique (age_group, chef_rank)
);

-- Ескі схемадан жаңаға (league → age_group, жоқ бағаналар)
alter table public.chefs add column if not exists avatar_url text;
alter table public.chefs add column if not exists points integer default 0;
alter table public.chefs add column if not exists age integer;
alter table public.chefs add column if not exists age_group text;
alter table public.chefs add column if not exists chef_rank integer;
alter table public.chefs add column if not exists created_at timestamptz default now();

update public.chefs set points = coalesce(points, 0);

-- league болған кезде ғана (бағана жоқ болса, сұрау құралмайды — EXECUTE арқылы)
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'chefs' and column_name = 'league'
  ) then
    execute $mig$
      update public.chefs c
      set age_group = case lower(trim(both from coalesce(c.league::text, '')))
          when 'gold' then '18-25'
          when 'silver' then '25-40'
          when 'bronze' then '40plus'
          when 'diamond' then '18-25'
          else null
        end
      where c.age_group is null or trim(both from c.age_group) = ''
    $mig$;
  end if;
end $$;

update public.chefs
set age_group = '25-40'
where age_group is null or trim(both from age_group) = ''
   or age_group not in ('18-25', '25-40', '40plus');

update public.chefs set age = 30 where age is null or age < 18 or age > 99;
update public.chefs set chef_rank = 1 where chef_rank is null;
update public.chefs set created_at = now() where created_at is null;

alter table public.chefs alter column points drop default;
alter table public.chefs alter column points set not null;
alter table public.chefs alter column points set default 0;

alter table public.chefs alter column age set not null;
alter table public.chefs alter column age set default 30;

alter table public.chefs alter column age_group set not null;
alter table public.chefs alter column age_group set default '25-40';

alter table public.chefs alter column chef_rank set not null;
alter table public.chefs alter column chef_rank set default 1;

alter table public.chefs alter column created_at set not null;
alter table public.chefs alter column created_at set default now();

alter table public.chefs drop constraint if exists chefs_league_check;

alter table public.chefs drop constraint if exists chefs_age_group_check;
alter table public.chefs add constraint chefs_age_group_check
  check (age_group in ('18-25', '25-40', '40plus'));

alter table public.chefs drop constraint if exists chefs_age_check;
alter table public.chefs add constraint chefs_age_check
  check (age >= 18 and age <= 99);

-- Еск unique (мысалы league + chef_rank; Supabase аттары өзгеруі мүмкін — pg_constraint бойынша)
do $$
declare
  r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    join pg_class t on c.conrelid = t.oid
    join pg_namespace n on t.relnamespace = n.oid
    where n.nspname = 'public'
      and t.relname = 'chefs'
      and c.contype = 'u'
      and pg_get_constraintdef(c.oid) ilike '%league%'
  loop
    execute format('alter table public.chefs drop constraint %I', r.conname);
  end loop;
end $$;

do $$
begin
  -- create table жоғарыда бұл constraint қосуы мүмкін; қайта орындауда pg 42P07 (relation ... already exists) береді — exception емес, алдын ала тексеру
  if not exists (
    select 1
    from pg_constraint c
    join pg_class t on c.conrelid = t.oid
    join pg_namespace n on t.relnamespace = n.oid
    where n.nspname = 'public'
      and t.relname = 'chefs'
      and c.conname = 'chefs_age_group_chef_rank_key'
  ) then
    begin
      alter table public.chefs
        add constraint chefs_age_group_chef_rank_key unique (age_group, chef_rank);
    exception
      when unique_violation then
        raise notice 'chefs: age_group + chef_rank қайталанушылығы бар — жолдарды түзетіп қайта орындарыңыз';
      when duplicate_table then
        null; -- ат қазіргі constraint/index арқылы бұрыннан бар (pg SQLSTATE 42P07; duplicate_object емес)
    end;
  end if;
end $$;

-- league бағанасы әлі бар болса: NULL жолдарды age_group бойынша толтыру + жаңа жолдарда автоматтығы
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'chefs' and column_name = 'league'
  ) then
    update public.chefs c
    set age_group = case lower(trim(both from coalesce(c.league::text, '')))
      when 'gold' then '18-25'
      when 'silver' then '25-40'
      when 'bronze' then '40plus'
      when 'diamond' then '18-25'
      else coalesce(nullif(trim(both from c.age_group), ''), '25-40')
    end
    where c.age_group is null
      or trim(both from c.age_group) = ''
      or c.age_group not in ('18-25', '25-40', '40plus');

    update public.chefs c
    set league = case c.age_group
      when '18-25' then 'gold'
      when '25-40' then 'silver'
      when '40plus' then 'bronze'
      else 'silver'
    end
    where c.league is null;

    create or replace function public.chefs_sync_league_age_group()
    returns trigger
    language plpgsql
    as $fn$
    begin
      if new.age_group is null
        or trim(both from new.age_group) = ''
        or new.age_group not in ('18-25', '25-40', '40plus')
      then
        new.age_group := case lower(trim(both from coalesce(new.league::text, '')))
          when 'gold' then '18-25'
          when 'silver' then '25-40'
          when 'bronze' then '40plus'
          when 'diamond' then '18-25'
          else '25-40'
        end;
      end if;

      if new.league is null or trim(both from new.league::text) = '' then
        new.league := case new.age_group
          when '18-25' then 'gold'
          when '25-40' then 'silver'
          when '40plus' then 'bronze'
          else 'silver'
        end;
      end if;

      return new;
    end;
    $fn$;

    drop trigger if exists chefs_sync_league_age_group on public.chefs;
    create trigger chefs_sync_league_age_group
      before insert or update on public.chefs
      for each row
      execute procedure public.chefs_sync_league_age_group();
  end if;
end $$;

create index if not exists idx_chefs_age_group_rank on public.chefs (age_group, chef_rank);
create index if not exists idx_chefs_points on public.chefs (points desc);

alter table public.chefs enable row level security;

drop policy if exists "Рұқсат: chefs оқу" on public.chefs;
create policy "Рұқсат: chefs оқу"
  on public.chefs
  for select
  to anon, authenticated
  using (true);

-- Турнирге тіркелген қатысушыны рейтингке қосу (сайт JS: rpc append_tournament_chef).
-- Тікелей insert жасауға RLS рұқсат етпейді; тек осы SECURITY DEFINER функциясы арқылы.
create or replace function public.append_tournament_chef(p_full_name text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  r int;
begin
  if p_full_name is null or length(trim(both from p_full_name)) < 2 then
    return false;
  end if;
  select coalesce(max(chef_rank), 0) + 1 into r from public.chefs where age_group = '25-40';
  insert into public.chefs (full_name, avatar_url, points, age, age_group, chef_rank)
  values (trim(both from p_full_name), null, 0, 30, '25-40', r);
  return true;
exception
  when unique_violation then
    return false;
end;
$$;

revoke execute on function public.append_tournament_chef(text) from anon, authenticated;
revoke execute on function public.append_tournament_chef(text) from public;

-- ─── Тіркелу кестесі + рейтинг өтінімі (Supabase Auth жоқ, auth.users жоқ) ─
-- Егер site_settings бұрын басқа бағандармен құрылған болса, қайта құру керек
-- (иначе insert ... (key, value) қате береді).
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'site_settings'
  )
  and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'site_settings'
      and column_name = 'key'
  ) then
    execute 'drop table public.site_settings cascade';
  end if;
end $$;

create table if not exists public.site_settings (
  key text primary key,
  value text not null
);

insert into public.site_settings (key, value)
values ('admin_rpc_secret', 'chef7net')
on conflict (key) do nothing;

-- Құпияны админ панельдегі кіру құпыиясымен үйлестіріңіз (өзгерту: update site_settings ...).

drop table if exists public.chef_rating_requests cascade;

create table public.chef_rating_requests (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations (id) on delete cascade,
  full_name text not null,
  phone_number text not null,
  age_group text not null default '25-40' check (age_group in ('18-25', '25-40', '40plus')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists idx_chef_rating_requests_pending on public.chef_rating_requests (status, created_at);

create unique index if not exists chef_rating_requests_one_pending
  on public.chef_rating_requests (registration_id)
  where status = 'pending';

alter table public.chefs add column if not exists registration_id uuid;

create unique index if not exists chefs_registration_id_uq
  on public.chefs (registration_id)
  where registration_id is not null;

alter table public.chef_rating_requests enable row level security;
alter table public.chef_rating_requests add column if not exists age_group text default '25-40';
alter table public.chef_rating_requests drop constraint if exists chef_rating_requests_age_group_check;
alter table public.chef_rating_requests add constraint chef_rating_requests_age_group_check
  check (age_group in ('18-25', '25-40', '40plus'));

drop function if exists public.register_tournament_participant(text, text, text, text);

create or replace function public.register_tournament_participant(
  p_full_name text,
  p_phone text,
  p_password text,
  p_age_group text default '25-40'
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_full text;
  v_phone text;
  v_id uuid;
  parts text[];
  family text;
  given text;
  v_age_group text;
begin
  v_full := trim(both from coalesce(p_full_name, ''));
  v_age_group := trim(both from coalesce(p_age_group, '25-40'));
  v_phone := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if left(v_phone, 1) = '8' then
    v_phone := '7' || substring(v_phone from 2);
  end if;
  if left(v_phone, 1) <> '7' then
    v_phone := '7' || v_phone;
  end if;
  v_phone := left(v_phone, 11);
  if length(v_full) < 2 then
    return jsonb_build_object('ok', false, 'error', 'invalid_name');
  end if;
  if length(v_phone) <> 11 then
    return jsonb_build_object('ok', false, 'error', 'invalid_phone');
  end if;
  if p_password is null or length(p_password) < 8 then
    return jsonb_build_object('ok', false, 'error', 'invalid_password');
  end if;
  if v_age_group not in ('18-25', '25-40', '40plus') then
    v_age_group := '25-40';
  end if;
  if exists (
    select 1
    from public.registrations r
    where left(
      case
        when left(regexp_replace(coalesce(r.phone_number, ''), '\D', '', 'g'), 1) = '8'
          then '7' || substring(regexp_replace(coalesce(r.phone_number, ''), '\D', '', 'g') from 2)
        when left(regexp_replace(coalesce(r.phone_number, ''), '\D', '', 'g'), 1) <> '7'
          then '7' || regexp_replace(coalesce(r.phone_number, ''), '\D', '', 'g')
        else regexp_replace(coalesce(r.phone_number, ''), '\D', '', 'g')
      end,
      11
    ) = v_phone
  ) then
    return jsonb_build_object('ok', false, 'error', 'duplicate_phone');
  end if;
  parts := regexp_split_to_array(v_full, '\s+');
  family := nullif(coalesce(parts[1], ''), '');
  given := nullif(case
    when array_length(parts, 1) > 1 then array_to_string(parts[2:array_length(parts, 1)], ' ')
    else ''
  end, '');
  insert into public.registrations (full_name, phone_number, family_name, given_name, password_hash, age_group)
  values (
    v_full,
    v_phone,
    family,
    given,
    crypt(p_password, gen_salt('bf')),
    v_age_group
  )
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'duplicate_phone');
end;
$$;

create or replace function public.login_tournament_participant(p_phone text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec public.registrations%rowtype;
begin
  select * into rec
  from public.registrations
  where left(
    case
      when left(regexp_replace(coalesce(phone_number, ''), '\D', '', 'g'), 1) = '8'
        then '7' || substring(regexp_replace(coalesce(phone_number, ''), '\D', '', 'g') from 2)
      when left(regexp_replace(coalesce(phone_number, ''), '\D', '', 'g'), 1) <> '7'
        then '7' || regexp_replace(coalesce(phone_number, ''), '\D', '', 'g')
      else regexp_replace(coalesce(phone_number, ''), '\D', '', 'g')
    end,
    11
  ) = left(
    case
      when left(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 1) = '8'
        then '7' || substring(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g') from 2)
      when left(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 1) <> '7'
        then '7' || regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')
      else regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')
    end,
    11
  );
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null or rec.password_hash = '' then
    return jsonb_build_object('ok', false, 'error', 'no_password');
  end if;
  if rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'bad_password');
  end if;
  return jsonb_build_object(
    'ok', true,
    'participant_id', rec.id,
    'id', rec.id,
    'full_name', rec.full_name,
    'phone_number', rec.phone_number,
    'family_name', rec.family_name,
    'given_name', rec.given_name
  );
end;
$$;

create or replace function public.my_chef_rating_requests(p_registration_id uuid, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec record;
  j jsonb;
begin
  select r.id, r.full_name, r.phone_number, r.family_name, r.given_name, r.password_hash
    into rec
  from public.registrations r
  where r.id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null
     or rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC), '[]'::jsonb) into j
  from (
    select q.id, q.registration_id, q.full_name, q.phone_number, q.status, q.created_at, q.reviewed_at
    from public.chef_rating_requests q
    where q.registration_id = rec.id
  ) x;
  return jsonb_build_object(
    'ok', true,
    'profile', jsonb_build_object(
      'id', rec.id,
      'full_name', rec.full_name,
      'phone_number', rec.phone_number,
      'family_name', rec.family_name,
      'given_name', rec.given_name
    ),
    'requests', j
  );
end;
$$;

create or replace function public.submit_chef_rating_request(p_registration_id uuid, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec record;
  ins_id uuid;
begin
  select r.id, r.full_name, r.phone_number, r.password_hash, r.age_group
    into rec
  from public.registrations r
  where r.id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null
     or rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if exists (
    select 1 from public.chef_rating_requests q
    where q.registration_id = rec.id and q.status = 'pending'
  ) then
    return jsonb_build_object('ok', false, 'error', 'already_pending');
  end if;
  insert into public.chef_rating_requests (registration_id, full_name, phone_number)
  values (rec.id, rec.full_name, rec.phone_number)
  returning id into ins_id;
  return jsonb_build_object('ok', true, 'id', ins_id);
end;
$$;

grant execute on function public.register_tournament_participant(text, text, text, text) to anon, authenticated;
grant execute on function public.login_tournament_participant(text, text) to anon, authenticated;
grant execute on function public.my_chef_rating_requests(uuid, text) to anon, authenticated;

create or replace function public.admin_list_rating_requests(p_secret text)
returns setof public.chef_rating_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return;
  end if;
  return query
    select r.*
    from public.chef_rating_requests r
    where r.status = 'pending'
    order by r.created_at asc;
end;
$$;

create or replace function public.admin_approve_rating_request(p_request_id uuid, p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  rec public.chef_rating_requests;
  r int;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return false;
  end if;

  select * into rec
  from public.chef_rating_requests
  where id = p_request_id and status = 'pending';

  if not found then
    return false;
  end if;

  if exists (select 1 from public.chefs c where c.registration_id = rec.registration_id) then
    update public.chef_rating_requests
      set status = 'approved', reviewed_at = now()
    where id = p_request_id;
    return true;
  end if;

  select coalesce(max(chef_rank), 0) + 1 into r from public.chefs where age_group = '25-40';
  insert into public.chefs (full_name, avatar_url, points, age, age_group, chef_rank, registration_id)
  values (rec.full_name, null, 0, 30, '25-40', r, rec.registration_id);

  update public.chef_rating_requests
    set status = 'approved', reviewed_at = now()
  where id = p_request_id;
  return true;
exception
  when unique_violation then
    return false;
end;
$$;

create or replace function public.admin_reject_rating_request(p_request_id uuid, p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return false;
  end if;
  update public.chef_rating_requests
    set status = 'rejected', reviewed_at = now()
  where id = p_request_id and status = 'pending';
  return found;
end;
$$;

grant execute on function public.admin_list_rating_requests(text) to anon, authenticated;
grant execute on function public.admin_approve_rating_request(uuid, text) to anon, authenticated;
grant execute on function public.admin_reject_rating_request(uuid, text) to anon, authenticated;

-- league дерегі age_group-қа көшірілді; бағананы өшірсеңіз болады:
-- alter table public.chefs drop column if exists league;

-- ─── Шеф-арсенал (товары / shop) ─────────────────────────────────
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  price_kzt integer not null check (price_kzt >= 0),
  image_url text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.products add column if not exists description text;
alter table public.products add column if not exists composition text;
alter table public.products add column if not exists old_price_kzt integer;
alter table public.products add column if not exists badge text;

alter table public.products drop constraint if exists products_old_price_ok;
alter table public.products add constraint products_old_price_ok
  check (old_price_kzt is null or old_price_kzt >= price_kzt);

alter table public.products enable row level security;

drop policy if exists "Рұқсат: products оқу" on public.products;
create policy "Рұқсат: products оқу"
  on public.products
  for select
  to anon, authenticated
  using (true);

-- Каталог шеф-арсенал: санаттар және тауар санаты + слот главной (1–8)
create table if not exists public.product_categories (
  slug text primary key constraint product_categories_slug_format check (
    slug ~ '^[a-z][a-z0-9_-]{0,47}$'
  ),
  title text not null,
  sort_order integer not null default 0
);

alter table public.product_categories enable row level security;
drop policy if exists "Рұқсат: product_categories оқу" on public.product_categories;
create policy "Рұқсат: product_categories оқу"
  on public.product_categories
  for select
  to anon, authenticated
  using (true);

insert into public.product_categories (slug, title, sort_order)
values ('knives', 'Ножи', 1), ('sets', 'Наборы', 2), ('accessories', 'Аксессуары', 3)
on conflict (slug) do nothing;

alter table public.products add column if not exists category_slug text references public.product_categories (slug)
  on delete set null;
alter table public.products add column if not exists home_slot integer;

alter table public.products drop constraint if exists products_home_slot_range;
alter table public.products add constraint products_home_slot_range
  check (home_slot is null or (home_slot >= 1 and home_slot <= 8));

drop index if exists public.products_home_slot_unique;
create unique index products_home_slot_unique on public.products (home_slot)
  where home_slot is not null;

-- ─── Админ: категории каталога (полная замена списка) ───
create or replace function public.admin_sync_product_categories(p_secret text, p_items jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  el jsonb;
  v_slug text;
  v_title text;
  v_sort integer;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return false;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return false;
  end if;

  delete from public.product_categories where true;

  for el in select jsonb_array_elements(p_items)
  loop
    v_slug := lower(regexp_replace(nullif(trim(coalesce(el->>'slug', '')), ''), '\s+', '-', 'g'));
    v_title := nullif(trim(el->>'title'), '');
    if v_slug is null or v_slug !~ '^[a-z][a-z0-9_-]{0,47}$' or v_title is null then
      continue;
    end if;
    begin
      v_sort := coalesce(nullif(trim(el->>'sort_order'), '')::integer, 0);
    exception when others then
      v_sort := 0;
    end;
    insert into public.product_categories (slug, title, sort_order)
    values (v_slug, v_title, v_sort);
  end loop;

  return (select count(*)::int >= 1 from public.product_categories);
end;
$$;

grant execute on function public.admin_sync_product_categories(text, jsonb) to anon, authenticated;

-- ─── Лигалар (chefs.age_group FK алдында міндетті) ─────────────────
create table if not exists public.league_configs (
  slug text primary key,
  title text not null,
  subtitle text,
  age_min integer not null default 18,
  age_max integer not null default 99,
  theme text not null default 'gold',
  accent_color text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint league_configs_age_range check (age_min >= 0 and age_min <= 120 and age_max >= 0 and age_max <= 120 and age_max >= age_min),
  constraint league_configs_theme_slug check (theme ~ '^[a-z][a-z0-9_-]{0,31}$')
);

insert into public.league_configs (slug, title, subtitle, age_min, age_max, theme, sort_order)
values
  ('18-25', 'Золотая лига', '18–25 лет', 18, 25, 'gold', 1),
  ('25-40', 'Серебряная лига', '25–40 лет', 25, 40, 'silver', 2),
  ('40plus', 'Бронзовая лига', '40+ лет', 40, 99, 'bronze', 3)
on conflict (slug) do nothing;

-- ─── Демо деректер (қайта толтыру: барлық аспаздарды тазалау) ───────
delete from public.chefs where true;

insert into public.chefs (full_name, avatar_url, points, age, age_group, chef_rank) values
  -- 18–25
  ('Данияр К.', 'https://images.unsplash.com/photo-1577219491135-ce391730f7e3?auto=format&fit=crop&w=200&q=80', 9420, 22, '18-25', 1),
  ('Мадина К.', 'https://images.unsplash.com/photo-1607631568027-789e08851cf0?auto=format&fit=crop&w=200&q=80', 9050, 24, '18-25', 2),
  ('Нурбек А.', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=85', 8780, 23, '18-25', 3),
  ('Айжан С.', 'https://images.unsplash.com/photo-1598554470255-463c8b17abb3?auto=format&fit=crop&w=200&q=80', 8310, 21, '18-25', 4),
  -- 25–40
  ('Иван Иванов', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=640&q=85', 15200, 34, '25-40', 1),
  ('Айдар Ермеков', 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=640&q=85', 14850, 31, '25-40', 2),
  ('Алексей Смирнов', 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=640&q=85', 14600, 29, '25-40', 3),
  ('Смирнов А.', 'https://images.unsplash.com/photo-1470337458703-464a1a5ddb73?auto=format&fit=crop&w=200&q=80', 12450, 27, '25-40', 4),
  ('Петров К.', 'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=200&q=80', 11980, 36, '25-40', 5),
  ('Айгуль Н.', 'https://images.unsplash.com/photo-1598554470255-463c8b17abb3?auto=format&fit=crop&w=200&q=80', 11200, 38, '25-40', 6),
  -- 40+
  ('Ерлан С.', 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=400&q=85', 9200, 51, '40plus', 1),
  ('Айдар Е.', 'https://images.unsplash.com/photo-1598554470255-463c8b17abb3?auto=format&fit=crop&w=200&q=80', 8850, 45, '40plus', 2),
  ('Марат Т.', 'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=200&q=80', 8520, 48, '40plus', 3),
  ('Гульнар Р.', 'https://images.unsplash.com/photo-1607631568027-789e08851cf0?auto=format&fit=crop&w=200&q=80', 7980, 52, '40plus', 4);

-- products
insert into public.products (title, price_kzt, old_price_kzt, image_url, sort_order, description, composition, badge)
select v.title, v.price_kzt, v.old_price_kzt, v.image_url, v.sort_order, v.description, v.composition, v.badge
from (values
  ('Нож Gyuto, дамасская сталь (японский стиль)', 25000, 32000, 'https://images.unsplash.com/photo-1593618998160-e34014e675d4?auto=format&fit=crop&w=900&q=80', 1,
   'Универсальный шеф-нож Gyuto: нарезка рыбы, мяса и овощей. Дамасская сталь, комфортная рукоять, стойкая острота.',
   E'Сталь — многослойная дамасская\nДлина лезвия — 210 мм\nТвёрдость — 60–62 HRC\nВес — ~180 г',
   'Gyuto'),
  ('Премиум набор ножей', 18000, 24000, 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=900&q=80', 2,
   'Подборка из трёх ножей для основных операций на кухне. Подставка и блок в комплекте по запросу.',
   E'В составе — 3 ножа\nМатериал — нержавеющая сталь премиум-класса\nУход — только ручная мойка\nГарантия — 24 мес.',
   'Премиум'),
  ('Профессиональный наржавесталь', 3500, null, 'https://images.unsplash.com/photo-1585515320310-259814833e62?auto=format&fit=crop&w=900&q=80', 3,
   'Лёгкий кухонный нож из нержавеющей стали для ежедневной работы. Оптимальное соотношение цена/качество.',
   E'Сталь — нержавеющая\nТип — повседневный (utility)\nЗаточка — классическая V-образная\nУход — без ПММ',
   'Профессиональный'),
  ('Специализованный эргономичиск, сколизовшающий кожа', 12000, 15000, 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&w=900&q=80', 4,
   'Специализированная модель с выраженной эргономикой рукоятки. Снижает усталость при длительной нарезке.',
   E'Рукоять — эргономичный полимер\nБаланс — к лезвию\nПокрытие — антискольжение\nСталь — кованая',
   'Эргономика')
) as v(title, price_kzt, old_price_kzt, image_url, sort_order, description, composition, badge)
where not exists (select 1 from public.products limit 1);

-- Демодағы тауарларға санат және главнаядағы слоттар (батч тек бос кестеде үшін де жұмыс істейді)
update public.products set category_slug = 'knives', home_slot = 1 where sort_order = 1;
update public.products set category_slug = 'sets', home_slot = 2 where sort_order = 2;
update public.products set category_slug = 'knives', home_slot = 3 where sort_order = 3;
update public.products set category_slug = 'accessories', home_slot = 4 where sort_order = 4;

-- ─── Storage: товар суреттері (анық URL products.image_url ішінде) ───
insert into storage.buckets (id, name, public, file_size_limit)
values ('product-images', 'product-images', true, 10485760)
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit;

drop policy if exists "chef_product_images_read" on storage.objects;
create policy "chef_product_images_read"
  on storage.objects for select
  to public
  using (bucket_id = 'product-images');

drop policy if exists "chef_product_images_upload" on storage.objects;
create policy "chef_product_images_upload"
  on storage.objects for insert
  to public
  with check (bucket_id = 'product-images');

-- ─── Storage: профиль аватарлары (кабинеттен жүктеу) ───
insert into storage.buckets (id, name, public, file_size_limit)
values ('profile-avatars', 'profile-avatars', true, 5242880)
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit;

drop policy if exists "chef_profile_avatars_read" on storage.objects;
create policy "chef_profile_avatars_read"
  on storage.objects for select
  to public
  using (bucket_id = 'profile-avatars');

drop policy if exists "chef_profile_avatars_upload" on storage.objects;
create policy "chef_profile_avatars_upload"
  on storage.objects for insert
  to public
  with check (bucket_id = 'profile-avatars');

drop policy if exists "chef_profile_avatars_update" on storage.objects;
create policy "chef_profile_avatars_update"
  on storage.objects for update
  to public
  using (bucket_id = 'profile-avatars')
  with check (bucket_id = 'profile-avatars');

-- ─── Админ: товарлар тізімін толық ауыстыру (secret = site_settings.admin_rpc_secret) ───
create or replace function public.admin_sync_products(p_secret text, p_items jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  el jsonb;
  v_id uuid;
  v_title text;
  v_price integer;
  v_old integer;
  v_url text;
  v_sort integer;
  v_desc text;
  v_comp text;
  v_badge text;
  v_cat text;
  v_home integer;
  used_slots integer[] := array[]::integer[];
  uuid_re text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return false;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return false;
  end if;

  delete from public.products where true;

  for el in select jsonb_array_elements(p_items)
  loop
    v_title := nullif(trim(el->>'title'), '');
    v_url := nullif(trim(el->>'image_url'), '');
    if v_title is null or v_url is null then
      continue;
    end if;

    begin
      v_price := coalesce(nullif(trim(el->>'price_kzt'), '')::integer, 0);
    exception when others then
      v_price := 0;
    end;
    if v_price < 0 then
      v_price := 0;
    end if;

    v_old := null;
    if (el->'old_price_kzt') is not null and jsonb_typeof(el->'old_price_kzt') <> 'null' then
      begin
        v_old := nullif(trim(el->>'old_price_kzt'), '')::integer;
      exception when others then
        v_old := null;
      end;
    end if;
    if v_old is not null and v_old < v_price then
      v_old := null;
    end if;

    begin
      v_sort := coalesce(nullif(trim(el->>'sort_order'), '')::integer, 0);
    exception when others then
      v_sort := 0;
    end;

    v_desc := nullif(trim(el->>'description'), '');
    v_comp := nullif(trim(el->>'composition'), '');
    v_badge := nullif(trim(el->>'badge'), '');

    v_cat := lower(regexp_replace(nullif(trim(coalesce(el->>'category_slug', '')), ''), '\s+', '-', 'g'));
    if v_cat = '' then
      v_cat := null;
    end if;
    if v_cat is not null and not exists (select 1 from public.product_categories pc where pc.slug = v_cat limit 1) then
      v_cat := null;
    end if;

    v_home := null;
    begin
      if coalesce(nullif(trim(coalesce(el->>'home_slot', '')), ''), '') <> '' then
        v_home := (trim(coalesce(el->>'home_slot', '')))::integer;
      end if;
    exception when others then
      v_home := null;
    end;
    if v_home is not null and (v_home < 1 or v_home > 8) then
      v_home := null;
    end if;
    if v_home is not null then
      if v_home = any (used_slots) then
        v_home := null;
      else
        used_slots := array_append(used_slots, v_home);
      end if;
    end if;

    if nullif(trim(el->>'id'), '') is not null and (el->>'id') ~* uuid_re then
      v_id := (el->>'id')::uuid;
    else
      v_id := gen_random_uuid();
    end if;

    insert into public.products (id, title, price_kzt, old_price_kzt, image_url, sort_order, description, composition, badge, category_slug, home_slot)
    values (v_id, v_title, v_price, v_old, v_url, v_sort, v_desc, v_comp, v_badge, v_cat, v_home);
  end loop;

  return true;
end;
$$;

grant execute on function public.admin_sync_products(text, jsonb) to anon, authenticated;

-- ─── Лиги: атау, подзаголовок, жас аралығы, тема (админ панельден) ─────────
-- (кесте demo деректер алдында да құрылған — create if not exists)
create table if not exists public.league_configs (
  slug text primary key,
  title text not null,
  subtitle text,
  age_min integer not null default 18,
  age_max integer not null default 99,
  theme text not null default 'gold',
  accent_color text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint league_configs_age_range check (age_min >= 0 and age_min <= 120 and age_max >= 0 and age_max <= 120 and age_max >= age_min),
  constraint league_configs_theme_slug check (theme ~ '^[a-z][a-z0-9_-]{0,31}$')
);

insert into public.league_configs (slug, title, subtitle, age_min, age_max, theme, sort_order)
values
  ('18-25', 'Золотая лига', '18–25 лет', 18, 25, 'gold', 1),
  ('25-40', 'Серебряная лига', '25–40 лет', 25, 40, 'silver', 2),
  ('40plus', 'Бронзовая лига', '40+ лет', 40, 99, 'bronze', 3)
on conflict (slug) do nothing;

insert into public.site_settings (key, value)
values ('default_new_chef_league_slug', '25-40')
on conflict (key) do nothing;

insert into public.league_configs (slug, title, subtitle, age_min, age_max, theme, sort_order)
select distinct c.age_group,
  coalesce(c.age_group, 'лига'),
  '',
  18,
  99,
  'gold',
  100
from public.chefs c
where c.age_group is not null
  and trim(both from c.age_group) <> ''
  and not exists (select 1 from public.league_configs l where l.slug = c.age_group)
on conflict (slug) do nothing;

alter table public.chefs drop constraint if exists chefs_age_group_check;

alter table public.chefs drop constraint if exists chefs_age_group_fk;

alter table public.chefs
  add constraint chefs_age_group_fk
  foreign key (age_group) references public.league_configs (slug)
  on update cascade
  on delete restrict;

alter table public.league_configs enable row level security;

drop policy if exists "Рұқсат: league_configs оқу" on public.league_configs;

create policy "Рұқсат: league_configs оқу"
  on public.league_configs
  for select
  to anon, authenticated
  using (true);

create or replace function public.resolve_new_chef_league_slug()
returns text
language plpgsql
stable
set search_path = public
as $$
declare
  s text;
begin
  select ssett.value into s
  from public.site_settings ssett
  where ssett.key = 'default_new_chef_league_slug';
  if s is not null and trim(both from s) <> '' and exists (
    select 1 from public.league_configs l where l.slug = trim(both from s)
  ) then
    return trim(both from s);
  end if;
  select l.slug into s from public.league_configs l order by l.sort_order asc limit 1;
  return coalesce(s, '25-40');
end;
$$;

create or replace function public.admin_sync_league_configs(p_secret text, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  el jsonb;
  v_slug text;
  v_title text;
  v_sub text;
  v_min int;
  v_max int;
  v_theme text;
  v_accent text;
  v_raw text;
  v_sort int;
  wanted text[] := array[]::text[];
  old_slug text;
  slug_re text := '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$';
  theme_re text := '^[a-z][a-z0-9_-]{0,31}$';
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'bad_payload');
  end if;

  for el in select jsonb_array_elements(p_items)
  loop
    v_slug := lower(trim(both from coalesce(el->>'slug', '')));
    if v_slug is null or v_slug !~ slug_re then
      return jsonb_build_object('ok', false, 'error', 'bad_slug:' || coalesce(v_slug, ''));
    end if;
    v_title := nullif(trim(both from coalesce(el->>'title', '')), '');
    if v_title is null then
      return jsonb_build_object('ok', false, 'error', 'title_required:' || v_slug);
    end if;
    v_sub := nullif(trim(both from coalesce(el->>'subtitle', '')), '');
    begin
      v_min := coalesce(nullif(trim(both from coalesce(el->>'age_min', '')), '')::integer, 18);
    exception when others then
      v_min := 18;
    end;
    begin
      v_max := coalesce(nullif(trim(both from coalesce(el->>'age_max', '')), '')::integer, 99);
    exception when others then
      v_max := 99;
    end;
    if v_min < 0 or v_max < v_min or v_max > 120 then
      return jsonb_build_object('ok', false, 'error', 'bad_age:' || v_slug);
    end if;
    v_theme := lower(trim(both from coalesce(el->>'theme', 'gold')));
    if v_theme is null or v_theme !~ theme_re then
      v_theme := 'gold';
    end if;
    v_accent := null;
    v_raw := nullif(lower(trim(both from coalesce(el->>'accent_color', ''))), '');
    if v_raw is not null then
      if v_raw ~ '^#[0-9a-f]{6}$' then
        v_accent := v_raw;
      elsif v_raw ~ '^#[0-9a-f]{3}$' then
        v_accent := '#' ||
          substr(v_raw, 2, 1) || substr(v_raw, 2, 1) ||
          substr(v_raw, 3, 1) || substr(v_raw, 3, 1) ||
          substr(v_raw, 4, 1) || substr(v_raw, 4, 1);
      end if;
    end if;
    begin
      v_sort := coalesce(nullif(trim(both from coalesce(el->>'sort_order', '')), '')::integer, 0);
    exception when others then
      v_sort := 0;
    end;

    insert into public.league_configs (slug, title, subtitle, age_min, age_max, theme, accent_color, sort_order)
    values (v_slug, v_title, v_sub, v_min, v_max, v_theme, v_accent, v_sort)
    on conflict (slug) do update set
      title = excluded.title,
      subtitle = excluded.subtitle,
      age_min = excluded.age_min,
      age_max = excluded.age_max,
      theme = excluded.theme,
      accent_color = excluded.accent_color,
      sort_order = excluded.sort_order;

    wanted := array_append(wanted, v_slug);
  end loop;

  if coalesce(array_length(wanted, 1), 0) = 0 then
    return jsonb_build_object('ok', false, 'error', 'empty');
  end if;

  for old_slug in
    select l.slug from public.league_configs l where not (l.slug = any (wanted))
  loop
    if exists (select 1 from public.chefs c where c.age_group = old_slug) then
      return jsonb_build_object(
        'ok',
        false,
        'error',
        'in_use:' || old_slug
      );
    end if;
    delete from public.league_configs where slug = old_slug;
  end loop;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_set_default_new_chef_league_slug(p_secret text, p_slug text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  s text;
begin
  select ss.value into expected from public.site_settings ss where ss.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return false;
  end if;
  s := trim(both from coalesce(p_slug, ''));
  if s = '' or not exists (select 1 from public.league_configs l where l.slug = s) then
    return false;
  end if;
  insert into public.site_settings (key, value)
  values ('default_new_chef_league_slug', s)
  on conflict (key) do update set value = excluded.value;
  return true;
end;
$$;

grant execute on function public.admin_sync_league_configs(text, jsonb) to anon, authenticated;
grant execute on function public.admin_set_default_new_chef_league_slug(text, text) to anon, authenticated;

create or replace function public.append_tournament_chef(p_full_name text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  r int;
  g text;
begin
  if p_full_name is null or length(trim(both from p_full_name)) < 2 then
    return false;
  end if;
  g := public.resolve_new_chef_league_slug();
  select coalesce(max(chef_rank), 0) + 1 into r from public.chefs where age_group = g;
  insert into public.chefs (full_name, avatar_url, points, age, age_group, chef_rank)
  values (trim(both from p_full_name), null, 0, 30, g, r);
  return true;
exception
  when unique_violation then
    return false;
end;
$$;

create or replace function public.admin_approve_rating_request(p_request_id uuid, p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  rec record;
  r int;
  g text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return false;
  end if;

  select * into rec
  from public.chef_rating_requests
  where id = p_request_id and status = 'pending';

  if not found then
    return false;
  end if;

  if exists (select 1 from public.chefs c where c.registration_id = rec.registration_id) then
    update public.chef_rating_requests
      set status = 'approved', reviewed_at = now()
    where id = p_request_id;
    return true;
  end if;

  g := public.resolve_new_chef_league_slug();
  select coalesce(max(chef_rank), 0) + 1 into r from public.chefs where age_group = g;
  insert into public.chefs (full_name, avatar_url, points, age, age_group, chef_rank, registration_id)
  values (rec.full_name, null, 0, 30, g, r, rec.registration_id);

  update public.chef_rating_requests
    set status = 'approved', reviewed_at = now()
  where id = p_request_id;
  return true;
exception
  when unique_violation then
    return false;
end;
$$;

-- ─── Миграция: league_configs — accent_color, тема = slug (не тек gold/silver/bronze) ─
alter table public.league_configs add column if not exists accent_color text;
alter table public.league_configs drop constraint if exists league_configs_theme_ok;
alter table public.league_configs drop constraint if exists league_configs_theme_slug;
alter table public.league_configs
  add constraint league_configs_theme_slug check (theme ~ '^[a-z][a-z0-9_-]{0,31}$');

-- ─── Статистика: клики «Написать в WhatsApp» по поварам ───────────────────
create table if not exists public.chef_contact_events (
  id uuid primary key default gen_random_uuid(),
  chef_id uuid references public.chefs (id) on delete set null,
  event_type text not null default 'whatsapp_click',
  source text,
  created_at timestamptz not null default now(),
  constraint chef_contact_events_type_ok check (event_type in ('whatsapp_click', 'profile_open'))
);

create index if not exists idx_chef_contact_events_chef_created on public.chef_contact_events (chef_id, created_at desc);
create index if not exists idx_chef_contact_events_created on public.chef_contact_events (created_at desc);

alter table public.chef_contact_events enable row level security;

create or replace function public.log_chef_contact_event(
  p_chef_id uuid,
  p_event_type text default 'whatsapp_click',
  p_source text default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_src text;
begin
  if p_chef_id is null then
    return false;
  end if;
  if not exists (select 1 from public.chefs c where c.id = p_chef_id) then
    return false;
  end if;
  v_type := lower(trim(both from coalesce(p_event_type, 'whatsapp_click')));
  if v_type not in ('whatsapp_click', 'profile_open') then
    v_type := 'whatsapp_click';
  end if;
  v_src := nullif(trim(both from coalesce(p_source, '')), '');
  if v_src is not null and length(v_src) > 48 then
    v_src := left(v_src, 48);
  end if;
  insert into public.chef_contact_events (chef_id, event_type, source)
  values (p_chef_id, v_type, v_src);
  return true;
exception when others then
  return false;
end;
$$;

create or replace function public.admin_chef_contact_stats(p_secret text, p_days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  since timestamptz;
  d int;
  total_clicks int;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  d := greatest(1, least(coalesce(p_days, 30), 365));
  since := now() - (d || ' days')::interval;

  select count(*)::int into total_clicks
  from public.chef_contact_events e
  where e.created_at >= since and e.event_type = 'whatsapp_click';

  return jsonb_build_object(
    'ok', true,
    'days', d,
    'whatsapp_clicks', total_clicks,
    'by_day', coalesce((
      select jsonb_agg(jsonb_build_object('day', day::text, 'n', n) order by day)
      from (
        select (e.created_at at time zone 'Asia/Almaty')::date as day, count(*)::int as n
        from public.chef_contact_events e
        where e.created_at >= since and e.event_type = 'whatsapp_click'
        group by 1
      ) s
    ), '[]'::jsonb),
    'top_chefs', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'chef_id', sub.chef_id,
          'full_name', sub.full_name,
          'age_group', sub.age_group,
          'chef_rank', sub.chef_rank,
          'clicks', sub.clicks
        )
        order by sub.clicks desc
      )
      from (
        select c.id as chef_id, c.full_name, c.age_group, c.chef_rank, t.n::int as clicks
        from (
          select e.chef_id, count(*) as n
          from public.chef_contact_events e
          where e.created_at >= since and e.event_type = 'whatsapp_click' and e.chef_id is not null
          group by e.chef_id
          order by n desc
          limit 25
        ) t
        join public.chefs c on c.id = t.chef_id
      ) sub
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.log_chef_contact_event(uuid, text, text) to anon, authenticated;
grant execute on function public.admin_chef_contact_stats(text, int) to anon, authenticated;

-- ─── Админ: повар через admin_patch_chef — соңғы нұсқа төменде (visible_in_rating, profile_extra, registrations) ───────────

create or replace function public.admin_delete_chef(p_secret text, p_chef_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if not exists (select 1 from public.chefs c where c.id = p_chef_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  delete from public.chefs c where c.id = p_chef_id;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.admin_delete_chef(text, uuid) to anon, authenticated;

-- ═══════════════════════════════════════════════════════════════════════════════
-- Миграция: анкета рейтинга (payload), скрытие из рейтинга, уведомление участнику
-- ═══════════════════════════════════════════════════════════════════════════════

alter table public.registrations add column if not exists rating_removed_at timestamptz;
alter table public.registrations add column if not exists rating_removed_reason text;

alter table public.chefs add column if not exists visible_in_rating boolean not null default true;
alter table public.chefs add column if not exists profile_extra jsonb not null default '{}'::jsonb;

alter table public.chef_rating_requests add column if not exists payload jsonb not null default '{}'::jsonb;

create index if not exists idx_chefs_visible_rating on public.chefs (visible_in_rating) where visible_in_rating = true;

-- Схема формы заявки (JSON). Админ: admin_set_rating_request_form_schema.
insert into public.site_settings (key, value)
values ('rating_removed_default_notice', 'Вы исключены из общего рейтинга. Для подробностей свяжитесь с организаторами.')
on conflict (key) do nothing;

create or replace function public.default_rating_request_form_schema()
returns jsonb
language sql
immutable
as $$
  select '{"version":1,"sections":[
    {"id":"rank_title","title":"Профессиональный статус и должность","fields":[
      {"id":"job_rank","type":"select","label":"Должность (ранг)","required":true,"options":["Бренд-шеф","Шеф-повар","Су-шеф","Повар-универсал","Кондитер","Сушист","Пиццайоло","Другое"]},
      {"id":"exp_years","type":"number","label":"Общий стаж: лет","required":true,"min":0,"max":80},
      {"id":"exp_months","type":"number","label":"Дополнительно: месяцев","required":false,"min":0,"max":11},
      {"id":"current_workplace","type":"text","label":"Текущее место работы","required":true,"placeholder":"Ресторан, кафе, отель"}
    ]},
    {"id":"cuisine","title":"Кулинарное направление","fields":[
      {"id":"cuisines","type":"multiselect","label":"Типы кухни","required":true,"options":["Национальная (казахская)","Средиземноморье","Итальянская","Французская","Азиатская","Японская","Китайская","Паназиатская","Фьюжн","Молекулярная"]},
      {"id":"signature_1","type":"text","label":"Фирменное блюдо №1","required":true},
      {"id":"signature_2","type":"text","label":"Фирменное блюдо №2","required":false},
      {"id":"signature_3","type":"text","label":"Фирменное блюдо №3","required":false}
    ]},
    {"id":"global","title":"География и международный опыт","fields":[
      {"id":"abroad_experience","type":"textarea","label":"Зарубежный опыт","required":false,"placeholder":"Страна, заведение, срок (например: ОАЭ, Дубай, Atlantis The Palm — 1 год)"},
      {"id":"michelin_experience","type":"textarea","label":"Опыт в заведениях Michelin","required":false,"placeholder":"Стажировка или работа; звёзды / название"}
    ]},
    {"id":"awards","title":"Достижения и награды","fields":[
      {"id":"competitions","type":"textarea","label":"Конкурсы и чемпионаты","required":false},
      {"id":"certificates","type":"textarea","label":"Сертификаты и дипломы","required":false,"placeholder":"Le Cordon Bleu, отечественные школы и т.д."}
    ]},
    {"id":"scale","title":"Масштаб и сервис","fields":[
      {"id":"banquet_capacity","type":"select","label":"Максимальный банкет (чел.)","required":true,"options":["До 50","До 200","До 500","500+"]},
      {"id":"catering_experience","type":"checkbox","label":"Есть опыт кейтеринга / фуршетов / VIP-выездов","required":false}
    ]}
  ]}'::jsonb;
$$;

create or replace function public.get_rating_request_form_schema()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  raw text;
  parsed jsonb;
begin
  select s.value into raw from public.site_settings s where s.key = 'rating_request_form_schema';
  if raw is not null and length(trim(raw)) > 0 then
    begin
      parsed := raw::jsonb;
      if jsonb_typeof(parsed -> 'sections') = 'array' then
        return parsed;
      end if;
    exception when others then
      null;
    end;
  end if;
  return public.default_rating_request_form_schema();
end;
$$;

create or replace function public.admin_set_rating_request_form_schema(p_secret text, p_schema jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if p_schema is null or jsonb_typeof(p_schema -> 'sections') <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'bad_schema');
  end if;
  insert into public.site_settings (key, value)
  values ('rating_request_form_schema', p_schema::text)
  on conflict (key) do update set value = excluded.value;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.get_rating_request_form_schema() to anon, authenticated;
grant execute on function public.admin_set_rating_request_form_schema(text, jsonb) to anon, authenticated;

drop function if exists public.submit_chef_rating_request(uuid, text);

create or replace function public.submit_chef_rating_request(
  p_registration_id uuid,
  p_password text,
  p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec record;
  ins_id uuid;
  pay jsonb;
begin
  pay := coalesce(p_payload, '{}'::jsonb);
  if octet_length(pay::text) > 48000 then
    return jsonb_build_object('ok', false, 'error', 'payload_too_large');
  end if;

  select r.id, r.full_name, r.phone_number, r.password_hash, r.age_group
    into rec
  from public.registrations r
  where r.id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null
     or rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  if exists (
    select 1 from public.chef_rating_requests q
    where q.registration_id = rec.id and q.status = 'pending'
  ) then
    return jsonb_build_object('ok', false, 'error', 'already_pending');
  end if;

  if exists (
    select 1 from public.chefs c
    where c.registration_id = rec.id and c.visible_in_rating is true
  ) then
    return jsonb_build_object('ok', false, 'error', 'already_in_rating');
  end if;

  if nullif(trim(both from coalesce(pay->>'league_slug', '')), '') is null then
    pay := jsonb_set(pay, '{league_slug}', to_jsonb(coalesce(rec.age_group, '25-40')), true);
  end if;

  insert into public.chef_rating_requests (registration_id, full_name, phone_number, age_group, payload)
  values (rec.id, rec.full_name, rec.phone_number, coalesce(rec.age_group, '25-40'), pay)
  returning id into ins_id;
  return jsonb_build_object('ok', true, 'id', ins_id);
end;
$$;

grant execute on function public.submit_chef_rating_request(uuid, text, jsonb) to anon, authenticated;

create or replace function public.my_chef_rating_requests(p_registration_id uuid, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec record;
  j jsonb;
  v_public boolean := false;
  v_pending boolean := false;
  v_removed_at timestamptz;
  v_removed_reason text;
  default_notice text;
  v_avatar text;
  v_chef_avatar text;
  v_reg_avatar text;
begin
  select r.id, r.full_name, r.phone_number, r.family_name, r.given_name, r.password_hash, r.age_group,
         r.rating_removed_at, r.rating_removed_reason, r.avatar_url
    into rec
  from public.registrations r
  where r.id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null
     or rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  v_removed_at := rec.rating_removed_at;
  v_removed_reason := rec.rating_removed_reason;

  select s.value into default_notice from public.site_settings s where s.key = 'rating_removed_default_notice';

  if exists (
    select 1 from public.chefs c
    where c.registration_id = rec.id and c.visible_in_rating is true
  ) then
    v_public := true;
  end if;

  v_pending := exists (
    select 1 from public.chef_rating_requests q
    where q.registration_id = rec.id and q.status = 'pending'
  );

  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) into j
  from (
    select q.id, q.registration_id, q.full_name, q.phone_number, q.age_group, q.status, q.created_at, q.reviewed_at, q.payload
    from public.chef_rating_requests q
    where q.registration_id = rec.id
  ) x;

  v_reg_avatar := nullif(trim(both from coalesce(rec.avatar_url, '')), '');
  select nullif(trim(both from coalesce(c.avatar_url, '')), '') into v_chef_avatar
  from public.chefs c
  where c.registration_id = rec.id
  limit 1;
  v_avatar := coalesce(v_chef_avatar, v_reg_avatar, '');

  return jsonb_build_object(
    'ok', true,
    'profile', jsonb_build_object(
      'id', rec.id,
      'full_name', rec.full_name,
      'phone_number', rec.phone_number,
      'age_group', coalesce(rec.age_group, '25-40'),
      'family_name', rec.family_name,
      'given_name', rec.given_name,
      'avatar_url', nullif(trim(both from coalesce(v_avatar, '')), '')
    ),
    'requests', j,
    'state', jsonb_build_object(
      'in_public_rating', v_public,
      'has_pending', v_pending,
      'removed_from_rating', (v_removed_at is not null and not v_public),
      'removal_message', case
        when v_removed_at is not null and not v_public then
          nullif(trim(both from coalesce(v_removed_reason, '')), '')
        else null
      end,
      'removal_fallback', coalesce(nullif(trim(both from coalesce(default_notice, '')), ''), 'Вы исключены из общего рейтинга.'),
      'can_submit', (not v_pending and not v_public)
    )
  );
end;
$$;

create or replace function public.admin_remove_chef_from_rating(
  p_secret text,
  p_chef_id uuid,
  p_reason text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  reg_id uuid;
  notice text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  select s.value into notice from public.site_settings s where s.key = 'rating_removed_default_notice';

  update public.chefs c
  set visible_in_rating = false
  where c.id = p_chef_id
  returning c.registration_id into reg_id;

  if reg_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  update public.registrations r
  set
    rating_removed_at = now(),
    rating_removed_reason = case
      when length(trim(both from coalesce(p_reason, ''))) > 0 then trim(both from p_reason)
      else coalesce(nullif(trim(both from coalesce(notice, '')), ''), 'Вы исключены из общего рейтинга.')
    end
  where r.id = reg_id;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_restore_chef_to_rating(p_secret text, p_chef_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  reg_id uuid;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  update public.chefs c
  set visible_in_rating = true
  where c.id = p_chef_id
  returning c.registration_id into reg_id;

  if reg_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  update public.registrations r
  set rating_removed_at = null, rating_removed_reason = null
  where r.id = reg_id;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.admin_remove_chef_from_rating(text, uuid, text) to anon, authenticated;
grant execute on function public.admin_restore_chef_to_rating(text, uuid) to anon, authenticated;

-- Заменяем финальные версии approve / patch_chef (расширенные параметры)
drop function if exists public.admin_patch_chef(text, uuid, text, text, int, int, text, int);
drop function if exists public.admin_patch_chef(text, uuid, text, text, int, int, text, int, boolean, jsonb);
drop function if exists public.admin_patch_chef(text, uuid, text, text, int, int, text, int, boolean, jsonb, text, text, text, text);

-- Повар + тіркелу (телефон, аты, пароль) — әкімшілік редактор үшін бір сұрауда
create or replace function public.admin_list_chefs_for_editor(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return '[]'::jsonb;
  end if;
  return coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
            'id', c.id,
            'registration_id', c.registration_id,
            'full_name', c.full_name,
            'avatar_url', c.avatar_url,
            'points', c.points,
            'age', c.age,
            'age_group', c.age_group,
            'chef_rank', c.chef_rank,
            'visible_in_rating', c.visible_in_rating,
            'profile_extra', coalesce(c.profile_extra, '{}'::jsonb),
            'created_at', c.created_at,
            'phone_number', r.phone_number,
            'family_name', r.family_name,
            'given_name', r.given_name,
            'has_password', (r.password_hash is not null and length(trim(both from r.password_hash)) > 0)
          )
        order by c.age_group, c.chef_rank
      )
      from public.chefs c
      left join public.registrations r on r.id = c.registration_id
    ),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.admin_list_chefs_for_editor(text) to anon, authenticated;

-- Бір терезедегі аналитика (Обзор)
create or replace function public.admin_dashboard_overview(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  since30 timestamptz;
  since14 timestamptz;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  since30 := now() - interval '30 days';
  since14 := now() - interval '14 days';

  return jsonb_build_object(
    'ok', true,
    'generated_at', to_jsonb(now()),
    'chefs', (
      select jsonb_build_object(
        'total', count(*)::int,
        'visible', count(*) filter (where c.visible_in_rating is true)::int,
        'hidden', count(*) filter (where c.visible_in_rating is not true)::int,
        'with_registration', count(*) filter (where c.registration_id is not null)::int,
        'points_sum', coalesce(sum(c.points), 0)::bigint,
        'avg_points', coalesce(round(avg(c.points))::int, 0),
        'avg_age', coalesce(round(avg(c.age))::int, 0)
      )
      from public.chefs c
    ),
    'registrations', (
      select jsonb_build_object('total', count(*)::int)
      from public.registrations
    ),
    'rating_requests', (
      select jsonb_build_object(
        'pending', count(*) filter (where q.status = 'pending')::int,
        'approved', count(*) filter (where q.status = 'approved')::int,
        'rejected', count(*) filter (where q.status = 'rejected')::int
      )
      from public.chef_rating_requests q
    ),
    'products', (
      select jsonb_build_object('total', count(*)::int)
      from public.products
    ),
    'leagues', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'slug', l.slug,
          'title', coalesce(l.title, l.slug),
          'chefs', (select count(*)::int from public.chefs c2 where c2.age_group = l.slug)
        )
        order by l.sort_order
      )
      from public.league_configs l
    ), '[]'::jsonb),
    'whatsapp', jsonb_build_object(
      'clicks_7d', (
        select count(*)::int from public.chef_contact_events e
        where e.event_type = 'whatsapp_click' and e.created_at >= now() - interval '7 days'
      ),
      'clicks_30d', (
        select count(*)::int from public.chef_contact_events e
        where e.event_type = 'whatsapp_click' and e.created_at >= since30
      ),
      'clicks_all', (
        select count(*)::int from public.chef_contact_events e
        where e.event_type = 'whatsapp_click'
      ),
      'series_14d', coalesce((
        select jsonb_agg(jsonb_build_object('day', s.day::text, 'n', s.n) order by s.day)
        from (
          select (e.created_at at time zone 'Asia/Almaty')::date as day, count(*)::int as n
          from public.chef_contact_events e
          where e.created_at >= since14 and e.event_type = 'whatsapp_click'
          group by 1
        ) s
      ), '[]'::jsonb)
    )
  );
end;
$$;

grant execute on function public.admin_dashboard_overview(text) to anon, authenticated;

create or replace function public.admin_patch_chef(
  p_secret text,
  p_chef_id uuid,
  p_full_name text default null,
  p_avatar_url text default null,
  p_points int default null,
  p_age int default null,
  p_age_group text default null,
  p_chef_rank int default null,
  p_visible_in_rating boolean default null,
  p_profile_extra jsonb default null,
  p_reg_phone text default null,
  p_reg_family_name text default null,
  p_reg_given_name text default null,
  p_new_password text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  expected text;
  r public.chefs%rowtype;
  fn text;
  av text;
  pt int;
  ag int;
  g text;
  rk int;
  vis boolean;
  pe jsonb;
  reg_id uuid;
  vph text;
  cur_phone text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  select * into r from public.chefs c where c.id = p_chef_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  fn := case
    when p_full_name is null then r.full_name
    else trim(both from p_full_name)
  end;
  av := case
    when p_avatar_url is null then r.avatar_url
    else nullif(trim(both from p_avatar_url), '')
  end;
  pt := coalesce(p_points, r.points);
  if pt < 0 then pt := 0; end if;

  ag := coalesce(p_age, r.age);
  if ag < 18 then ag := 18; end if;
  if ag > 99 then ag := 99; end if;

  g := case
    when p_age_group is null then r.age_group
    else trim(both from p_age_group)
  end;
  rk := coalesce(p_chef_rank, r.chef_rank);
  if rk < 1 then rk := 1; end if;

  vis := coalesce(p_visible_in_rating, r.visible_in_rating);
  pe := case
    when p_profile_extra is null then r.profile_extra
    else p_profile_extra
  end;

  if fn is null or length(fn) < 2 then
    return jsonb_build_object('ok', false, 'error', 'bad_name');
  end if;
  if not exists (select 1 from public.league_configs l where l.slug = g) then
    return jsonb_build_object('ok', false, 'error', 'bad_league');
  end if;

  if (g, rk) is distinct from (r.age_group, r.chef_rank) then
    if exists (
      select 1 from public.chefs c2
      where c2.age_group = g and c2.chef_rank = rk and c2.id <> p_chef_id
    ) then
      return jsonb_build_object('ok', false, 'error', 'rank_taken');
    end if;
  end if;

  reg_id := r.registration_id;
  if reg_id is not null and p_reg_phone is not null then
    vph := trim(both from p_reg_phone);
    if length(vph) < 8 then
      return jsonb_build_object('ok', false, 'error', 'bad_phone');
    end if;
    select reg.phone_number into cur_phone from public.registrations reg where reg.id = reg_id;
    if vph is distinct from cur_phone then
      if exists (select 1 from public.registrations x where x.phone_number = vph and x.id <> reg_id) then
        return jsonb_build_object('ok', false, 'error', 'phone_taken');
      end if;
    end if;
  end if;

  if reg_id is not null
     and p_new_password is not null
     and length(trim(both from p_new_password)) > 0
     and length(trim(both from p_new_password)) < 8 then
    return jsonb_build_object('ok', false, 'error', 'short_password');
  end if;

  update public.chefs c
  set
    full_name = fn,
    avatar_url = av,
    points = pt,
    age = ag,
    age_group = g,
    chef_rank = rk,
    visible_in_rating = vis,
    profile_extra = coalesce(pe, '{}'::jsonb)
  where c.id = p_chef_id;

  if reg_id is not null then
    if p_reg_phone is not null then
      vph := trim(both from p_reg_phone);
      select reg.phone_number into cur_phone from public.registrations reg where reg.id = reg_id;
      if vph is distinct from cur_phone then
        update public.registrations reg set phone_number = vph where reg.id = reg_id;
      end if;
    end if;

    update public.registrations reg
    set
      full_name = fn,
      family_name = case
        when p_reg_family_name is null then reg.family_name
        else nullif(trim(both from p_reg_family_name), '')
      end,
      given_name = case
        when p_reg_given_name is null then reg.given_name
        else nullif(trim(both from p_reg_given_name), '')
      end
    where reg.id = reg_id;

    if p_new_password is not null and length(trim(both from p_new_password)) > 0 then
      update public.registrations reg
      set password_hash = crypt(trim(both from p_new_password), gen_salt('bf'))
      where reg.id = reg_id;
    end if;
  end if;

  return jsonb_build_object('ok', true);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'unique');
end;
$$;

grant execute on function public.admin_patch_chef(
    text, uuid, text, text, int, int, text, int, boolean, jsonb, text, text, text, text
  )
  to anon, authenticated;

create or replace function public.admin_approve_rating_request(p_request_id uuid, p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  rec record;
  r int;
  g text;
  cid uuid;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return false;
  end if;

  select * into rec
  from public.chef_rating_requests
  where id = p_request_id and status = 'pending';

  if not found then
    return false;
  end if;

  update public.registrations reg
  set rating_removed_at = null, rating_removed_reason = null
  where reg.id = rec.registration_id;

  select c.id into cid
  from public.chefs c
  where c.registration_id = rec.registration_id
  limit 1;

  if cid is not null then
    update public.chefs c
    set
      visible_in_rating = true,
      profile_extra = coalesce(rec.payload, '{}'::jsonb),
      full_name = rec.full_name,
      avatar_url = coalesce(
        (select reg.avatar_url from public.registrations reg where reg.id = rec.registration_id limit 1),
        c.avatar_url
      )
    where c.id = cid;

    update public.chef_rating_requests
      set status = 'approved', reviewed_at = now()
    where id = p_request_id;
    return true;
  end if;

  g := public.resolve_new_chef_league_slug();
  select coalesce(max(chef_rank), 0) + 1 into r from public.chefs where age_group = g;
  insert into public.chefs (
    full_name, avatar_url, points, age, age_group, chef_rank, registration_id,
    visible_in_rating, profile_extra
  )
  values (
    rec.full_name,
    (select reg.avatar_url from public.registrations reg where reg.id = rec.registration_id limit 1),
    0, 30, g, r, rec.registration_id,
    true, coalesce(rec.payload, '{}'::jsonb)
  );

  update public.chef_rating_requests
    set status = 'approved', reviewed_at = now()
  where id = p_request_id;
  return true;
exception
  when unique_violation then
    return false;
end;
$$;

-- Участник: отзывает ожидающую заявку (удаление строки — в админке она пропадает из списка pending).
create or replace function public.withdraw_chef_rating_request(p_registration_id uuid, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec record;
  del_n int;
begin
  select r.id, r.password_hash into rec
  from public.registrations r
  where r.id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null
     or rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  delete from public.chef_rating_requests q
  where q.registration_id = rec.id and q.status = 'pending';
  get diagnostics del_n = row_count;
  if del_n < 1 then
    return jsonb_build_object('ok', false, 'error', 'no_pending');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.withdraw_chef_rating_request(uuid, text) to anon, authenticated;

-- Участник: фото профиля (URL; файл сайтте жүктеліп public URL жіберіледі)
create or replace function public.update_my_profile_avatar(
  p_registration_id uuid,
  p_password text,
  p_avatar_url text
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec record;
  u text;
begin
  select r.id, r.password_hash into rec
  from public.registrations r
  where r.id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null
     or rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  u := trim(both from coalesce(p_avatar_url, ''));
  if length(u) > 2400 then
    return jsonb_build_object('ok', false, 'error', 'too_long');
  end if;

  update public.registrations reg
  set avatar_url = nullif(u, '')
  where reg.id = rec.id;

  update public.chefs ch
  set avatar_url = nullif(u, '')
  where ch.registration_id = rec.id;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.update_my_profile_avatar(uuid, text, text) to anon, authenticated;

-- Участник: ФИО (редактирование профиля)
create or replace function public.update_my_profile_full_name(
  p_registration_id uuid,
  p_password text,
  p_full_name text
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec record;
  fn text;
begin
  select r.id, r.password_hash into rec
  from public.registrations r
  where r.id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null
     or rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  fn := trim(both from coalesce(p_full_name, ''));
  if length(fn) < 2 or length(fn) > 200 then
    return jsonb_build_object('ok', false, 'error', 'bad_name');
  end if;

  update public.registrations reg
  set full_name = fn
  where reg.id = rec.id;

  update public.chefs ch
  set full_name = fn
  where ch.registration_id = rec.id;

  update public.chef_rating_requests q
  set full_name = fn
  where q.registration_id = rec.id and q.status = 'pending';

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.update_my_profile_full_name(uuid, text, text) to anon, authenticated;

-- Участник: профиль (ФИО, телефон, лига)
create or replace function public.update_my_profile(
  p_registration_id uuid,
  p_password text,
  p_full_name text,
  p_phone text,
  p_age_group text
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec record;
  fn text;
  ph text;
  lg text;
  new_rank int;
begin
  select r.id, r.password_hash, r.age_group into rec
  from public.registrations r
  where r.id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null
     or rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  fn := trim(both from coalesce(p_full_name, ''));
  if length(fn) < 2 or length(fn) > 200 then
    return jsonb_build_object('ok', false, 'error', 'bad_name');
  end if;

  ph := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if left(ph, 1) = '8' then
    ph := '7' || substring(ph from 2);
  end if;
  if left(ph, 1) <> '7' then
    ph := '7' || ph;
  end if;
  ph := left(ph, 11);
  if length(ph) <> 11 then
    return jsonb_build_object('ok', false, 'error', 'bad_phone');
  end if;

  if exists (
    select 1
    from public.registrations x
    where x.id <> rec.id
      and left(
        case
          when left(regexp_replace(coalesce(x.phone_number, ''), '\D', '', 'g'), 1) = '8'
            then '7' || substring(regexp_replace(coalesce(x.phone_number, ''), '\D', '', 'g') from 2)
          when left(regexp_replace(coalesce(x.phone_number, ''), '\D', '', 'g'), 1) <> '7'
            then '7' || regexp_replace(coalesce(x.phone_number, ''), '\D', '', 'g')
          else regexp_replace(coalesce(x.phone_number, ''), '\D', '', 'g')
        end,
        11
      ) = ph
  ) then
    return jsonb_build_object('ok', false, 'error', 'phone_taken');
  end if;

  lg := trim(both from coalesce(p_age_group, '25-40'));
  if lg not in ('18-25', '25-40', '40plus') then
    return jsonb_build_object('ok', false, 'error', 'bad_league');
  end if;

  update public.registrations reg
  set full_name = fn,
      phone_number = ph,
      age_group = lg
  where reg.id = rec.id;

  update public.chef_rating_requests q
  set full_name = fn,
      phone_number = ph,
      age_group = lg,
      payload = jsonb_set(coalesce(q.payload, '{}'::jsonb), '{league_slug}', to_jsonb(lg), true)
  where q.registration_id = rec.id and q.status = 'pending';

  if exists (select 1 from public.chefs c where c.registration_id = rec.id and c.age_group is distinct from lg) then
    select coalesce(max(c2.chef_rank), 0) + 1 into new_rank
    from public.chefs c2
    where c2.age_group = lg;

    update public.chefs c
    set full_name = fn,
        age_group = lg,
        chef_rank = new_rank
    where c.registration_id = rec.id;
  else
    update public.chefs c
    set full_name = fn
    where c.registration_id = rec.id;
  end if;

  return jsonb_build_object('ok', true, 'phone_number', ph, 'age_group', lg);
end;
$$;

grant execute on function public.update_my_profile(uuid, text, text, text, text) to anon, authenticated;

-- Фон главной страницы (desktop / tablet / phone) — URL изображения или видео. Пустая строка = встроенное видео по умолчанию на сайте.
insert into public.site_settings (key, value)
values ('site_page_backgrounds', '{"desktop":"","tablet":"","phone":""}')
on conflict (key) do nothing;

create or replace function public.get_site_page_backgrounds()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  raw text;
begin
  select s.value into raw from public.site_settings s where s.key = 'site_page_backgrounds';
  if raw is null or length(trim(raw)) = 0 then
    return '{"desktop":"","tablet":"","phone":""}'::jsonb;
  end if;
  begin
    return raw::jsonb;
  exception when others then
    return '{"desktop":"","tablet":"","phone":""}'::jsonb;
  end;
end;
$$;

create or replace function public.admin_set_site_page_backgrounds(p_secret text, p_json jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  d text;
  t text;
  p text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  d := trim(both from coalesce(p_json->>'desktop', ''));
  t := trim(both from coalesce(p_json->>'tablet', ''));
  p := trim(both from coalesce(p_json->>'phone', ''));
  if length(d) > 2400 or length(t) > 2400 or length(p) > 2400 then
    return jsonb_build_object('ok', false, 'error', 'too_long');
  end if;
  insert into public.site_settings (key, value)
  values (
    'site_page_backgrounds',
    jsonb_build_object('desktop', d, 'tablet', t, 'phone', p)::text
  )
  on conflict (key) do update set value = excluded.value;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.get_site_page_backgrounds() to anon, authenticated;
grant execute on function public.admin_set_site_page_backgrounds(text, jsonb) to anon, authenticated;

-- ─── WhatsApp очко (+10 бір рет / visitor_key), поварға тікелей нөмір, лига slug анкета, шығу RPC ─
alter table public.chefs add column if not exists public_whatsapp_phone text;

update public.chefs c
set public_whatsapp_phone = nullif(regexp_replace(coalesce(r.phone_number, ''), '\D', '', 'g'), '')
from public.registrations r
where c.registration_id = r.id
  and (c.public_whatsapp_phone is null or length(trim(both from coalesce(c.public_whatsapp_phone, ''))) = 0)
  and length(regexp_replace(coalesce(r.phone_number, ''), '\D', '', 'g')) >= 8;

create table if not exists public.chef_whatsapp_point_awards (
  chef_id uuid not null references public.chefs (id) on delete cascade,
  visitor_key text not null,
  created_at timestamptz not null default now(),
  primary key (chef_id, visitor_key),
  constraint chef_wa_award_key_len check (char_length(visitor_key) >= 8 and char_length(visitor_key) <= 80)
);

create index if not exists idx_chef_wa_awards_chef on public.chef_whatsapp_point_awards (chef_id);

alter table public.chef_whatsapp_point_awards enable row level security;

create or replace function public.log_chef_whatsapp_click_award(
  p_chef_id uuid,
  p_event_type text default 'whatsapp_click',
  p_source text default null,
  p_visitor_key text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_src text;
  v_key text;
  ins_n int;
  pts_delta int := 0;
begin
  if p_chef_id is null then
    return jsonb_build_object('ok', false, 'error', 'bad_chef');
  end if;
  if not exists (select 1 from public.chefs c where c.id = p_chef_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  v_type := lower(trim(both from coalesce(p_event_type, 'whatsapp_click')));
  if v_type not in ('whatsapp_click', 'profile_open') then
    v_type := 'whatsapp_click';
  end if;
  v_src := nullif(trim(both from coalesce(p_source, '')), '');
  if v_src is not null and length(v_src) > 48 then
    v_src := left(v_src, 48);
  end if;

  insert into public.chef_contact_events (chef_id, event_type, source)
  values (p_chef_id, v_type, v_src);

  v_key := nullif(trim(both from coalesce(p_visitor_key, '')), '');
  if v_key is not null and length(v_key) > 80 then
    v_key := left(v_key, 80);
  end if;

  if v_type = 'whatsapp_click' and v_key is not null then
    insert into public.chef_whatsapp_point_awards (chef_id, visitor_key)
    values (p_chef_id, v_key)
    on conflict (chef_id, visitor_key) do nothing;
    get diagnostics ins_n = row_count;
    if ins_n > 0 then
      update public.chefs c
      set points = coalesce(c.points, 0) + 10
      where c.id = p_chef_id;
      pts_delta := 10;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'points_delta', pts_delta);
exception when others then
  return jsonb_build_object('ok', false, 'error', 'server');
end;
$$;

grant execute on function public.log_chef_whatsapp_click_award(uuid, text, text, text) to anon, authenticated;

create or replace function public.list_public_league_options()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'slug', l.slug,
          'title', l.title,
          'age_min', l.age_min,
          'age_max', l.age_max
        )
        order by l.sort_order, l.slug
      )
      from public.league_configs l
    ),
    '[]'::jsonb
  );
$$;

grant execute on function public.list_public_league_options() to anon, authenticated;

create or replace function public.submit_chef_rating_request(
  p_registration_id uuid,
  p_password text,
  p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec record;
  ins_id uuid;
  pay jsonb;
  v_slug text;
begin
  pay := coalesce(p_payload, '{}'::jsonb);
  if octet_length(pay::text) > 48000 then
    return jsonb_build_object('ok', false, 'error', 'payload_too_large');
  end if;

  v_slug := nullif(trim(both from coalesce(pay->>'league_slug', '')), '');
  if v_slug is null
     or not exists (select 1 from public.league_configs l where l.slug = v_slug) then
    return jsonb_build_object('ok', false, 'error', 'bad_league_slug');
  end if;

  select r.id, r.full_name, r.phone_number, r.password_hash
    into rec
  from public.registrations r
  where r.id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null
     or rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  if exists (
    select 1 from public.chef_rating_requests q
    where q.registration_id = rec.id and q.status = 'pending'
  ) then
    return jsonb_build_object('ok', false, 'error', 'already_pending');
  end if;

  if exists (
    select 1 from public.chefs c
    where c.registration_id = rec.id and c.visible_in_rating is true
  ) then
    return jsonb_build_object('ok', false, 'error', 'already_in_rating');
  end if;

  if nullif(trim(both from coalesce(pay->>'league_slug', '')), '') is null then
    pay := jsonb_set(pay, '{league_slug}', to_jsonb(coalesce(rec.age_group, '25-40')), true);
  end if;

  insert into public.chef_rating_requests (registration_id, full_name, phone_number, age_group, payload)
  values (rec.id, rec.full_name, rec.phone_number, coalesce(rec.age_group, '25-40'), pay)
  returning id into ins_id;
  return jsonb_build_object('ok', true, 'id', ins_id);
end;
$$;

grant execute on function public.submit_chef_rating_request(uuid, text, jsonb) to anon, authenticated;

create or replace function public.admin_approve_rating_request(p_request_id uuid, p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  rec record;
  r int;
  g text;
  cid uuid;
  v_wa text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return false;
  end if;

  select * into rec
  from public.chef_rating_requests
  where id = p_request_id and status = 'pending';

  if not found then
    return false;
  end if;

  v_wa := nullif(
    regexp_replace(coalesce((select reg.phone_number from public.registrations reg where reg.id = rec.registration_id limit 1), ''), '\D', '', 'g'),
    ''
  );

  update public.registrations reg
  set rating_removed_at = null, rating_removed_reason = null
  where reg.id = rec.registration_id;

  select c.id into cid
  from public.chefs c
  where c.registration_id = rec.registration_id
  limit 1;

  g := nullif(trim(both from coalesce(rec.age_group, rec.payload->>'league_slug', '')), '');
  if g is null
     or not exists (select 1 from public.league_configs l where l.slug = g) then
    g := public.resolve_new_chef_league_slug();
  end if;

  if cid is not null then
    select coalesce(max(chef_rank), 0) + 1 into r from public.chefs where age_group = g;
    update public.chefs c
    set
      visible_in_rating = true,
      profile_extra = coalesce(rec.payload, '{}'::jsonb),
      full_name = rec.full_name,
      age_group = g,
      chef_rank = case
        when c.age_group is distinct from g then r
        else c.chef_rank
      end,
      public_whatsapp_phone = coalesce(nullif(trim(both from coalesce(c.public_whatsapp_phone, '')), ''), v_wa),
      avatar_url = coalesce(
        (select reg.avatar_url from public.registrations reg where reg.id = rec.registration_id limit 1),
        c.avatar_url
      )
    where c.id = cid;

    update public.chef_rating_requests
      set status = 'approved', reviewed_at = now()
    where id = p_request_id;
    return true;
  end if;

  select coalesce(max(chef_rank), 0) + 1 into r from public.chefs where age_group = g;
  insert into public.chefs (
    full_name, avatar_url, points, age, age_group, chef_rank, registration_id,
    visible_in_rating, profile_extra, public_whatsapp_phone
  )
  values (
    rec.full_name,
    (select reg.avatar_url from public.registrations reg where reg.id = rec.registration_id limit 1),
    0, 30, g, r, rec.registration_id,
    true, coalesce(rec.payload, '{}'::jsonb), v_wa
  );

  update public.chef_rating_requests
    set status = 'approved', reviewed_at = now()
  where id = p_request_id;
  return true;
exception
  when unique_violation then
    return false;
end;
$$;

create or replace function public.leave_rating_self(
  p_registration_id uuid,
  p_password text,
  p_reason text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  rec record;
  cid uuid;
  notice text;
  reason_out text;
begin
  select r.id, r.password_hash into rec
  from public.registrations r
  where r.id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if rec.password_hash is null
     or rec.password_hash is distinct from crypt(p_password, rec.password_hash) then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  select c.id into cid
  from public.chefs c
  where c.registration_id = rec.id and c.visible_in_rating is true
  limit 1;

  if cid is null then
    return jsonb_build_object('ok', false, 'error', 'not_in_public_rating');
  end if;

  select s.value into notice from public.site_settings s where s.key = 'rating_removed_default_notice';
  reason_out := nullif(trim(both from coalesce(p_reason, '')), '');
  if reason_out is null then
    reason_out := coalesce(
      nullif(trim(both from coalesce(notice, '')), ''),
      'Вы вышли из публичного рейтинга по собственной инициативе.'
    );
  end if;

  update public.chefs c
  set visible_in_rating = false
  where c.id = cid;

  update public.registrations r
  set rating_removed_at = now(), rating_removed_reason = reason_out
  where r.id = rec.id;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.leave_rating_self(uuid, text, text) to anon, authenticated;

drop function if exists public.admin_patch_chef(text, uuid, text, text, int, int, text, int, boolean, jsonb, text, text, text, text);

create or replace function public.admin_patch_chef(
  p_secret text,
  p_chef_id uuid,
  p_full_name text default null,
  p_avatar_url text default null,
  p_points int default null,
  p_age int default null,
  p_age_group text default null,
  p_chef_rank int default null,
  p_visible_in_rating boolean default null,
  p_profile_extra jsonb default null,
  p_reg_phone text default null,
  p_reg_family_name text default null,
  p_reg_given_name text default null,
  p_chef_whatsapp_phone text default null,
  p_new_password text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  expected text;
  r public.chefs%rowtype;
  fn text;
  av text;
  pt int;
  ag int;
  g text;
  rk int;
  vis boolean;
  pe jsonb;
  reg_id uuid;
  vph text;
  cur_phone text;
  pub_wa text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  select * into r from public.chefs c where c.id = p_chef_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  fn := case
    when p_full_name is null then r.full_name
    else trim(both from p_full_name)
  end;
  av := case
    when p_avatar_url is null then r.avatar_url
    else nullif(trim(both from p_avatar_url), '')
  end;
  pt := coalesce(p_points, r.points);
  if pt < 0 then pt := 0; end if;

  ag := coalesce(p_age, r.age);
  if ag < 18 then ag := 18; end if;
  if ag > 99 then ag := 99; end if;

  g := case
    when p_age_group is null then r.age_group
    else trim(both from p_age_group)
  end;
  rk := coalesce(p_chef_rank, r.chef_rank);
  if rk < 1 then rk := 1; end if;

  vis := coalesce(p_visible_in_rating, r.visible_in_rating);
  pe := case
    when p_profile_extra is null then r.profile_extra
    else p_profile_extra
  end;

  pub_wa := case
    when p_chef_whatsapp_phone is null then r.public_whatsapp_phone
    else nullif(regexp_replace(trim(both from coalesce(p_chef_whatsapp_phone, '')), '\D', '', 'g'), '')
  end;
  if pub_wa is not null and (length(pub_wa) < 8 or length(pub_wa) > 20) then
    return jsonb_build_object('ok', false, 'error', 'bad_wa_phone');
  end if;

  if fn is null or length(fn) < 2 then
    return jsonb_build_object('ok', false, 'error', 'bad_name');
  end if;
  if not exists (select 1 from public.league_configs l where l.slug = g) then
    return jsonb_build_object('ok', false, 'error', 'bad_league');
  end if;

  if (g, rk) is distinct from (r.age_group, r.chef_rank) then
    if exists (
      select 1 from public.chefs c2
      where c2.age_group = g and c2.chef_rank = rk and c2.id <> p_chef_id
    ) then
      return jsonb_build_object('ok', false, 'error', 'rank_taken');
    end if;
  end if;

  reg_id := r.registration_id;
  if reg_id is not null and p_reg_phone is not null then
    vph := trim(both from p_reg_phone);
    if length(vph) < 8 then
      return jsonb_build_object('ok', false, 'error', 'bad_phone');
    end if;
    select reg.phone_number into cur_phone from public.registrations reg where reg.id = reg_id;
    if vph is distinct from cur_phone then
      if exists (select 1 from public.registrations x where x.phone_number = vph and x.id <> reg_id) then
        return jsonb_build_object('ok', false, 'error', 'phone_taken');
      end if;
    end if;
  end if;

  if reg_id is not null
     and p_new_password is not null
     and length(trim(both from p_new_password)) > 0
     and length(trim(both from p_new_password)) < 8 then
    return jsonb_build_object('ok', false, 'error', 'short_password');
  end if;

  update public.chefs c
  set
    full_name = fn,
    avatar_url = av,
    points = pt,
    age = ag,
    age_group = g,
    chef_rank = rk,
    visible_in_rating = vis,
    profile_extra = coalesce(pe, '{}'::jsonb),
    public_whatsapp_phone = pub_wa
  where c.id = p_chef_id;

  if reg_id is not null then
    if p_reg_phone is not null then
      vph := trim(both from p_reg_phone);
      select reg.phone_number into cur_phone from public.registrations reg where reg.id = reg_id;
      if vph is distinct from cur_phone then
        update public.registrations reg set phone_number = vph where reg.id = reg_id;
      end if;
    end if;

    update public.registrations reg
    set
      full_name = fn,
      family_name = case
        when p_reg_family_name is null then reg.family_name
        else nullif(trim(both from p_reg_family_name), '')
      end,
      given_name = case
        when p_reg_given_name is null then reg.given_name
        else nullif(trim(both from p_reg_given_name), '')
      end
    where reg.id = reg_id;

    if p_new_password is not null and length(trim(both from p_new_password)) > 0 then
      update public.registrations reg
      set password_hash = crypt(trim(both from p_new_password), gen_salt('bf'))
      where reg.id = reg_id;
    end if;
  end if;

  return jsonb_build_object('ok', true);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'unique');
end;
$$;

grant execute on function public.admin_patch_chef(
    text, uuid, text, text, int, int, text, int, boolean, jsonb, text, text, text, text, text
  )
  to anon, authenticated;

create or replace function public.admin_list_chefs_for_editor(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return '[]'::jsonb;
  end if;
  return coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
            'id', c.id,
            'registration_id', c.registration_id,
            'full_name', c.full_name,
            'avatar_url', c.avatar_url,
            'points', c.points,
            'age', c.age,
            'age_group', c.age_group,
            'chef_rank', c.chef_rank,
            'visible_in_rating', c.visible_in_rating,
            'profile_extra', coalesce(c.profile_extra, '{}'::jsonb),
            'public_whatsapp_phone', nullif(trim(both from coalesce(c.public_whatsapp_phone, '')), ''),
            'created_at', c.created_at,
            'phone_number', r.phone_number,
            'family_name', r.family_name,
            'given_name', r.given_name,
            'has_password', (r.password_hash is not null and length(trim(both from r.password_hash)) > 0)
          )
        order by c.age_group, c.chef_rank
      )
      from public.chefs c
      left join public.registrations r on r.id = c.registration_id
    ),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.admin_list_chefs_for_editor(text) to anon, authenticated;

-- ─── Главный баннер (слайды по устройствам) + фон блока рейтинга: site_settings ───
create or replace function public._parse_hero_url_array(j jsonb)
returns jsonb
language plpgsql
immutable
as $$
declare
  out jsonb := '[]'::jsonb;
  i int;
  el jsonb;
  s text;
begin
  if j is null or jsonb_typeof(j) is distinct from 'array' then
    return '[]'::jsonb;
  end if;
  for i in 0 .. jsonb_array_length(j) - 1 loop
    el := j -> i;
    if jsonb_typeof(el) = 'string' then
      s := trim(both from (el #>> '{}'));
      if s <> '' then
        out := out || jsonb_build_array(s);
      end if;
    end if;
  end loop;
  return out;
end;
$$;

create or replace function public.get_home_banners()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  hero_raw text;
  rb_raw text;
  side_raw text;
  parsed jsonb;
  hero_desktop jsonb := '[]'::jsonb;
  hero_tablet jsonb := '[]'::jsonb;
  hero_phone jsonb := '[]'::jsonb;
  rb_out text;
  side_out text;
  side_desktop text := '';
  side_tablet text := '';
  side_phone text := '';
  cfg boolean;
begin
  select s.value into hero_raw from public.site_settings s where s.key = 'home_hero_banners';
  select s.value into rb_raw from public.site_settings s where s.key = 'rating_section_banner';
  select s.value into side_raw from public.site_settings s where s.key = 'home_side_card_banner';
  cfg := exists (
    select 1 from public.site_settings s2
    where s2.key in ('home_hero_banners', 'rating_section_banner', 'home_side_card_banner')
  );
  if hero_raw is not null and length(trim(both from hero_raw)) > 0 then
    begin
      parsed := hero_raw::jsonb;
      if jsonb_typeof(parsed) = 'array' then
        hero_desktop := public._parse_hero_url_array(parsed);
        hero_tablet := hero_desktop;
        hero_phone := hero_desktop;
      elsif jsonb_typeof(parsed) = 'object' then
        hero_desktop := public._parse_hero_url_array(parsed -> 'desktop');
        hero_tablet := public._parse_hero_url_array(parsed -> 'tablet');
        hero_phone := public._parse_hero_url_array(parsed -> 'phone');
        if jsonb_array_length(hero_tablet) = 0 then hero_tablet := hero_desktop; end if;
        if jsonb_array_length(hero_phone) = 0 then hero_phone := coalesce(nullif(hero_tablet, '[]'::jsonb), hero_desktop); end if;
        if jsonb_array_length(hero_desktop) = 0 then hero_desktop := coalesce(nullif(hero_tablet, '[]'::jsonb), hero_phone); end if;
      end if;
    exception when others then
      hero_desktop := '[]'::jsonb;
      hero_tablet := '[]'::jsonb;
      hero_phone := '[]'::jsonb;
    end;
  end if;
  rb_out := trim(both from coalesce(rb_raw, ''));
  side_out := trim(both from coalesce(side_raw, ''));
  if side_out like '{%' then
    begin
      parsed := side_out::jsonb;
      side_desktop := trim(both from coalesce(parsed ->> 'desktop', ''));
      side_tablet := trim(both from coalesce(parsed ->> 'tablet', ''));
      side_phone := trim(both from coalesce(parsed ->> 'phone', ''));
      if side_tablet = '' then side_tablet := side_desktop; end if;
      if side_phone = '' then side_phone := coalesce(nullif(side_tablet, ''), side_desktop); end if;
    exception when others then
      side_desktop := side_out;
      side_tablet := side_out;
      side_phone := side_out;
    end;
  elsif side_out <> '' then
    side_desktop := side_out;
    side_tablet := side_out;
    side_phone := side_out;
  end if;
  return jsonb_build_object(
    'hero_urls', hero_desktop,
    'hero_desktop', hero_desktop,
    'hero_tablet', hero_tablet,
    'hero_phone', hero_phone,
    'rating_banner', case when rb_out = '' then null else rb_out end,
    'side_card', case when side_desktop = '' then null else side_desktop end,
    'side_card_desktop', case when side_desktop = '' then null else side_desktop end,
    'side_card_tablet', case when side_tablet = '' then null else side_tablet end,
    'side_card_phone', case when side_phone = '' then null else side_phone end,
    'configured', cfg
  );
end;
$$;

create or replace function public.admin_set_home_banners(
  p_secret text,
  p_hero_urls jsonb,
  p_rating_banner text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  inp jsonb;
  hero_obj jsonb;
  tier text;
  arr jsonb;
  i int;
  el jsonb;
  s text;
  hero_text text;
  rb text;
begin
  select ss.value into expected from public.site_settings ss where ss.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  inp := coalesce(p_hero_urls, '[]'::jsonb);

  if jsonb_typeof(inp) = 'array' then
    arr := inp;
    if jsonb_array_length(arr) > 24 then
      return jsonb_build_object('ok', false, 'error', 'too_many_hero');
    end if;
    for i in 0 .. jsonb_array_length(arr) - 1 loop
      el := arr -> i;
      if jsonb_typeof(el) is distinct from 'string' then
        return jsonb_build_object('ok', false, 'error', 'bad_hero_item');
      end if;
      s := trim(both from (el #>> '{}'));
      if length(s) > 300000 then
        return jsonb_build_object('ok', false, 'error', 'hero_url_too_long');
      end if;
    end loop;
    hero_obj := jsonb_build_object(
      'desktop', public._parse_hero_url_array(arr),
      'tablet', public._parse_hero_url_array(arr),
      'phone', public._parse_hero_url_array(arr)
    );
  elsif jsonb_typeof(inp) = 'object' then
    hero_obj := '{}'::jsonb;
    foreach tier in array array['desktop', 'tablet', 'phone'] loop
      arr := inp -> tier;
      if arr is null or jsonb_typeof(arr) is distinct from 'array' then
        arr := '[]'::jsonb;
      end if;
      if jsonb_array_length(arr) > 24 then
        return jsonb_build_object('ok', false, 'error', 'too_many_hero');
      end if;
      for i in 0 .. jsonb_array_length(arr) - 1 loop
        el := arr -> i;
        if jsonb_typeof(el) is distinct from 'string' then
          return jsonb_build_object('ok', false, 'error', 'bad_hero_item');
        end if;
        s := trim(both from (el #>> '{}'));
        if length(s) > 300000 then
          return jsonb_build_object('ok', false, 'error', 'hero_url_too_long');
        end if;
      end loop;
      hero_obj := hero_obj || jsonb_build_object(tier, public._parse_hero_url_array(arr));
    end loop;
  else
    return jsonb_build_object('ok', false, 'error', 'bad_hero');
  end if;

  hero_text := hero_obj::text;
  if length(hero_text) > 2000000 then
    return jsonb_build_object('ok', false, 'error', 'hero_payload_too_large');
  end if;
  rb := trim(both from coalesce(p_rating_banner, ''));
  if length(rb) > 300000 then
    return jsonb_build_object('ok', false, 'error', 'rating_banner_too_long');
  end if;
  insert into public.site_settings (key, value)
  values ('home_hero_banners', hero_text)
  on conflict (key) do update set value = excluded.value;
  insert into public.site_settings (key, value)
  values ('rating_section_banner', rb)
  on conflict (key) do update set value = excluded.value;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.get_home_banners() to anon, authenticated;
grant execute on function public.admin_set_home_banners(text, jsonb, text) to anon, authenticated;

create or replace function public.admin_set_home_banners(
  p_secret text,
  p_hero_desktop jsonb default '[]'::jsonb,
  p_hero_tablet jsonb default '[]'::jsonb,
  p_hero_phone jsonb default '[]'::jsonb,
  p_rating_banner text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.admin_set_home_banners(
    p_secret,
    jsonb_build_object(
      'desktop', coalesce(p_hero_desktop, '[]'::jsonb),
      'tablet', coalesce(p_hero_tablet, '[]'::jsonb),
      'phone', coalesce(p_hero_phone, '[]'::jsonb)
    ),
    p_rating_banner
  );
end;
$$;

grant execute on function public.admin_set_home_banners(text, jsonb, jsonb, jsonb, text) to anon, authenticated;

create or replace function public.admin_set_home_banners(
  p_secret text,
  p_hero_desktop jsonb default '[]'::jsonb,
  p_hero_tablet jsonb default '[]'::jsonb,
  p_hero_phone jsonb default '[]'::jsonb,
  p_rating_banner text default null,
  p_side_card text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  res jsonb;
  side text;
  parsed jsonb;
  tier text;
  s text;
begin
  res := public.admin_set_home_banners(
    p_secret,
    jsonb_build_object(
      'desktop', coalesce(p_hero_desktop, '[]'::jsonb),
      'tablet', coalesce(p_hero_tablet, '[]'::jsonb),
      'phone', coalesce(p_hero_phone, '[]'::jsonb)
    ),
    p_rating_banner
  );

  if not coalesce((res->>'ok')::boolean, false) then
    return res;
  end if;

  side := trim(both from coalesce(p_side_card, ''));
  if side like '{%' then
    begin
      parsed := side::jsonb;
      foreach tier in array array['desktop', 'tablet', 'phone'] loop
        s := trim(both from coalesce(parsed ->> tier, ''));
        if length(s) > 300000 then
          return jsonb_build_object('ok', false, 'error', 'side_card_too_long');
        end if;
      end loop;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'bad_side_card');
    end;
  elsif length(side) > 300000 then
    return jsonb_build_object('ok', false, 'error', 'side_card_too_long');
  end if;

  insert into public.site_settings (key, value)
  values ('home_side_card_banner', side)
  on conflict (key) do update set value = excluded.value;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.admin_set_home_banners(text, jsonb, jsonb, jsonb, text, text) to anon, authenticated;

-- ─── Контакты, шаблон WhatsApp, соцсети футера: site_settings, публичное чтение ───
insert into public.site_settings (key, value)
values
  ('site_whatsapp_phone', '77771234567'),
  ('site_call_phone', ''),
  (
    'site_wa_template',
    '*Здравствуйте!*

*Корзина:*
#cart

*Время заказа:* #date
*Сумма:* #sum

*Хочу оформить заказ!*'
  ),
  ('site_footer_social', '{"whatsapp":{"on":true},"instagram":{"on":false,"url":""},"facebook":{"on":false,"url":""},"tiktok":{"on":false,"url":""},"telegram":{"on":false,"url":""},"threads":{"on":false,"url":""}}'),
  ('site_share_image', 'https://chefnetwork.kz/share.jpg')
on conflict (key) do nothing;

create or replace function public.get_site_public_config()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  wa_raw text;
  call_raw text;
  tpl_raw text;
  soc_raw text;
  share_raw text;
  soc_out jsonb;
  cfg boolean;
begin
  select s.value into wa_raw from public.site_settings s where s.key = 'site_whatsapp_phone';
  select s.value into call_raw from public.site_settings s where s.key = 'site_call_phone';
  select s.value into tpl_raw from public.site_settings s where s.key = 'site_wa_template';
  select s.value into soc_raw from public.site_settings s where s.key = 'site_footer_social';
  select s.value into share_raw from public.site_settings s where s.key = 'site_share_image';
  cfg := exists (
    select 1 from public.site_settings s2
    where s2.key in ('site_whatsapp_phone', 'site_call_phone', 'site_wa_template', 'site_footer_social', 'site_share_image')
  );
  soc_out := '{}'::jsonb;
  if soc_raw is not null and length(trim(both from soc_raw)) > 0 then
    begin
      soc_out := soc_raw::jsonb;
      if jsonb_typeof(soc_out) is distinct from 'object' then
        soc_out := '{}'::jsonb;
      end if;
    exception when others then
      soc_out := '{}'::jsonb;
    end;
  end if;
  return jsonb_build_object(
    'configured', cfg,
    'whatsapp_phone', trim(both from coalesce(wa_raw, '')),
    'call_phone', trim(both from coalesce(call_raw, '')),
    'wa_template', coalesce(tpl_raw, ''),
    'footer_social', soc_out,
    'share_image', nullif(trim(both from coalesce(share_raw, '')), '')
  );
end;
$$;

create or replace function public.admin_set_site_public_config(p_secret text, p_config jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  wa text;
  callp text;
  tpl text;
  soc jsonb;
  soc_text text;
  share_img text;
begin
  select ss.value into expected from public.site_settings ss where ss.key = 'admin_rpc_secret';
  if expected is null or p_secret is distinct from expected then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if p_config is null or jsonb_typeof(p_config) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'error', 'bad_payload');
  end if;
  wa := regexp_replace(trim(both from coalesce(p_config->>'whatsapp_phone', '')), '\D', '', 'g');
  if length(wa) < 8 or length(wa) > 15 then
    return jsonb_build_object('ok', false, 'error', 'bad_wa_phone');
  end if;
  callp := regexp_replace(trim(both from coalesce(p_config->>'call_phone', '')), '\D', '', 'g');
  if length(callp) > 15 then
    return jsonb_build_object('ok', false, 'error', 'bad_call_phone');
  end if;
  tpl := coalesce(p_config->>'wa_template', '');
  if length(tpl) > 8000 then
    return jsonb_build_object('ok', false, 'error', 'wa_template_too_long');
  end if;
  soc := coalesce(p_config->'footer_social', '{}'::jsonb);
  if jsonb_typeof(soc) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'error', 'bad_footer_social');
  end if;
  soc_text := soc::text;
  if length(soc_text) > 12000 then
    return jsonb_build_object('ok', false, 'error', 'footer_social_too_long');
  end if;
  share_img := trim(both from coalesce(p_config->>'share_image', ''));
  if length(share_img) > 300000 then
    return jsonb_build_object('ok', false, 'error', 'share_image_too_long');
  end if;
  insert into public.site_settings (key, value)
  values ('site_whatsapp_phone', wa)
  on conflict (key) do update set value = excluded.value;
  insert into public.site_settings (key, value)
  values ('site_call_phone', callp)
  on conflict (key) do update set value = excluded.value;
  insert into public.site_settings (key, value)
  values ('site_wa_template', tpl)
  on conflict (key) do update set value = excluded.value;
  insert into public.site_settings (key, value)
  values ('site_footer_social', soc_text)
  on conflict (key) do update set value = excluded.value;
  insert into public.site_settings (key, value)
  values ('site_share_image', share_img)
  on conflict (key) do update set value = excluded.value;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.get_site_public_config() to anon, authenticated;
grant execute on function public.admin_set_site_public_config(text, jsonb) to anon, authenticated;

-- ─── Публичные числа для главной (SECURITY DEFINER: registrations не читаются anon-ом напрямую) ───
create or replace function public.get_public_site_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'registered_accounts', (select count(*)::int from public.registrations),
    'chefs_in_rating',
      (select count(*)::int from public.chefs c where c.visible_in_rating is distinct from false),
    'shop_products', (select count(*)::int from public.products)
  );
$$;

grant execute on function public.get_public_site_stats() to anon, authenticated;

-- ═══════════════════════════════════════════════════════════════════════════
-- Қауіпсіздік күшейту — PostgREST (anon / authenticated) үшін қолжетімділік
--
-- PostgreSQL қолданады: RLS жеткіліксіз болса немесе қатесіз «INSERT» privilege қосылды деген жағдай үшін қорғаныс.
-- Өзгерту мен оқудан кейбір кестеде тек SECURITY DEFINER RPC жұмыс істейді (кестені иесі RLS-бен алып тартады).
-- Storage (product-images) жабық емес: уақытша legacy admin және кабинет avatar жүктеуі anon кілтімен.
-- Өзгерту жолы: қол қойылған URL / Edge функция немесе қолданылған Supabase JWT + тар саясат.
-- ═══════════════════════════════════════════════════════════════════════════

-- site_settings: admin_rpc_secret және басқа параметрлер — PostgREST арқылы тікелей жол жабылады
alter table if exists public.site_settings enable row level security;

-- Клиенттік рөлдер үшін эксплицитті саясат жоқ → ережелер бойынша «денай»

revoke all on table public.registrations from anon, authenticated;
revoke all on table public.site_settings from anon, authenticated;
revoke all on table public.chef_rating_requests from anon, authenticated;
revoke all on table public.chef_contact_events from anon, authenticated;
revoke all on table public.chef_whatsapp_point_awards from anon, authenticated;

-- Тікелей жол — тек SELECT (өзгерістер тек RPC және DEFINER)
revoke all on table public.chefs from anon, authenticated;
grant select on table public.chefs to anon, authenticated;

revoke all on table public.products from anon, authenticated;
grant select on table public.products to anon, authenticated;

revoke all on table public.product_categories from anon, authenticated;
grant select on table public.product_categories to anon, authenticated;

revoke all on table public.league_configs from anon, authenticated;
grant select on table public.league_configs to anon, authenticated;

-- ─── Рекламные блоки между разделами сайта ─────────────────────────
insert into public.site_settings (key, value)
values ('site_ad_slots', '{}')
on conflict (key) do nothing;

create or replace function public.get_site_ads()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  raw text;
  slots jsonb;
begin
  select s.value into raw from public.site_settings s where s.key = 'site_ad_slots';
  slots := '{}'::jsonb;
  if raw is not null and length(trim(both from raw)) > 0 then
    begin
      slots := raw::jsonb;
      if jsonb_typeof(slots) is distinct from 'object' then
        slots := '{}'::jsonb;
      end if;
    exception when others then
      slots := '{}'::jsonb;
    end;
  end if;
  return jsonb_build_object('configured', true, 'slots', slots);
end;
$$;

create or replace function public.admin_set_site_ads(p_secret text, p_slots jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  expected text;
  out jsonb;
begin
  select s.value into expected from public.site_settings s where s.key = 'admin_rpc_secret';
  if expected is null or trim(both from coalesce(p_secret, '')) = '' or trim(both from coalesce(p_secret, '')) is distinct from trim(both from expected) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  out := coalesce(p_slots, '{}'::jsonb);
  if jsonb_typeof(out) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'error', 'invalid_slots');
  end if;
  insert into public.site_settings (key, value)
  values ('site_ad_slots', out::text)
  on conflict (key) do update set value = excluded.value;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.get_site_ads() to anon, authenticated;
grant execute on function public.admin_set_site_ads(text, jsonb) to anon, authenticated;

-- ─── Тіркелу: тек public.registrations кестесі + RPC (Supabase Dashboard Authentication қажет емес)
-- • SQL editorда жоғарыдағы create extension pgcrypto + функциялар орындалған болуы керек.
-- • Сайт: register_tournament_participant / login_tournament_participant — пароль БД-да bcrypt.
-- • eski auth.users сессиясы: браузерде Local Storage тазалау (eski supabase auth key).
