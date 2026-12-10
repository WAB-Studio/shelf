-- The upload's body for a person already proven (RT-02): `replace_days` reaches it from a key, the uploader's door
-- from a verified Supabase access token. Executable by no API role: the app connects as the owner, and only it can
-- name a person.
CREATE FUNCTION "timelog"."replace_days_for"(person uuid, device text, days jsonb)
RETURNS integer
LANGUAGE plpgsql
SET search_path = ''
AS $$
declare
  written integer := 0;
  more integer;
begin
  -- Two uploads of one person (two keys, or a key and a session) can reach the same device at once.
  perform pg_advisory_xact_lock(hashtextextended(person::text || '/' || replace_days_for.device, 0));

  delete from timelog.app_seconds s
   where s.user_id = person
     and s.device = replace_days_for.device
     and s.day in (select (d ->> 'day')::date from jsonb_array_elements(days) d);
  insert into timelog.app_seconds (user_id, device, day, app, seconds)
  select person, replace_days_for.device, (d ->> 'day')::date, a ->> 'app', (a ->> 'seconds')::integer
    from jsonb_array_elements(days) d
   cross join jsonb_array_elements(d -> 'apps') a;
  get diagnostics more = row_count;
  written := written + more;

  delete from timelog.site_seconds s
   where s.user_id = person
     and s.device = replace_days_for.device
     and s.day in (select (d ->> 'day')::date from jsonb_array_elements(days) d where jsonb_typeof(d -> 'sites') = 'array');
  insert into timelog.site_seconds (user_id, device, day, host, seconds)
  select person, replace_days_for.device, (d ->> 'day')::date, a ->> 'host', (a ->> 'seconds')::integer
    from jsonb_array_elements(days) d
   cross join jsonb_array_elements(d -> 'sites') a
   where jsonb_typeof(d -> 'sites') = 'array';
  get diagnostics more = row_count;
  written := written + more;

  delete from timelog.window_seconds s
   where s.user_id = person
     and s.device = replace_days_for.device
     and s.day in (select (d ->> 'day')::date from jsonb_array_elements(days) d where jsonb_typeof(d -> 'windows') = 'array');
  insert into timelog.window_seconds (user_id, device, day, app, title, seconds)
  select person, replace_days_for.device, (d ->> 'day')::date, a ->> 'app', a ->> 'title', (a ->> 'seconds')::integer
    from jsonb_array_elements(days) d
   cross join jsonb_array_elements(d -> 'windows') a
   where jsonb_typeof(d -> 'windows') = 'array';
  get diagnostics more = row_count;
  written := written + more;

  delete from timelog.page_seconds s
   where s.user_id = person
     and s.device = replace_days_for.device
     and s.day in (select (d ->> 'day')::date from jsonb_array_elements(days) d where jsonb_typeof(d -> 'pages') = 'array');
  insert into timelog.page_seconds (user_id, device, day, host, url, title, seconds)
  select person, replace_days_for.device, (d ->> 'day')::date, a ->> 'host', a ->> 'url', a ->> 'title', (a ->> 'seconds')::integer
    from jsonb_array_elements(days) d
   cross join jsonb_array_elements(d -> 'pages') a
   where jsonb_typeof(d -> 'pages') = 'array';
  get diagnostics more = row_count;
  written := written + more;

  delete from timelog.claude_code_seconds s
   where s.user_id = person
     and s.device = replace_days_for.device
     and s.day in (select (d ->> 'day')::date from jsonb_array_elements(days) d where jsonb_typeof(d -> 'claude_code_seconds') = 'number');
  insert into timelog.claude_code_seconds (user_id, device, day, seconds)
  select person, replace_days_for.device, (d ->> 'day')::date, (d ->> 'claude_code_seconds')::integer
    from jsonb_array_elements(days) d
   where jsonb_typeof(d -> 'claude_code_seconds') = 'number'
     and (d ->> 'claude_code_seconds')::integer > 0;
  get diagnostics more = row_count;
  written := written + more;

  delete from timelog.claude_sessions s
   where s.user_id = person
     and s.device = replace_days_for.device
     and s.day in (select (d ->> 'day')::date from jsonb_array_elements(days) d where jsonb_typeof(d -> 'claude_sessions') = 'array');
  insert into timelog.claude_sessions (user_id, device, day, session, project, first_at, last_at, seconds)
  select person, replace_days_for.device, (d ->> 'day')::date, a ->> 'session', a ->> 'project',
         (a ->> 'first')::timestamptz, (a ->> 'last')::timestamptz, (a ->> 'seconds')::integer
    from jsonb_array_elements(days) d
   cross join jsonb_array_elements(d -> 'claude_sessions') a
   where jsonb_typeof(d -> 'claude_sessions') = 'array';
  get diagnostics more = row_count;
  return written + more;
end
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "timelog"."replace_days_for"(uuid, text, jsonb) FROM public, anon, authenticated, service_role;
--> statement-breakpoint
-- The key's door, unchanged in what it answers: null for a key that is unknown or revoked.
CREATE OR REPLACE FUNCTION "timelog"."replace_days"(hash bytea, device text, days jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  person uuid;
begin
  select p.user_id into person from timelog.person_for_key(hash) p;
  if person is null then
    return null;
  end if;
  return timelog.replace_days_for(person, replace_days.device, replace_days.days);
end
$$;
