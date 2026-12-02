-- Initial schema for "Phòng vote & bốc thăm"
-- Implements rooms, slots, votes, safe 6-char room code alphabet,
-- max 20 slots per room guard, SECURITY DEFINER vote count trigger,
-- least-privilege grants, and strict RLS policies.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.rooms (
  code text primary key
    constraint rooms_code_check check (code ~ '^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$'),
  host uuid not null default auth.uid() references auth.users(id) on delete cascade,
  game text not null
    constraint rooms_game_check check (char_length(trim(game)) between 1 and 40),
  teams jsonb,
  bracket jsonb,
  last jsonb,
  created_at timestamptz not null default now()
);

create index rooms_host_idx on public.rooms (host);

create table public.slots (
  id uuid primary key default gen_random_uuid(),
  room text not null references public.rooms(code) on delete cascade,
  label text not null
    constraint slots_label_check check (char_length(label) <= 60 and char_length(trim(label)) >= 1),
  n int not null default 0
    constraint slots_n_non_negative_check check (n >= 0),
  created_at timestamptz not null default now()
);

create index slots_room_created_at_idx on public.slots (room, created_at);

create table public.votes (
  slot uuid not null references public.slots(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (slot, user_id)
);

create index votes_user_id_idx on public.votes (user_id);

-- Enforce max 20 slots per room safely under concurrent inserts
create or replace function private.enforce_max_slots_per_room()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  slot_count int;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('slots:' || new.room));

  select count(*) into slot_count
  from public.slots
  where room = new.room;

  if slot_count >= 20 then
    raise exception 'Room % has reached the maximum of 20 slots', new.room
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_max_slots_per_room() from public, anon, authenticated;

create trigger trg_slots_max_20
  before insert on public.slots
  for each row
  execute function private.enforce_max_slots_per_room();

-- Maintain slots.n atomically via SECURITY DEFINER trigger
create or replace function private.sync_slot_vote_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT') then
    update public.slots
    set n = n + 1
    where id = new.slot;
    return null;
  elsif (tg_op = 'DELETE') then
    update public.slots
    set n = greatest(n - 1, 0)
    where id = old.slot;
    return null;
  end if;
  return null;
end;
$$;

revoke all on function private.sync_slot_vote_count() from public, anon, authenticated;

create trigger trg_votes_sync_slot_count
  after insert or delete on public.votes
  for each row
  execute function private.sync_slot_vote_count();

-- RLS & Least-Privilege Grants
alter table public.rooms enable row level security;
alter table public.slots enable row level security;
alter table public.votes enable row level security;

revoke all on public.rooms from anon;
revoke all on public.slots from anon;
revoke all on public.votes from anon;

grant select, insert, update on public.rooms to authenticated;
revoke delete on public.rooms from authenticated;

grant select, insert, delete on public.slots to authenticated;
revoke update on public.slots from authenticated;

grant select, insert, delete on public.votes to authenticated;
revoke update on public.votes from authenticated;

-- rooms policies
create policy rooms_select_authenticated on public.rooms
  for select to authenticated
  using (true);

create policy rooms_insert_authenticated on public.rooms
  for insert to authenticated
  with check (host = (select auth.uid()));

create policy rooms_update_host on public.rooms
  for update to authenticated
  using (host = (select auth.uid()))
  with check (host = (select auth.uid()));

-- slots policies
create policy slots_select_authenticated on public.slots
  for select to authenticated
  using (true);

create policy slots_insert_authenticated on public.slots
  for insert to authenticated
  with check (n = 0);

create policy slots_delete_host on public.slots
  for delete to authenticated
  using (
    exists (
      select 1
      from public.rooms r
      where r.code = room
        and r.host = (select auth.uid())
    )
  );

-- votes policies (anonymous to peers: each user can only read/write/delete own votes)
create policy votes_select_own on public.votes
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy votes_insert_own on public.votes
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy votes_delete_own on public.votes
  for delete to authenticated
  using (user_id = (select auth.uid()));
