begin;
create schema if not exists civic_private;
revoke all on schema civic_private from public, anon, authenticated;

create table public.civic_officers (
  user_id uuid primary key references auth.users(id)
);
create table public.civic_complaints (
  reference uuid primary key default gen_random_uuid(),
  citizen_id uuid not null default auth.uid() references auth.users(id),
  district text not null check (district in ('Bhopal','Indore','Sehore')),
  category text not null check (category in ('water','electricity','roads','sanitation')),
  area text not null check (char_length(btrim(area)) between 2 and 100),
  description text not null check (char_length(btrim(description)) between 10 and 1000),
  status text not null default 'submitted' check (status in ('submitted','under_review','in_progress','resolved')),
  created_at timestamptz not null default now()
);
create index civic_complaints_owner_date on public.civic_complaints(citizen_id, created_at desc);
create table public.civic_complaint_events (
  id uuid primary key default gen_random_uuid(),
  reference uuid not null references public.civic_complaints(reference),
  officer_id uuid not null references auth.users(id),
  from_status text not null,
  to_status text not null,
  changed_at timestamptz not null default now()
);
create index civic_events_reference_date on public.civic_complaint_events(reference, changed_at);

alter table public.civic_officers enable row level security;
alter table public.civic_complaints enable row level security;
alter table public.civic_complaint_events enable row level security;
revoke all on public.civic_officers, public.civic_complaints, public.civic_complaint_events from public, anon, authenticated;
grant select on public.civic_officers, public.civic_complaints, public.civic_complaint_events to authenticated;
grant insert (district, category, area, description), update (status) on public.civic_complaints to authenticated;
create policy civic_own_role on public.civic_officers for select to authenticated using (user_id = (select auth.uid()));
create policy civic_read_complaints on public.civic_complaints for select to authenticated using (
  citizen_id = (select auth.uid()) or exists (select 1 from public.civic_officers where user_id = (select auth.uid()))
);
create policy civic_submit on public.civic_complaints for insert to authenticated with check (
  citizen_id = (select auth.uid()) and status = 'submitted' and not coalesce((select auth.jwt()->>'is_anonymous') = 'true', false)
);
create policy civic_officer_update on public.civic_complaints for update to authenticated using (
  exists (select 1 from public.civic_officers where user_id = (select auth.uid()))
) with check (
  exists (select 1 from public.civic_officers where user_id = (select auth.uid()))
);
create policy civic_read_events on public.civic_complaint_events for select to authenticated using (
  exists (select 1 from public.civic_officers where user_id = (select auth.uid()))
);

create function civic_private.check_submission() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.citizen_id::text, 0));
  if (select count(*) from public.civic_complaints where citizen_id = new.citizen_id
      and created_at > now() - interval '1 hour') >= 5 then
    raise sqlstate 'PT429' using message = 'submission_limit';
  end if;
  return new;
end
$$;
create function civic_private.audit_status() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = new.status then return new; end if;
  if (old.status, new.status) not in (('submitted','under_review'),('under_review','in_progress'),('in_progress','resolved')) then
    raise sqlstate 'PT409' using message = 'invalid_transition';
  end if;
  insert into public.civic_complaint_events(reference, officer_id, from_status, to_status)
    values (new.reference, auth.uid(), old.status, new.status);
  return new;
end
$$;
revoke all on function civic_private.check_submission(), civic_private.audit_status() from public, anon, authenticated;
create trigger civic_limit_submission before insert on public.civic_complaints
  for each row execute function civic_private.check_submission();
create trigger civic_log_status after update of status on public.civic_complaints
  for each row execute function civic_private.audit_status();
commit;
