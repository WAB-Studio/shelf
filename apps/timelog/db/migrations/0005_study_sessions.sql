CREATE TABLE "timelog"."study_sessions" (
	"user_id" uuid NOT NULL,
	"device" text NOT NULL,
	"day" date NOT NULL,
	"session" text NOT NULL,
	"course" text NOT NULL,
	"first_at" timestamp with time zone NOT NULL,
	"last_at" timestamp with time zone NOT NULL,
	"seconds" integer NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_sessions_user_id_device_day_session_pk" PRIMARY KEY("user_id","device","day","session"),
	CONSTRAINT "study_sessions_seconds_range" CHECK ("timelog"."study_sessions"."seconds" between 1 and 86400),
	CONSTRAINT "study_sessions_device_length" CHECK (char_length("timelog"."study_sessions"."device") between 1 and 80),
	CONSTRAINT "study_sessions_session_length" CHECK (char_length("timelog"."study_sessions"."session") between 1 and 80),
	CONSTRAINT "study_sessions_course_length" CHECK (char_length("timelog"."study_sessions"."course") between 1 and 200)
);
--> statement-breakpoint
ALTER TABLE "timelog"."study_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "timelog"."study_sessions" ADD CONSTRAINT "study_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "study_sessions_user_id_day_idx" ON "timelog"."study_sessions" USING btree ("user_id","day");--> statement-breakpoint
CREATE POLICY "study_sessions_select_self" ON "timelog"."study_sessions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "timelog"."study_sessions"."user_id");
--> statement-breakpoint
REVOKE ALL ON TABLE "timelog"."study_sessions" FROM "anon", "authenticated", "service_role";
--> statement-breakpoint
ALTER TABLE "timelog"."study_sessions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT ON TABLE "timelog"."study_sessions" TO "authenticated";
--> statement-breakpoint
-- `replace_days_for` grows one more optional part of a day (RT-37): `study_sessions: [{ session, course, first, last,
-- seconds }]`, on the same rule as `claude_sessions`: named, it replaces that device's day whole; left out, it stays.
-- `replace_days` reaches it unchanged.
CREATE OR REPLACE FUNCTION "timelog"."replace_days_for"(person uuid, device text, days jsonb)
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
  written := written + more;

  delete from timelog.study_sessions s
   where s.user_id = person
     and s.device = replace_days_for.device
     and s.day in (select (d ->> 'day')::date from jsonb_array_elements(days) d where jsonb_typeof(d -> 'study_sessions') = 'array');
  insert into timelog.study_sessions (user_id, device, day, session, course, first_at, last_at, seconds)
  select person, replace_days_for.device, (d ->> 'day')::date, a ->> 'session', a ->> 'course',
         (a ->> 'first')::timestamptz, (a ->> 'last')::timestamptz, (a ->> 'seconds')::integer
    from jsonb_array_elements(days) d
   cross join jsonb_array_elements(d -> 'study_sessions') a
   where jsonb_typeof(d -> 'study_sessions') = 'array';
  get diagnostics more = row_count;
  return written + more;
end
$$;
