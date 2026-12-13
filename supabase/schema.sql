-- SIPAB schema for Supabase. Run once in SQL Editor on a new project.
create extension if not exists pgcrypto;
create extension if not exists btree_gist;
create type public.school_role as enum ('admin','operator');
create type public.slot_kind as enum ('lesson','break');

create table public.schools(id uuid primary key default gen_random_uuid(),name text not null,created_at timestamptz default now());
create table public.profiles(id uuid primary key references auth.users(id) on delete cascade,full_name text default '');
create table public.school_members(school_id uuid references public.schools(id) on delete cascade,user_id uuid references public.profiles(id) on delete cascade,role public.school_role not null default 'operator',primary key(school_id,user_id));
create or replace function public.is_school_member(sid uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.school_members where school_id=sid and user_id=auth.uid()) $$;
create or replace function public.is_school_admin(sid uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.school_members where school_id=sid and user_id=auth.uid() and role='admin') $$;

create table public.academic_years(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,name text not null,starts_on date,ends_on date,is_active boolean default false,unique(school_id,id),unique(school_id,name));
create table public.teachers(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,teacher_code text,full_name text not null,is_active boolean default true,unique(school_id,id));
create table public.class_groups(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,academic_year_id uuid not null,level text not null check(level in('SD','SMP','SMA')),grade text not null,group_name text not null,student_count int default 0,unique(school_id,id),foreign key(school_id,academic_year_id) references public.academic_years(school_id,id));
create table public.subjects(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,subject_code text,name text not null,level text not null check(level in('SD','SMP','SMA')),unique(school_id,id));
create table public.rooms(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,name text not null,room_type text default 'classroom',capacity int,is_active boolean default true,unique(school_id,id));
create table public.school_days(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,day_of_week smallint not null check(day_of_week between 1 and 5),is_learning_day boolean default true,start_time time not null default '07:00',lesson_duration_minutes int not null default 45 check(lesson_duration_minutes=45),unique(school_id,day_of_week),unique(school_id,id));
create table public.time_slots(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,school_day_id uuid not null,slot_number smallint not null,kind public.slot_kind not null default 'lesson',label text not null,starts_at time not null,ends_at time not null,check(ends_at>starts_at),unique(school_id,school_day_id,slot_number),unique(school_id,id),foreign key(school_id,school_day_id) references public.school_days(school_id,id));
create table public.teacher_availability(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,teacher_id uuid not null,day_of_week smallint not null check(day_of_week between 1 and 5),starts_at time not null,ends_at time not null,is_available boolean default true,check(ends_at>starts_at),foreign key(school_id,teacher_id) references public.teachers(school_id,id));
create table public.teaching_assignments(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,academic_year_id uuid not null,class_group_id uuid not null,subject_id uuid not null,teacher_id uuid not null,room_id uuid,periods_per_week smallint not null check(periods_per_week>0),preferred_days smallint[] default '{}',is_active boolean default true,foreign key(school_id,academic_year_id) references public.academic_years(school_id,id),foreign key(school_id,class_group_id) references public.class_groups(school_id,id),foreign key(school_id,subject_id) references public.subjects(school_id,id),foreign key(school_id,teacher_id) references public.teachers(school_id,id),foreign key(school_id,room_id) references public.rooms(school_id,id));
create table public.schedules(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,academic_year_id uuid not null,class_group_id uuid not null,subject_id uuid not null,teacher_id uuid not null,room_id uuid,day_of_week smallint not null check(day_of_week between 1 and 5),starts_at time not null,ends_at time not null,status text not null default 'draft' check(status in('draft','published')),created_by uuid references auth.users(id),created_at timestamptz default now(),check(ends_at>starts_at),foreign key(school_id,academic_year_id) references public.academic_years(school_id,id),foreign key(school_id,class_group_id) references public.class_groups(school_id,id),foreign key(school_id,subject_id) references public.subjects(school_id,id),foreign key(school_id,teacher_id) references public.teachers(school_id,id),foreign key(school_id,room_id) references public.rooms(school_id,id));
-- Exclusion constraints are the final database guard against concurrent overlapping published sessions.
alter table public.schedules add constraint no_teacher_overlap exclude using gist(school_id with =,academic_year_id with =,day_of_week with =,teacher_id with =,(tsrange(date '2000-01-01'+starts_at,date '2000-01-01'+ends_at,'[)')) with &&) where(status='published');
alter table public.schedules add constraint no_class_overlap exclude using gist(school_id with =,academic_year_id with =,day_of_week with =,class_group_id with =,(tsrange(date '2000-01-01'+starts_at,date '2000-01-01'+ends_at,'[)')) with &&) where(status='published');
alter table public.schedules add constraint no_room_overlap exclude using gist(school_id with =,academic_year_id with =,day_of_week with =,room_id with =,(tsrange(date '2000-01-01'+starts_at,date '2000-01-01'+ends_at,'[)')) with &&) where(status='published' and room_id is not null);
create table public.schedule_history(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,schedule_id uuid,action text not null,old_data jsonb,new_data jsonb,changed_by uuid references auth.users(id),changed_at timestamptz default now());

alter table public.schools enable row level security;alter table public.profiles enable row level security;alter table public.school_members enable row level security;
create policy "read own profile" on public.profiles for select using(id=auth.uid());
create policy "update own profile" on public.profiles for update using(id=auth.uid()) with check(id=auth.uid());
create policy "member read schools" on public.schools for select using(public.is_school_member(id));
create policy "admin update schools" on public.schools for update using(public.is_school_admin(id)) with check(public.is_school_admin(id));
create policy "member read memberships" on public.school_members for select using(public.is_school_member(school_id));
create policy "admin manage memberships" on public.school_members for all using(public.is_school_admin(school_id)) with check(public.is_school_admin(school_id));

do $$ declare t text; begin
 foreach t in array array['academic_years','teachers','class_groups','subjects','rooms','school_days','time_slots','teacher_availability','teaching_assignments','schedules','schedule_history'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy "members read" on public.%I for select using(public.is_school_member(school_id))',t);
  execute format('create policy "members insert" on public.%I for insert with check(public.is_school_member(school_id))',t);
  execute format('create policy "members update" on public.%I for update using(public.is_school_member(school_id)) with check(public.is_school_member(school_id))',t);
  execute format('create policy "admins delete" on public.%I for delete using(public.is_school_admin(school_id))',t);
 end loop;
end $$;

-- Bootstrap note: create the first Auth user, school, profile and admin membership
-- using a trusted SQL Editor/server-side process. Never expose service_role/secret keys in browser.
