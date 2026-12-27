-- Two-step sign-in: a password, then a code sent by email. The database refuses any session that used a password alone.
-- Run this only AFTER the email sender and the two email templates are set up (SETUP-ACCOUNTS.md, "Two-step sign-in"),
-- and after schema.sql. Running it also makes the website start asking for codes.
-- To switch it off again: drop policy "Email code needed" on public.workspaces; drop function public.email_code_required();

create or replace function public.signed_in_with_code() returns boolean
  language sql stable set search_path = ''
  as $$ select exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m
    where m ->> 'method' in ('otp', 'magiclink', 'recovery', 'email/signup', 'email_change', 'invite')
  ) $$;
grant execute on function public.signed_in_with_code() to authenticated;

drop policy if exists "Email code needed" on public.workspaces;
create policy "Email code needed" on public.workspaces
  as restrictive for all to authenticated
  using (public.signed_in_with_code()) with check (public.signed_in_with_code());

create or replace function public.delete_own_account() returns void
  language sql security definer set search_path = ''
  as $$ delete from auth.users where id = auth.uid() and public.signed_in_with_code(); $$;
revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

-- Tells the website to ask for a code
create or replace function public.email_code_required() returns boolean
  language sql immutable set search_path = '' as $$ select true $$;
grant execute on function public.email_code_required() to anon, authenticated;
