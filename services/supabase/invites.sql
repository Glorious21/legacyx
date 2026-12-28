-- One-time invite links. Only hashes of the secrets are stored, and no names,
-- emails or birth dates. The plan itself lives on Stellar.
create table if not exists public.invites (
  token_hash   text primary key,
  owner_hash   text not null,
  role         text not null check (role in ('heir', 'lawyer', 'backup')),
  expires_at   timestamptz not null,
  account      text,
  key_data     text,
  plan_account text,
  plan_rule    integer,
  created_at   timestamptz not null default now(),
  check ((account is null) = (key_data is null))
);

-- No policies on purpose: only the server's service role key can read or write.
alter table public.invites enable row level security;

-- Newer Supabase projects do not grant access to new tables automatically.
-- Only the server role gets it; the public roles are explicitly refused.
revoke all on table public.invites from anon, authenticated;
grant select, insert, update on table public.invites to service_role;
