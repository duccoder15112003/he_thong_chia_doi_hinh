-- Local development seed data (for testing and local development only)
-- Idempotent: safe to re-run without duplicating users, rooms, slots, or votes.

do $$
declare
  v_host_id uuid := '00000000-0000-0000-0000-000000000001';
  v_player_id uuid := '00000000-0000-0000-0000-000000000002';
  v_slot_1 uuid := '00000000-0000-0000-0000-000000000101';
  v_slot_2 uuid := '00000000-0000-0000-0000-000000000102';
  v_slot_3 uuid := '00000000-0000-0000-0000-000000000103';
begin
  -- Demo user 1: HostDemo
  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token,
    is_sso_user,
    is_anonymous
  ) values (
    '00000000-0000-0000-0000-000000000000',
    v_host_id,
    'authenticated',
    'authenticated',
    'host@local.test',
    extensions.crypt('DemoPass123!', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"nickname":"HostDemo"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    '',
    false,
    false
  )
  on conflict (id) do nothing;

  insert into auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  ) values (
    gen_random_uuid(),
    v_host_id,
    jsonb_build_object('sub', v_host_id::text, 'email', 'host@local.test'),
    'email',
    v_host_id::text,
    now(),
    now(),
    now()
  )
  on conflict (provider_id, provider) do nothing;

  -- Demo user 2: PlayerDemo
  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token,
    is_sso_user,
    is_anonymous
  ) values (
    '00000000-0000-0000-0000-000000000000',
    v_player_id,
    'authenticated',
    'authenticated',
    'player@local.test',
    extensions.crypt('DemoPass123!', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"nickname":"PlayerDemo"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    '',
    false,
    false
  )
  on conflict (id) do nothing;

  insert into auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  ) values (
    gen_random_uuid(),
    v_player_id,
    jsonb_build_object('sub', v_player_id::text, 'email', 'player@local.test'),
    'email',
    v_player_id::text,
    now(),
    now(),
    now()
  )
  on conflict (provider_id, provider) do nothing;

  -- Demo room (safe alphabet, omitting 0, O, 1, I, L)
  if not exists (select 1 from public.rooms where code = 'GAME24') then
    insert into public.rooms (code, host, game)
    values ('GAME24', v_host_id, 'lien-quan');

    insert into public.slots (id, room, label, n)
    values
      (v_slot_1, 'GAME24', 'Tối thứ 6 - 20:00', 0),
      (v_slot_2, 'GAME24', 'Tối thứ 7 - 20:30', 0),
      (v_slot_3, 'GAME24', 'Chủ nhật - 19:30', 0);

    -- Trigger trg_votes_sync_slot_count updates slots.n to 2, 1, 0
    insert into public.votes (slot, user_id)
    values
      (v_slot_1, v_host_id),
      (v_slot_1, v_player_id),
      (v_slot_2, v_host_id);
  end if;
end
$$;
