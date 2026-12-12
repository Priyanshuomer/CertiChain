create extension if not exists pgcrypto;

create table if not exists public.org_applications (
  id uuid primary key default gen_random_uuid(),
  wallet text not null unique check (wallet = lower(wallet)),
  org_code text not null unique,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  institute_name text not null,
  institute_type text not null,
  registration_number text not null,
  country text not null,
  state text not null default '',
  city text not null,
  address text not null,
  website text not null default '',
  contact_name text not null,
  contact_email text not null,
  contact_phone text not null default '',
  description text not null default '',
  documents jsonb not null default '[]'::jsonb,
  rejection_reason text,
  reviewed_by text,
  reviewed_at timestamptz,
  tx_hash text,
  attempt int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists org_applications_status_idx on public.org_applications (status, updated_at desc);

-- RLS on with no policies: only the server's service-role key can read or write.
alter table public.org_applications enable row level security;

-- Private bucket for uploaded documents.
insert into storage.buckets (id, name, public)
values ('org-documents', 'org-documents', false)
on conflict (id) do nothing;