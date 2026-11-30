-- UdhaarSaathi's private server-side store.
-- Never expose this table through anon/authenticated roles or put the service
-- role key in browser code. The application uses revision-checked writes so
-- concurrent serverless instances cannot silently overwrite a newer ledger.
create table if not exists public.udhaarsaathi_store (
  id text primary key check (id = 'primary'),
  revision bigint not null default 0 check (revision >= 0),
  data jsonb not null default '{"accounts":[],"shops":{},"sessions":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.udhaarsaathi_store enable row level security;
revoke all on table public.udhaarsaathi_store from anon, authenticated;
grant select, insert, update on table public.udhaarsaathi_store to service_role;
