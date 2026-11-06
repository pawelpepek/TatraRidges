-- PUT connection/line/{id}: a ridge line drawn by hand in the admin panel of the development
-- build (production is read-only, supabase/scripts/production-read-only.sql). The drawn line
-- is a hint for tools/elevation, which looks for the real ridge near it and computes the profile.
--
-- The line must start and end at the ridge's points, either way round; it is stored from
-- PointId1, with its ends set exactly to the points. The profile becomes an empty array: the old
-- one no longer fits the line, and an empty profile marks a hand-drawn line waiting for the
-- script (get_ridge_geometry() still returns it, so the map shows it).

create function public.set_ridge_line(connection_id bigint, line jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	ridge record;
	start_point record;
	end_point record;
	first_vertex jsonb;
	last_vertex jsonb;
	oriented jsonb;
begin
	perform private.assert_admin();

	select "PointId1", "PointId2" into ridge
	from public."PointsConnections"
	where "Id" = connection_id and "Ridge";
	if not found then
		raise exception 'Nie ma grani z Id = %', connection_id using errcode = 'P0002';
	end if;

	if line is null or jsonb_typeof(line) <> 'array' or jsonb_array_length(line) < 2 then
		raise exception 'Linia grani musi mieć co najmniej dwa punkty.' using errcode = '22023';
	end if;
	if exists (
		select 1 from jsonb_array_elements(line) v
		where jsonb_typeof(v) <> 'array' or jsonb_array_length(v) <> 2
			or jsonb_typeof(v -> 0) <> 'number' or jsonb_typeof(v -> 1) <> 'number'
			or (v ->> 0)::numeric not between 49.12 and 49.29
			or (v ->> 1)::numeric not between 19.91 and 20.29
	) then
		raise exception 'Każdy punkt linii to [szerokość, długość] w Tatrach (szerokość <49.12; 49.29>, długość <19.91; 20.29>).'
			using errcode = '22023';
	end if;

	select "Latitude" as lat, "Longitude" as lng into start_point
	from public."MountainPoints" where "Id" = ridge."PointId1";
	select "Latitude" as lat, "Longitude" as lng into end_point
	from public."MountainPoints" where "Id" = ridge."PointId2";

	first_vertex := line -> 0;
	last_vertex := line -> -1;
	if abs((first_vertex ->> 0)::numeric - start_point.lat) < 0.000001
		and abs((first_vertex ->> 1)::numeric - start_point.lng) < 0.000001
		and abs((last_vertex ->> 0)::numeric - end_point.lat) < 0.000001
		and abs((last_vertex ->> 1)::numeric - end_point.lng) < 0.000001 then
		oriented := line;
	elsif abs((first_vertex ->> 0)::numeric - end_point.lat) < 0.000001
		and abs((first_vertex ->> 1)::numeric - end_point.lng) < 0.000001
		and abs((last_vertex ->> 0)::numeric - start_point.lat) < 0.000001
		and abs((last_vertex ->> 1)::numeric - start_point.lng) < 0.000001 then
		select jsonb_agg(v order by i desc) into oriented
		from jsonb_array_elements(line) with ordinality t(v, i);
	else
		raise exception 'Linia musi zaczynać się i kończyć w punktach grani.' using errcode = '22023';
	end if;

	oriented := jsonb_set(oriented, '{0}', jsonb_build_array(start_point.lat, start_point.lng));
	oriented := jsonb_set(oriented, '{-1}', jsonb_build_array(end_point.lat, end_point.lng));

	update public."PointsConnections"
	set "Line" = oriented, "Profile" = '{}'
	where "Id" = connection_id;
end;
$$;

-- Supabase grants execute on new functions in public to anon and authenticated by default.
revoke execute on function public.set_ridge_line(bigint, jsonb) from public, anon;
grant execute on function public.set_ridge_line(bigint, jsonb) to authenticated;
