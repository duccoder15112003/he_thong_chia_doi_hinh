-- Revoke residual non-DML privileges (TRUNCATE, REFERENCES, TRIGGER, MAINTAIN)
-- from authenticated on public.rooms, public.slots, and public.votes.
-- PostgreSQL TRUNCATE bypasses RLS, so revoking it closes defense-in-depth exposure.
revoke truncate, references, trigger, maintain
  on public.rooms, public.slots, public.votes
  from authenticated;
