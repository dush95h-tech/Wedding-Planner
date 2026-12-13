-- Everly wedding planner schema
-- Run this in Supabase SQL Editor after creating the admin user in Authentication.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'admin' check (role in ('admin', 'member')),
  created_at timestamptz not null default now()
);

create table if not exists public.weddings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  partner_one text not null default '',
  partner_two text not null default '',
  wedding_date date,
  budget numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  title text not null,
  category text not null default 'General',
  due_date date,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.guests (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  name text not null,
  email text,
  rsvp_status text not null default 'pending' check (rsvp_status in ('pending', 'yes', 'no')),
  plus_one boolean not null default false,
  meal_preference text,
  created_at timestamptz not null default now()
);

create table if not exists public.budget_items (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  name text not null,
  category text not null default 'General',
  estimated_amount numeric(12,2) not null default 0,
  actual_amount numeric(12,2) not null default 0,
  paid boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  name text not null,
  category text not null default 'General',
  contact_email text,
  contact_phone text,
  status text not null default 'considering' check (status in ('considering', 'contacted', 'booked')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.weddings enable row level security;
alter table public.tasks enable row level security;
alter table public.guests enable row level security;
alter table public.budget_items enable row level security;
alter table public.vendors enable row level security;

create policy "Users can manage their profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "Owners can manage weddings" on public.weddings for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Owners can manage tasks" on public.tasks for all using (exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = auth.uid())) with check (exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = auth.uid()));
create policy "Owners can manage guests" on public.guests for all using (exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = auth.uid())) with check (exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = auth.uid()));
create policy "Owners can manage budget" on public.budget_items for all using (exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = auth.uid())) with check (exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = auth.uid()));
create policy "Owners can manage vendors" on public.vendors for all using (exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = auth.uid())) with check (exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = auth.uid()));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, split_part(new.email, '@', 1));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();
