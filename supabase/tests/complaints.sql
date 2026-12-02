-- Run only in an isolated test database. Everything rolls back.
begin;
insert into auth.users(id, email_confirmed_at) values
  ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', null),
  ('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb', null),
  ('cccccccc-cccc-4ccc-cccc-cccccccccccc', now());
insert into public.civic_officers (user_id)
  select id from auth.users
  where id in ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', 'cccccccc-cccc-4ccc-cccc-cccccccccccc')
    and email_confirmed_at is not null;
set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa","is_anonymous":false}';
insert into public.civic_complaints(district, category, area, description)
select 'Bhopal', 'water', 'परीक्षण वार्ड', 'परीक्षण के लिए पानी नहीं आने की शिकायत।' from generate_series(1,5);
do $$
begin
  if exists (select 1 from public.civic_officers) then raise exception 'citizen received an officer grant'; end if;
  begin
    insert into public.civic_officers(user_id) values (auth.uid());
    raise exception 'citizen was able to self-promote';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.civic_complaints) <> 5 then raise exception 'citizen persistence failed'; end if;
  begin
    update public.civic_complaints set citizen_id = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
    raise exception 'citizen was able to change ownership';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.civic_complaints(citizen_id, district, category, area, description, status)
    values ('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb', 'Bhopal', 'water', 'Ward', 'Test submission', 'resolved');
    raise exception 'citizen was able to set protected fields';
  exception when insufficient_privilege then null;
  end;
  update public.civic_complaints set status='under_review';
  if found then raise exception 'citizen updated complaint'; end if;
  begin
    insert into public.civic_complaints(district,category,area,description) values ('Bhopal','water','Ward','Test submission');
    raise exception 'rate limit missing';
  exception when sqlstate 'PT429' then null;
  end;
end $$;
set local request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb"}';
do $$ begin
  if exists (select 1 from public.civic_complaints) then raise exception 'citizen isolation failed'; end if;
end $$;
set local request.jwt.claim.sub = 'cccccccc-cccc-4ccc-cccc-cccccccccccc';
set local request.jwt.claims = '{"sub":"cccccccc-cccc-4ccc-cccc-cccccccccccc"}';
do $$ begin
  begin
    update public.civic_complaints set status='resolved';
    raise exception 'invalid transition allowed';
  exception when sqlstate 'PT409' then null;
  end;
  update public.civic_complaints set status='under_review';
  update public.civic_complaints set status='under_review';
  if (select count(*) from public.civic_complaint_events where from_status='submitted' and to_status='under_review' and officer_id=auth.uid()) <> 5
    then raise exception 'audit or idempotency failed'; end if;
  begin
    update public.civic_complaints set status='in_progress';
    raise sqlstate 'P1001';
  exception when sqlstate 'P1001' then null;
  end;
  if exists (select 1 from public.civic_complaint_events where to_status='in_progress')
    or exists (select 1 from public.civic_complaints where status='in_progress')
    then raise exception 'status or audit survived rollback'; end if;
end $$;
reset role;
delete from public.civic_officers where user_id = 'cccccccc-cccc-4ccc-cccc-cccccccccccc';
set local role authenticated;
do $$ begin
  if exists (select 1 from public.civic_complaints) then raise exception 'revoked officer retained access'; end if;
  update public.civic_complaints set status='in_progress';
  if found then raise exception 'revoked officer updated a complaint'; end if;
end $$;
set local role anon;
do $$ begin
  begin
    perform 1 from public.civic_complaints;
    raise exception 'anonymous access allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
