-- Run only on an isolated test database after applying the migrations.
begin;
set local role anon;
do $$ begin
  begin
    perform public.civic_reserve_generation(repeat('a', 64));
    raise exception 'anonymous RPC call was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
set local role authenticated;
do $$ begin
  begin
    perform public.civic_reserve_generation(repeat('a', 64));
    raise exception 'citizen RPC call was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
set local role service_role;
do $$ begin
  if public.civic_reserve_generation('bad') then raise exception 'invalid digest allowed'; end if;
  if not public.civic_reserve_generation(repeat('a', 64))
    or not public.civic_reserve_generation(repeat('a', 64))
    or public.civic_reserve_generation(repeat('a', 64)) then
    raise exception 'client limit failed';
  end if;
  if not public.civic_reserve_generation(repeat('b', 64))
    or public.civic_reserve_generation(repeat('c', 64)) then
    raise exception 'global minute limit failed';
  end if;
  if has_table_privilege((select c.oid from pg_class c join pg_namespace n on c.relnamespace = n.oid
      where n.nspname = 'civic_private' and c.relname = 'generation_attempts'), 'SELECT,INSERT,UPDATE,DELETE') then
    raise exception 'service role has direct budget table privileges';
  end if;
end $$;
reset role;
update civic_private.generation_attempts set reserved_at = clock_timestamp() - interval '2 minutes';
insert into civic_private.generation_attempts
select clock_timestamp() - interval '2 minutes', repeat('a', 64) from generate_series(1,17);
set local role service_role;
do $$ begin
  if public.civic_reserve_generation(repeat('c', 64)) then raise exception 'daily budget failed'; end if;
end $$;
reset role;
update civic_private.generation_attempts set reserved_at = clock_timestamp() - interval '25 hours';
set local role service_role;
do $$ begin
  if not public.civic_reserve_generation(repeat('c', 64)) then raise exception 'expired attempts counted'; end if;
end $$;
rollback;
