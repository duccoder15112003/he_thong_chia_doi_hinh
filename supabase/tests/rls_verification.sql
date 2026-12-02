-- 3-Scenario RLS & Constraint Verification Script
-- Run inside a rolled-back transaction so no test state persists:
--   Get-Content supabase/tests/rls_verification.sql | docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1

begin;

do $$
declare
  v_user_a uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  v_user_b uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2';
  v_slot_id uuid;
  v_count int;
  v_n int;
  v_rows int;
  v_game text;
  i int;
begin
  -- Create two isolated test users in auth.users
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token,
    is_sso_user, is_anonymous
  ) values
    (
      '00000000-0000-0000-0000-000000000000', v_user_a, 'authenticated', 'authenticated',
      'rls-a@test.local', extensions.crypt('TestPass123!', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{"nickname":"UserA"}'::jsonb,
      now(), now(), '', '', '', '', false, false
    ),
    (
      '00000000-0000-0000-0000-000000000000', v_user_b, 'authenticated', 'authenticated',
      'rls-b@test.local', extensions.crypt('TestPass123!', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{"nickname":"UserB"}'::jsonb,
      now(), now(), '', '', '', '', false, false
    );

  -- Verify anon has zero access
  execute 'set local role anon';
  begin
    perform count(*) from public.rooms;
    raise exception 'FAIL: anon should not be able to select from public.rooms';
  exception when sqlstate '42501' then
    null;
  end;
  execute 'reset role';

  -- =========================================================================
  -- SCENARIO 1: Vote Privacy (User B cannot read or forge User A's votes)
  -- =========================================================================
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_a::text, 'role', 'authenticated')::text, true);

  -- Create test room RST234 (safe alphabet) as User A
  insert into public.rooms (code, game) values ('RST234', 'valorant');

  -- Insert a slot and vote as User A
  insert into public.slots (room, label, n)
  values ('RST234', 'Slot Test 1', 0)
  returning id into v_slot_id;

  insert into public.votes (slot) values (v_slot_id);

  select n into v_n from public.slots where id = v_slot_id;
  if v_n <> 1 then
    raise exception 'FAIL S1: Expected slots.n = 1 after User A vote, got %', v_n;
  end if;

  -- Switch to User B
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_b::text, 'role', 'authenticated')::text, true);

  -- User B must NOT see User A's vote row
  select count(*) into v_count from public.votes where slot = v_slot_id;
  if v_count <> 0 then
    raise exception 'FAIL S1: User B saw % votes of User A (expected 0)', v_count;
  end if;

  -- User B must NOT be able to insert a vote forged as User A
  begin
    insert into public.votes (slot, user_id) values (v_slot_id, v_user_a);
    raise exception 'FAIL S1: User B should not be able to forge a vote for User A';
  exception when sqlstate '42501' then
    null;
  end;

  -- User B inserts own vote -> trigger increments slots.n to 2, User B still sees only 1 vote
  insert into public.votes (slot) values (v_slot_id);

  select n into v_n from public.slots where id = v_slot_id;
  if v_n <> 2 then
    raise exception 'FAIL S1: Expected slots.n = 2 after User B vote, got %', v_n;
  end if;

  select count(*) into v_count from public.votes where slot = v_slot_id;
  if v_count <> 1 then
    raise exception 'FAIL S1: Expected User B to see only own 1 vote, saw %', v_count;
  end if;

  raise notice 'PASS Scenario 1: Vote privacy and atomic SECURITY DEFINER count verified.';

  -- =========================================================================
  -- SCENARIO 2: slots.n Tamper Prevention & Schema Constraints
  -- =========================================================================
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_a::text, 'role', 'authenticated')::text, true);

  -- Even host User A cannot UPDATE slots.n directly
  begin
    update public.slots set n = 999 where id = v_slot_id;
    raise exception 'FAIL S2: Host should not have UPDATE privilege on public.slots';
  exception when sqlstate '42501' then
    null;
  end;

  -- Nobody can INSERT a slot with n != 0
  begin
    insert into public.slots (room, label, n) values ('RST234', 'Tampered Slot', 5);
    raise exception 'FAIL S2: Should not allow inserting slot with n != 0';
  exception when sqlstate '42501' then
    null;
  end;

  -- Label > 60 chars must fail check constraint (23514)
  begin
    insert into public.slots (room, label, n) values ('RST234', repeat('a', 61), 0);
    raise exception 'FAIL S2: Label > 60 chars should fail check constraint';
  exception when sqlstate '23514' then
    null;
  end;

  -- Safe 6-char room code alphabet must reject ambiguous chars (0, O, 1, I, L) and lowercase
  begin
    insert into public.rooms (code, game) values ('DEMO24', 'cs2');
    raise exception 'FAIL S2: Room code DEMO24 contains O and must be rejected';
  exception when sqlstate '23514' then
    null;
  end;

  begin
    insert into public.rooms (code, game) values ('RLSTST', 'cs2');
    raise exception 'FAIL S2: Room code RLSTST contains L and must be rejected';
  exception when sqlstate '23514' then
    null;
  end;

  -- Max 20 slots per room (1 already exists, insert 19 more -> 20 total, 21st must fail)
  for i in 2..20 loop
    insert into public.slots (room, label, n) values ('RST234', 'Slot ' || i, 0);
  end loop;

  begin
    insert into public.slots (room, label, n) values ('RST234', 'Slot 21', 0);
    raise exception 'FAIL S2: 21st slot in same room should fail max-20 check';
  exception when sqlstate '23514' then
    null;
  end;

  raise notice 'PASS Scenario 2: slots.n tamper prevention, safe room code alphabet, label <= 60, and max 20 slots verified.';

  -- =========================================================================
  -- SCENARIO 3: Host-Only Room Update & Slot Delete
  -- =========================================================================
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_b::text, 'role', 'authenticated')::text, true);

  -- Non-host User B cannot update host's room (0 rows affected)
  update public.rooms set game = 'cs2' where code = 'RST234';
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL S3: Non-host User B updated % rows of rooms (expected 0)', v_rows;
  end if;

  -- Non-host User B cannot delete slots in host's room (0 rows affected)
  delete from public.slots where id = v_slot_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL S3: Non-host User B deleted % rows of slots (expected 0)', v_rows;
  end if;

  -- Switch back to Host User A
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_a::text, 'role', 'authenticated')::text, true);

  -- Host User A can update game
  update public.rooms set game = 'cs2' where code = 'RST234';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'FAIL S3: Host User A expected to update 1 room row, updated %', v_rows;
  end if;

  select game into v_game from public.rooms where code = 'RST234';
  if v_game <> 'cs2' then
    raise exception 'FAIL S3: Expected game = cs2, got %', v_game;
  end if;

  -- Host User A cannot reassign host to User B (WITH CHECK violation 42501)
  begin
    update public.rooms set host = v_user_b where code = 'RST234';
    raise exception 'FAIL S3: Host reassignment should be blocked by WITH CHECK';
  exception when sqlstate '42501' then
    null;
  end;

  -- Host User A can delete a slot
  delete from public.slots where id = v_slot_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'FAIL S3: Host User A expected to delete 1 slot row, deleted %', v_rows;
  end if;

  raise notice 'PASS Scenario 3: Host-only room update and slot delete verified.';
end
$$;

rollback;
