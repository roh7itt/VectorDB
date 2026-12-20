create table public.workspaces (
  owner uuid primary key default auth.uid() references auth.users on delete cascade,
  content jsonb not null check(jsonb_typeof(content)='object' and octet_length(content::text)<=250000),
  version uuid not null default gen_random_uuid()
);
alter table public.workspaces enable row level security;
revoke all on public.workspaces from anon, public;
grant select, insert, update, delete on public.workspaces to authenticated;
create policy own_workspace on public.workspaces for all to authenticated
 using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
