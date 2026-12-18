-- PromptForge — PostgreSQL schema (Neon / Supabase free tier ready)
-- Demo mode runs fully in the browser; wire DATABASE_URL to persist server-side.

create extension if not exists pgcrypto;

create table if not exists prompts (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  intent      text not null default 'custom',
  tags        text[] not null default '{}',
  active_version int not null default 1,
  uses        bigint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists prompt_versions (
  id         uuid primary key default gen_random_uuid(),
  prompt_id  uuid not null references prompts(id) on delete cascade,
  version    int not null,
  body       text not null,
  note       text not null default '',
  author     text not null default '',
  created_at timestamptz not null default now(),
  unique (prompt_id, version)
);

create table if not exists datasets (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  prompt_id  uuid not null references prompts(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists dataset_cases (
  id         uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references datasets(id) on delete cascade,
  vars       jsonb not null default '{}',
  expected   text not null default '',
  note       text,
  created_at timestamptz not null default now()
);

create table if not exists eval_runs (
  id          uuid primary key default gen_random_uuid(),
  prompt_id   uuid not null references prompts(id) on delete cascade,
  version     int not null,
  dataset_id  uuid not null references datasets(id) on delete cascade,
  model       text not null,
  pass_rate   numeric(5,4) not null,
  avg_score   numeric(5,4) not null,
  avg_latency_ms int not null,
  total_cost_usd numeric(12,8) not null default 0,
  live        boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists eval_results (
  id         uuid primary key default gen_random_uuid(),
  run_id     uuid not null references eval_runs(id) on delete cascade,
  case_id    uuid references dataset_cases(id) on delete set null,
  output     text not null,
  pass       boolean not null,
  score      numeric(5,4) not null,
  checks     jsonb not null default '[]',
  latency_ms int not null,
  tokens_in  int not null,
  tokens_out int not null,
  cost_usd   numeric(12,8) not null default 0
);

create table if not exists traces (
  id          uuid primary key default gen_random_uuid(),
  prompt_id   uuid references prompts(id) on delete set null,
  prompt_name text not null,
  version     int not null,
  model       text not null,
  status      text not null check (status in ('ok','error','slow')),
  input       text not null,
  output      text not null,
  tokens_in   int not null,
  tokens_out  int not null,
  cost_usd    numeric(12,8) not null default 0,
  latency_ms  int not null,
  temperature numeric(4,2) not null default 0.4,
  feedback    smallint check (feedback in (-1, 1)),
  live        boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists idx_versions_prompt on prompt_versions(prompt_id, version desc);
create index if not exists idx_cases_dataset on dataset_cases(dataset_id);
create index if not exists idx_runs_prompt on eval_runs(prompt_id, created_at desc);
create index if not exists idx_traces_created on traces(created_at desc);
create index if not exists idx_traces_model_status on traces(model, status);
