-- Run this in Supabase: SQL Editor > New query > Run
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null, student_id text, program text, year_section text, contact text,
  role text not null default 'student' check (role in ('admin','staff','student')),
  created_at timestamptz default now());

create table categories (id serial primary key, name text unique not null);

create table equipment (
  id serial primary key, code text unique not null, name text not null,
  category_id int references categories(id),
  condition text not null default 'good' check (condition in ('good','fair','damaged','missing')),
  status text not null default 'available' check (status in ('available','borrowed','maintenance','missing')),
  created_at timestamptz default now());

create table borrow_requests (
  id serial primary key,
  equipment_id int not null references equipment(id),
  borrower_id uuid not null references profiles(id),
  purpose text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','borrowed','returned')),
  due_date date not null,
  date_requested timestamptz default now(), date_borrowed timestamptz, date_returned timestamptz,
  return_condition text, remarks text);

create table incident_reports (
  id serial primary key,
  request_id int references borrow_requests(id),
  equipment_id int not null references equipment(id),
  borrower_id uuid not null references profiles(id),
  type text not null check (type in ('damaged','missing')),
  description text, date_reported timestamptz default now(),
  status text not null default 'open' check (status in ('open','resolved')));

-- Auto-create a profile when someone registers
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, student_id, program, year_section, contact)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.raw_user_meta_data->>'student_id',
          new.raw_user_meta_data->>'program', new.raw_user_meta_data->>'year_section', new.raw_user_meta_data->>'contact');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function is_staff() returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('admin','staff')) $$;

-- Row Level Security
alter table profiles enable row level security;
alter table categories enable row level security;
alter table equipment enable row level security;
alter table borrow_requests enable row level security;
alter table incident_reports enable row level security;

create policy "profiles read" on profiles for select using (id = auth.uid() or is_staff());
create policy "profiles edit own" on profiles for update using (id = auth.uid()) with check (id = auth.uid() and role = (select role from profiles where id = auth.uid()));
create policy "categories read" on categories for select to authenticated using (true);
create policy "categories staff" on categories for all using (is_staff()) with check (is_staff());
create policy "equipment read" on equipment for select to authenticated using (true);
create policy "equipment staff" on equipment for all using (is_staff()) with check (is_staff());
create policy "requests read" on borrow_requests for select using (borrower_id = auth.uid() or is_staff());
create policy "requests insert own" on borrow_requests for insert with check (borrower_id = auth.uid() and status = 'pending');
create policy "requests staff update" on borrow_requests for update using (is_staff());
create policy "incidents staff" on incident_reports for all using (is_staff()) with check (is_staff());

insert into categories (name) values ('Laboratory Tools'),('Computers & Peripherals'),('Projectors & AV'),('Electronics Kits'),('Others');

-- After registering your own account, make yourself admin:
-- update profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
