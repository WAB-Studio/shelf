-- Which note is current (RC-53 to RC-55). A note says «Reemplaza a: [[Título]]»; the database keeps the edges, walks
-- them to the head of a chain and, at each save, finds the notes that look like the same topic and say nothing.
CREATE TABLE "nodex"."replacements" (
	"owner_user_id" uuid NOT NULL,
	"note_id" uuid NOT NULL,
	"replaces_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "replacements_note_id_replaces_id_pk" PRIMARY KEY("note_id","replaces_id")
);
--> statement-breakpoint
ALTER TABLE "nodex"."replacements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "nodex"."topic_hints" (
	"owner_user_id" uuid NOT NULL,
	"note_id" uuid NOT NULL,
	"other_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dismissed_at" timestamp with time zone,
	CONSTRAINT "topic_hints_note_id_other_id_pk" PRIMARY KEY("note_id","other_id"),
	CONSTRAINT "topic_hints_distinct" CHECK ("nodex"."topic_hints"."note_id" <> "nodex"."topic_hints"."other_id")
);
--> statement-breakpoint
ALTER TABLE "nodex"."topic_hints" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "nodex"."replacements" ADD CONSTRAINT "replacements_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodex"."replacements" ADD CONSTRAINT "replacements_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "nodex"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodex"."replacements" ADD CONSTRAINT "replacements_replaces_id_notes_id_fk" FOREIGN KEY ("replaces_id") REFERENCES "nodex"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodex"."topic_hints" ADD CONSTRAINT "topic_hints_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodex"."topic_hints" ADD CONSTRAINT "topic_hints_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "nodex"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodex"."topic_hints" ADD CONSTRAINT "topic_hints_other_id_notes_id_fk" FOREIGN KEY ("other_id") REFERENCES "nodex"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "replacements_replaces_idx" ON "nodex"."replacements" USING btree ("replaces_id");--> statement-breakpoint
CREATE INDEX "replacements_owner_user_id_idx" ON "nodex"."replacements" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "topic_hints_other_idx" ON "nodex"."topic_hints" USING btree ("other_id");--> statement-breakpoint
CREATE INDEX "topic_hints_owner_user_id_idx" ON "nodex"."topic_hints" USING btree ("owner_user_id");--> statement-breakpoint
CREATE POLICY "replacements_select_self" ON "nodex"."replacements" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "nodex"."replacements"."owner_user_id");--> statement-breakpoint
CREATE POLICY "topic_hints_select_self" ON "nodex"."topic_hints" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.uid()) = "nodex"."topic_hints"."owner_user_id");--> statement-breakpoint
REVOKE ALL ON TABLE "nodex"."replacements" FROM "anon", "authenticated", "service_role";--> statement-breakpoint
REVOKE ALL ON TABLE "nodex"."topic_hints" FROM "anon", "authenticated", "service_role";--> statement-breakpoint
-- The person reads both; the trigger below and `nodex.dismiss_hint` write them.
GRANT SELECT ON TABLE "nodex"."replacements" TO "authenticated";--> statement-breakpoint
GRANT SELECT ON TABLE "nodex"."topic_hints" TO "authenticated";--> statement-breakpoint
-- The titles a body declares it replaces: the links on a line that starts «Reemplaza a:» (a list dash, a quote mark or
-- bold may come before), case and accents ignored, code left out as in `nodex.link_targets_of`, one per title, in order.
CREATE FUNCTION nodex.replaces_of(p_body text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select coalesce(array_agg(x.target order by x.n, x.ord), '{}'::text[])
    from (
      select distinct on (lower(t.target)) t.target, l.n, t.ord
        from regexp_split_to_table(
               regexp_replace(
                 p_body,
                 '```[^`]*(?:`{1,2}[^`]+)*```|~~~[^~]*(?:~{1,2}[^~]+)*~~~|``(?:[^`\n]|`(?!`))+``|`[^`\n]+`',
                 ' ', 'g'),
               E'\n') with ordinality as l(line, n),
             unnest(nodex.link_targets_of(l.line)) with ordinality as t(target, ord)
       where nodex.fold(l.line) ~ '^\s*(?:[-*>]\s+)?(?:\*\*|__)?reemplaza\s+a\s*:'
       order by lower(t.target), l.n, t.ord
    ) x
$$;
--> statement-breakpoint
-- Two titles that name one topic: trigram similarity of the folded titles from 0.4, or two stems or more in common that
-- are at least 60 % of the shorter title's (RC-55). «Arquitectura A» and «Arquitectura B» are alike; «Compras» and
-- «Compras de enero» share one stem and are not.
CREATE FUNCTION nodex.title_alike(p_a text, p_b text)
RETURNS boolean
LANGUAGE sql
STABLE PARALLEL SAFE STRICT
SET search_path = ''
AS $$
  select extensions.similarity(nodex.fold(p_a), nodex.fold(p_b)) >= 0.4
      or (select s.shared >= 2 and s.shared >= 0.6 * s.fewest
            from (
              select (select count(*) from unnest(a.stems) x where x = any(b.stems)) as shared,
                     least(cardinality(a.stems), cardinality(b.stems)) as fewest
                from (select tsvector_to_array(to_tsvector('nodex.es'::regconfig, nodex.fold(p_a))) as stems) a,
                     (select tsvector_to_array(to_tsvector('nodex.es'::regconfig, nodex.fold(p_b))) as stems) b
            ) s)
$$;
--> statement-breakpoint
-- Keeps a note's edges and hints true to its body. After every save, trash and restore of a note (so no save path can
-- forget it), the note's `Reemplaza a:` titles become rows of `replacements`; a save that would close a loop raises
-- `replacement_cycle` and writes nothing. A note that is trashed replaces nothing.
CREATE FUNCTION nodex.sync_vigencia()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_targets uuid[];
begin
  if new.deleted_at is not null then
    delete from nodex.replacements r where r.note_id = new.id;
    return null;
  end if;

  select coalesce(array_agg(o.id), '{}'::uuid[]) into v_targets
    from nodex.notes o
   where o.owner_user_id = new.owner_user_id and o.deleted_at is null
     and lower(o.title) in (select lower(t) from unnest(nodex.replaces_of(new.body)) t);

  -- A loop: a note it replaces already replaces it, through any number of notes in between (or is the note itself).
  if exists (
    with recursive down(id, depth) as (
      select t, 1 from unnest(v_targets) t
      union
      select r.replaces_id, d.depth + 1 from down d join nodex.replacements r on r.note_id = d.id where d.id <> new.id and d.depth < 50
    )
    select 1 from down d where d.id = new.id
  ) then
    raise exception 'replacement_cycle';
  end if;

  delete from nodex.replacements r where r.note_id = new.id and r.replaces_id <> all (v_targets);
  insert into nodex.replacements (owner_user_id, note_id, replaces_id)
  select new.owner_user_id, new.id, t from unnest(v_targets) t
  on conflict (note_id, replaces_id) do nothing;

  -- The note's open hints are computed again, and a pair another note now answers needs none (a dismissed one is the person's word and stays).
  delete from nodex.topic_hints h
   where h.dismissed_at is null
     and (h.note_id = new.id or (h.other_id = new.id and h.note_id = any (v_targets)));
  if new.folder !~ '^Diario(/|$)' then
    insert into nodex.topic_hints (owner_user_id, note_id, other_id)
    select new.owner_user_id, new.id, c.id
      from (
        select o.id
          from nodex.notes o
         where o.owner_user_id = new.owner_user_id and o.deleted_at is null and o.id <> new.id
           and o.folder !~ '^Diario(/|$)'
           and not (nodex.lower_all(new.link_targets) @> array[lower(o.title)])
           and not (nodex.lower_all(o.link_targets) @> array[lower(new.title)])
           and not exists (select 1 from nodex.replacements r where (r.note_id = new.id and r.replaces_id = o.id) or (r.note_id = o.id and r.replaces_id = new.id))
           and not exists (select 1 from nodex.topic_hints h where h.note_id = o.id and h.other_id = new.id and h.dismissed_at is not null)
           and nodex.title_alike(o.title, new.title)
         order by (split_part(o.folder, '/', 1) = split_part(new.folder, '/', 1)) desc,
                  extensions.similarity(nodex.fold(o.title), nodex.fold(new.title)) desc, o.saved_at desc
         limit 3
      ) c
    on conflict (note_id, other_id) do nothing;
  end if;
  return null;
