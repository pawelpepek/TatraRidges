-- Tests of migration 20261106120000_set_ridge_line. Run with `npm run db:test`.
-- Everything happens in one transaction that is rolled back; ids from 900001.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

select ok(not has_function_privilege('anon', 'public.set_ridge_line(bigint, jsonb)', 'execute'),
	'anon cannot draw ridge lines');

insert into auth.users (id, email) values
	('11111111-1111-1111-1111-111111111111', 'admin@test.local'),
	('22222222-2222-2222-2222-222222222222', 'user@test.local');
insert into public.admins (user_id) values ('11111111-1111-1111-1111-111111111111');

insert into public."MountainPoints"
	("Id", "PointTypeId", "Name", "AlternativeName", "WikiAddress", "PrecisedEvaluation",
	 "WikiLatitude", "WikiLongitude", "Latitude", "Longitude")
values
	(900001, 1, 'Test A', '', '', false, 49.2, 20.0, 49.200000, 20.000000),
	(900002, 1, 'Test B', '', '', false, 49.2, 20.0, 49.201000, 20.002000);
insert into public."PointsConnections" ("Id", "PointId1", "PointId2", "Ridge", "Line", "Profile") values
	(900001, 900001, 900002, true, '[[49.2, 20.0], [49.201, 20.002]]', '{2000,2010}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}', true);
select throws_ok($$ select public.set_ridge_line(900001, '[[49.2, 20.0], [49.201, 20.002]]') $$,
	'42501', 'Brak uprawnień', 'someone who is not an admin cannot draw lines');

select set_config('request.jwt.claims', '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

select lives_ok($$ select public.set_ridge_line(900001, '[[49.2, 20.0], [49.2008, 20.0005], [49.201, 20.002]]') $$,
	'the admin draws a line');
reset role;
select is((select "Line" from public."PointsConnections" where "Id" = 900001),
	'[[49.200000, 20.000000], [49.2008, 20.0005], [49.201000, 20.002000]]'::jsonb,
	'the line is stored with its ends exactly at the points');
select is((select "Profile" from public."PointsConnections" where "Id" = 900001), '{}'::smallint[],
	'the profile is emptied until the script computes it');
select is(
	(select (g ->> 'profile') from json_array_elements(public.get_ridge_geometry()) g where (g ->> 'id')::int = 900001),
	'[]', 'get_ridge_geometry() still returns the drawn line, with no profile');

set local role authenticated;
select lives_ok($$ select public.set_ridge_line(900001, '[[49.2010004, 20.002], [49.2004, 20.0012], [49.2, 20.0]]') $$,
	'a line drawn from the other end is accepted');
reset role;
select is((select "Line" from public."PointsConnections" where "Id" = 900001),
	'[[49.200000, 20.000000], [49.2004, 20.0012], [49.201000, 20.002000]]'::jsonb,
	'and stored from PointId1');

set local role authenticated;
select throws_ok($$ select public.set_ridge_line(900001, '[[49.2, 20.0], [49.21, 20.002]]') $$,
	'22023', 'Linia musi zaczynać się i kończyć w punktach grani.', 'the ends must be the ridge''s points');
select throws_ok($$ select public.set_ridge_line(900001, '[[49.2, 20.0], [50.5, 20.0], [49.201, 20.002]]') $$,
	'22023', null, 'vertices outside the Tatras are refused');

select * from finish();
rollback;
