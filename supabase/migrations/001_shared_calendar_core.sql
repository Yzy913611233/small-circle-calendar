create extension if not exists pgcrypto;

create type public.membership_status as enum ('pending', 'accepted', 'blocked');
create type public.availability_period as enum ('day', 'night');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_url text,
  timezone text not null default 'Asia/Shanghai',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);

create table public.circle_members (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid not null references public.profiles(id),
  status public.membership_status not null default 'pending',
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);

create table public.availability (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  available_date date not null,
  period public.availability_period not null,
  note text check (char_length(note) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (circle_id, user_id, available_date, period)
);

create or replace function public.is_circle_member(target_circle_id uuid)
returns boolean language sql security definer stable set search_path = public
as $$
  select exists (
    select 1 from public.circle_members
    where circle_id = target_circle_id and user_id = auth.uid() and status = 'accepted'
  );
$$;

create or replace function public.shares_circle_with(target_user_id uuid)
returns boolean language sql security definer stable set search_path = public
as $$
  select exists (
    select 1
    from public.circle_members mine
    join public.circle_members theirs on theirs.circle_id = mine.circle_id
    where mine.user_id = auth.uid()
      and mine.status = 'accepted'
      and theirs.user_id = target_user_id
      and theirs.status = 'accepted'
  );
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', '新用户'));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.availability enable row level security;

create policy "profiles read shared" on public.profiles for select using (id = auth.uid() or public.shares_circle_with(id));
create policy "profiles update self" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "members read circles" on public.circles for select using (public.is_circle_member(id) or owner_id = auth.uid());
create policy "users create circles" on public.circles for insert with check (owner_id = auth.uid());
create policy "owners update circles" on public.circles for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "members read memberships" on public.circle_members for select using (user_id = auth.uid() or public.is_circle_member(circle_id));
create policy "owners invite members" on public.circle_members for insert with check (
  invited_by = auth.uid()
  and exists (select 1 from public.circles where id = circle_id and owner_id = auth.uid())
);
create policy "users answer invitations" on public.circle_members for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "members or owners remove memberships" on public.circle_members for delete using (
  user_id = auth.uid()
  or exists (select 1 from public.circles where id = circle_id and owner_id = auth.uid())
);

create policy "members read availability" on public.availability for select using (public.is_circle_member(circle_id));
create policy "members create own availability" on public.availability for insert with check (user_id = auth.uid() and public.is_circle_member(circle_id));
create policy "members update own availability" on public.availability for update using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_circle_member(circle_id));
create policy "members delete own availability" on public.availability for delete using (user_id = auth.uid());

alter publication supabase_realtime add table public.circle_members;
alter publication supabase_realtime add table public.availability;

create index availability_circle_date_idx on public.availability (circle_id, available_date, period);
