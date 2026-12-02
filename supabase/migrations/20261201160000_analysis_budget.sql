begin;

create table civic_private.generation_attempts (
  reserved_at timestamptz not null,
  client_digest text not null
);
alter table civic_private.generation_attempts enable row level security;
revoke all on civic_private.generation_attempts from public, anon, authenticated, service_role;

create function public.civic_reserve_generation(client_digest text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  reservation_time timestamptz;
begin
  if client_digest is null or client_digest !~ '^[0-9a-f]{64}$' then return false; end if;
  -- Serialize quota checks and reservations across all application instances.
  perform pg_catalog.pg_advisory_xact_lock(6092194918201559::bigint);
  reservation_time := pg_catalog.clock_timestamp();
  delete from civic_private.generation_attempts where reserved_at <= reservation_time - interval '24 hours';
  if (select count(*) from civic_private.generation_attempts) >= 20
    or (select count(*) from civic_private.generation_attempts where reserved_at > reservation_time - interval '60 seconds') >= 3
    or (select count(*) from civic_private.generation_attempts as attempt
        where attempt.client_digest = civic_reserve_generation.client_digest
          and reserved_at > reservation_time - interval '60 seconds') >= 2
  then return false; end if;
  insert into civic_private.generation_attempts values (reservation_time, client_digest);
  return true;
end
$$;

revoke all on function public.civic_reserve_generation(text) from public, anon, authenticated;
grant execute on function public.civic_reserve_generation(text) to service_role;
commit;
