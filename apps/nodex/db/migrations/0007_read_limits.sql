ALTER TABLE "nodex"."secret_reveals" ADD COLUMN "outcome" text DEFAULT 'revealed' NOT NULL;--> statement-breakpoint
ALTER TABLE "nodex"."secret_reveals" ADD COLUMN "caller_id" uuid;--> statement-breakpoint
ALTER TABLE "nodex"."secret_reveals" ADD COLUMN "alerted_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "secret_reveals_caller_idx" ON "nodex"."secret_reveals" USING btree ("caller_id","revealed_at" DESC NULLS LAST) WHERE "nodex"."secret_reveals"."outcome" = 'revealed';--> statement-breakpoint
CREATE INDEX "secret_reveals_pending_idx" ON "nodex"."secret_reveals" USING btree ("owner_user_id") WHERE "nodex"."secret_reveals"."source" = 'claude' and "nodex"."secret_reveals"."outcome" = 'revealed' and "nodex"."secret_reveals"."alerted_at" is null;--> statement-breakpoint
ALTER TABLE "nodex"."secret_reveals" ADD CONSTRAINT "secret_reveals_outcome_known" CHECK ("nodex"."secret_reveals"."outcome" in ('revealed', 'revoked'));--> statement-breakpoint
-- Every read before this one was mailed on its own.
UPDATE "nodex"."secret_reveals" SET "alerted_at" = "revealed_at" WHERE "source" = 'claude';--> statement-breakpoint
-- RC-48: the gate every Claude read passes, in the read's own transaction and as the person. One caller reads at most
-- 10 values in a rolling hour and 30 in a rolling day. The read that would pass either is logged as `revoked`, costs the
-- caller every live key of its connection, and answers its period; any other read is logged and answers `ok` with its id.
-- The lock makes two parallel reads of one caller count one after the other.
CREATE FUNCTION nodex.claude_read_gate(p_note uuid, p_label text, p_caller uuid, p_via text)
RETURNS TABLE (status text, reveal_id uuid, attempted integer)
LANGUAGE plpgsql
SET search_path = ''
AS $$
declare
  v_hour integer;
  v_day integer;
  v_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nodex_read:' || p_caller::text, 0));
  select count(*) filter (where r.revealed_at > pg_catalog.now() - interval '1 hour'), count(*)
    into v_hour, v_day
    from nodex.secret_reveals r
   where r.caller_id = p_caller and r.outcome = 'revealed' and r.revealed_at > pg_catalog.now() - interval '1 day';
  if v_hour >= 10 or v_day >= 30 then
    insert into nodex.secret_reveals (owner_user_id, note_id, label, source, via, outcome, caller_id)
    values (auth.uid(), p_note, p_label, 'claude', p_via, 'revoked', p_caller);
    perform nodex.revoke_key(k.id) from nodex.keys k where k.revoked_at is null and (k.id = p_caller or k.client_id = p_caller);
    return query select case when v_hour >= 10 then 'hour' else 'day' end, null::uuid, case when v_hour >= 10 then v_hour + 1 else v_day + 1 end;
    return;
  end if;
  insert into nodex.secret_reveals (owner_user_id, note_id, label, source, via, caller_id)
  values (auth.uid(), p_note, p_label, 'claude', p_via, p_caller)
  returning id into v_id;
  return query select 'ok', v_id, 0;
end
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION nodex.claude_read_gate(uuid, text, uuid, text) FROM public, "anon", "authenticated", "service_role";--> statement-breakpoint
GRANT EXECUTE ON FUNCTION nodex.claude_read_gate(uuid, text, uuid, text) TO "authenticated";--> statement-breakpoint
-- RC-43, RC-48: who a key is for the log, the limit and the alert: its connector's or its own name, its owner's address and
-- id, and the id the limit counts under (the connection's client, which outlives each key it re-mints). No API role runs it.
DROP FUNCTION private.nodex_key_caller(text);--> statement-breakpoint
CREATE FUNCTION private.nodex_key_caller(p_hash text)
RETURNS TABLE (via text, email text, owner_id uuid, caller_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  select coalesce(o.client_name, k.name), u.email::text, k.owner_user_id, coalesce(k.client_id, k.id)
    from nodex.keys k
    join auth.users u on u.id = k.owner_user_id
    left join nodex.oauth_clients o on o.id = k.client_id
   where k.hash = p_hash and k.revoked_at is null
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.nodex_key_caller(text) FROM public, "anon", "authenticated", "service_role";--> statement-breakpoint
-- RC-49: claims what the owner has yet to be mailed about, once. Nothing is claimed while the last mail went out less than
-- 15 minutes ago; after, every waiting read is claimed in the one statement that marks it mailed, so two callers never
-- mail one read twice. No API role runs it.
CREATE FUNCTION private.nodex_take_alerts(p_owner uuid)
RETURNS TABLE (id uuid, email text, note text, label text, via text, revealed_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nodex_alert:' || p_owner::text, 0));
  if exists (
    select 1 from nodex.secret_reveals r
     where r.owner_user_id = p_owner and r.source = 'claude' and r.outcome = 'revealed'
       and r.alerted_at > pg_catalog.now() - interval '15 minutes'
  ) then
    return;
  end if;
  return query
    with claimed as (
      update nodex.secret_reveals r set alerted_at = pg_catalog.now()
       where r.owner_user_id = p_owner and r.source = 'claude' and r.outcome = 'revealed' and r.alerted_at is null
      returning r.id, r.note_id, r.label, r.via, r.revealed_at
    )
    select c.id, u.email::text, n.title, c.label, c.via, c.revealed_at
      from claimed c
      join nodex.notes n on n.id = c.note_id
      join auth.users u on u.id = p_owner
     order by c.revealed_at, c.id;
end
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.nodex_take_alerts(uuid) FROM public, "anon", "authenticated", "service_role";--> statement-breakpoint
-- RC-49: the owners with a read waiting for its mail, for the scheduled job.
CREATE FUNCTION private.nodex_alert_owners()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  select distinct r.owner_user_id from nodex.secret_reveals r where r.source = 'claude' and r.outcome = 'revealed' and r.alerted_at is null
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.nodex_alert_owners() FROM public, "anon", "authenticated", "service_role";