end
$$;
--> statement-breakpoint
CREATE TRIGGER notes_vigencia AFTER INSERT OR UPDATE OF title, folder, body, deleted_at ON nodex.notes
  FOR EACH ROW EXECUTE FUNCTION nodex.sync_vigencia();
--> statement-breakpoint
-- The notes already written get their edges and hints once; the version trigger is off, this is no save.
ALTER TABLE nodex.notes DISABLE TRIGGER notes_keep_version;
--> statement-breakpoint
UPDATE nodex.notes SET body = body WHERE deleted_at IS NULL;
--> statement-breakpoint
ALTER TABLE nodex.notes ENABLE TRIGGER notes_keep_version;
--> statement-breakpoint
-- What a note's place among its replacements is, as one JSON: the notes it replaces (`replaces`), the live notes that
-- replace it (`replacedBy`), the heads of the chain it ends in (`current`: more than one when it branches) and the path
-- to the first of them (`chain`, the note first). `{}` for a note outside any chain. Depth is bounded at 20; as the person.
CREATE FUNCTION nodex.vigencia_of(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
begin
  if not exists (select 1 from nodex.replacements r where r.note_id = p_id or r.replaces_id = p_id) then
    return '{}'::jsonb;
  end if;
  return (
    with recursive up(id, depth, path) as (
      select r.note_id, 1, array[p_id, r.note_id]
        from nodex.replacements r join nodex.notes n on n.id = r.note_id and n.deleted_at is null
       where r.replaces_id = p_id
      union all
      select r.note_id, u.depth + 1, u.path || r.note_id
        from up u
        join nodex.replacements r on r.replaces_id = u.id
        join nodex.notes n on n.id = r.note_id and n.deleted_at is null
       where u.depth < 20 and not (r.note_id = any (u.path))
    ),
    heads as (
      select u.id, u.depth, u.path
        from up u
       where not exists (select 1 from nodex.replacements r join nodex.notes n on n.id = r.note_id and n.deleted_at is null where r.replaces_id = u.id)
    ),
    first_head as (
      select h.path from heads h join nodex.notes n on n.id = h.id order by h.depth, n.saved_at desc limit 1
    )
    select jsonb_strip_nulls(jsonb_build_object(
      'replaces', (select jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title) order by o.title)
                     from nodex.replacements r join nodex.notes o on o.id = r.replaces_id and o.deleted_at is null where r.note_id = p_id),
      'replacedBy', (select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title) order by n.saved_at desc)
                       from up u join nodex.notes n on n.id = u.id where u.depth = 1),
      'current', (select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title) order by n.saved_at desc)
                    from heads h join nodex.notes n on n.id = h.id),
      'chain', (select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title) order by p.ord)
                  from first_head f cross join lateral unnest(f.path) with ordinality as p(id, ord) join nodex.notes n on n.id = p.id)
    ))
  );
