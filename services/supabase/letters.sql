-- Legacy letters. `sealed` is encrypted by the server with a key that is never
-- stored here, so this database alone can't show a letter.
create table if not exists public.letters (
  plan_account text not null,
  plan_rule    integer not null,
  sealed       text not null,
  -- Set once Stellar shows that the heir received this plan's money.
  released     boolean not null default false,
  updated_at   timestamptz not null default now(),
  primary key (plan_account, plan_rule)
);

-- No policies on purpose: only the server's service role key can read or write.
alter table public.letters enable row level security;
revoke all on table public.letters from anon, authenticated;
grant select, insert, update, delete on table public.letters to service_role;
