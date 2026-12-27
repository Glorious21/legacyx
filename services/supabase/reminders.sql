-- Email reminders for plan owners. This is the only place LegacyX keeps an email
-- address. Stopping reminders deletes the row.
create table if not exists public.reminders (
  id           uuid primary key,
  plan_account text not null,
  plan_rule    integer not null,
  email        text not null,
  confirmed    boolean not null default false,
  last_alive   bigint not null default 0,
  level        integer not null default 0,
  created_at   timestamptz not null default now(),
  unique (plan_account, plan_rule)
);

-- No policies on purpose: only the server's service role key can read or write.
alter table public.reminders enable row level security;
revoke all on table public.reminders from anon, authenticated;
grant select, insert, update, delete on table public.reminders to service_role;
