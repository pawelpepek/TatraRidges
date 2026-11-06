-- Production only (2026-11): the data is edited in the development build against the local
-- Supabase and published to production as SQL, so production needs no writes through the API.
-- Takes the execute privilege on the admin's write functions (migration admin_writes) away
-- from `authenticated`; reads (get_tatra_data, get_ridge_geometry) stay open to everyone.
-- Do not run it locally: there the development build signs in and writes through these functions.
-- Grants survive `create or replace`, so later migrations replacing these functions keep this.
-- Safe to run again. To undo: grant execute on the same functions to authenticated.

begin;

revoke execute on function public.move_point(integer, numeric, numeric) from authenticated;
revoke execute on function public.delete_point(integer) from authenticated;
revoke execute on function public.add_connection(integer, integer) from authenticated;
revoke execute on function public.add_route(json) from authenticated;

-- Nobody but the owner may call a write; reads stay public. Expected: four rows with false,
-- two with true.
select
	f.oid::regprocedure as function,
	has_function_privilege('anon', f.oid, 'execute') as anon,
	has_function_privilege('authenticated', f.oid, 'execute') as authenticated
from pg_proc f
where f.pronamespace = 'public'::regnamespace
	and f.proname in ('move_point', 'delete_point', 'add_connection', 'add_route', 'get_tatra_data', 'get_ridge_geometry')
order by 3, 1::text;

commit;