end
$$;
--> statement-breakpoint
-- The hints of a note still worth showing: not dismissed, both notes live, and since the save no link and no
-- replacement have answered them. As the person, so the policies scope it.
CREATE FUNCTION nodex.open_hints(p_note uuid)
RETURNS TABLE (id uuid, title text, folder text)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  select o.id, o.title, o.folder
    from nodex.topic_hints h
    join nodex.notes n on n.id = h.note_id and n.deleted_at is null
    join nodex.notes o on o.id = h.other_id and o.deleted_at is null
   where h.note_id = p_note and h.dismissed_at is null
     and not (nodex.lower_all(n.link_targets) @> array[lower(o.title)])
     and not (nodex.lower_all(o.link_targets) @> array[lower(n.title)])
     and not exists (select 1 from nodex.replacements r where (r.note_id = n.id and r.replaces_id = o.id) or (r.note_id = o.id and r.replaces_id = n.id))
   order by h.created_at, o.title
   limit 3
$$;
--> statement-breakpoint
-- «No tienen que ver»: both directions of the pair are dismissed, so neither note raises it again.
CREATE FUNCTION nodex.dismiss_hint(p_note uuid, p_other uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_owner uuid := nodex.person();
begin
  if (select count(*) from nodex.notes k where k.id in (p_note, p_other) and k.owner_user_id = v_owner) <> 2 then
    raise exception 'note_not_found';
  end if;
  insert into nodex.topic_hints (owner_user_id, note_id, other_id, dismissed_at)
  values (v_owner, p_note, p_other, pg_catalog.now()), (v_owner, p_other, p_note, pg_catalog.now())
  on conflict (note_id, other_id) do update set dismissed_at = coalesce(nodex.topic_hints.dismissed_at, pg_catalog.now());
end
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION nodex.replaces_of(text) FROM public, "anon", "authenticated", "service_role";--> statement-breakpoint
REVOKE ALL ON FUNCTION nodex.title_alike(text, text) FROM public, "anon", "authenticated", "service_role";--> statement-breakpoint
REVOKE ALL ON FUNCTION nodex.sync_vigencia() FROM public, "anon", "authenticated", "service_role";--> statement-breakpoint
REVOKE ALL ON FUNCTION nodex.vigencia_of(uuid) FROM public, "anon", "authenticated", "service_role";--> statement-breakpoint
REVOKE ALL ON FUNCTION nodex.open_hints(uuid) FROM public, "anon", "authenticated", "service_role";--> statement-breakpoint
REVOKE ALL ON FUNCTION nodex.dismiss_hint(uuid, uuid) FROM public, "anon", "authenticated", "service_role";--> statement-breakpoint
GRANT EXECUTE ON FUNCTION nodex.vigencia_of(uuid) TO "authenticated";--> statement-breakpoint
GRANT EXECUTE ON FUNCTION nodex.open_hints(uuid) TO "authenticated";--> statement-breakpoint
GRANT EXECUTE ON FUNCTION nodex.dismiss_hint(uuid, uuid) TO "authenticated";
