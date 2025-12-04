-- Core tables for Billing Desk

create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  type text default 'Expense',
  created_at timestamptz not null default now()
);

create table if not exists bills (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount numeric(12,2) not null default 0,
  is_variable boolean not null default false,
  frequency text not null check (frequency in ('weekly','monthly','yearly','custom')),
  custom_days integer,
  next_due_date date not null,
  last_paid_at date,
  created_at timestamptz not null default now()
);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  amount numeric(12,2) not null,
  description text,
  category_id uuid references categories(id) on delete set null,
  account_id uuid references accounts(id) on delete set null,
  bill_id uuid references bills(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Optional budgets (by category/month)
create table if not exists budgets (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references categories(id) on delete cascade,
  month text not null, -- YYYY-MM
  limit_amount numeric(12,2) not null,
  created_at timestamptz not null default now(),
  unique (category_id, month)
);

create index if not exists expenses_date_idx on expenses(date);
create index if not exists bills_next_due_idx on bills(next_due_date);
