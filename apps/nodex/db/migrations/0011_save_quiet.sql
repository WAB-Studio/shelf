-- RC-81: a save that changes neither the body nor the folder writes nothing, so «Guardar» never leaves a version that
-- repeats the one before it nor rewrites where the note was saved from (RC-82). Ticking a task box (RC-83) saves through
-- `tick_note`: when the note's current version was saved by the same source less than a minute ago, the tick rewrites
-- that version instead of numbering another, so a run of ticks is one version.
CREATE OR REPLACE FUNCTION nodex.keep_replaced_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
begin
  -- Set by `tick_note` for its own update alone: the row keeps its number and the history gains nothing.
  if pg_catalog.current_setting('nodex.fold', true) = 'on' then
    new.version := old.version;
    new.saved_at := pg_catalog.now();
    return new;
  end if;
  insert into nodex.note_versions (note_id, version, owner_user_id, title, folder, body, saved_at, saved_from)
  values (old.id, old.version, old.owner_user_id, old.title, old.folder, old.body, old.saved_at, old.saved_from);
  new.version := old.version + 1;
  new.saved_at := pg_catalog.now();
  return new;
end
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION nodex.save_note(p_id uuid, p_base_version integer, p_title text, p_folder text, p_body text, p_from text)
RETURNS nodex.note_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_owner uuid := nodex.person();
  v_note nodex.notes;
begin
  p_title := normalize(p_title, NFC);
  perform nodex.check_save(p_title, p_body, p_from, p_folder);
  if p_id is null then
    insert into nodex.notes (owner_user_id, title, folder, body, saved_from)
    values (v_owner, p_title, coalesce(p_folder, ''), coalesce(p_body, ''), p_from)
    returning * into v_note;
    return nodex.note_result_of('created', v_note);
  end if;
  if p_base_version is null then
    raise exception 'base_version_required';
  end if;
  v_note := nodex.lock_note(p_id, v_owner);
  if v_note.version <> p_base_version then
    return nodex.note_result_of('conflict', v_note);
  end if;
  if lower(p_title) <> lower(v_note.title) then
    raise exception 'title_changed';
  end if;
  -- The same text in the same folder is not a save.
  if v_note.body = normalize(coalesce(p_body, ''), NFC) and v_note.folder = normalize(coalesce(p_folder, ''), NFC) then
    return nodex.note_result_of('saved', v_note);
  end if;
  update nodex.notes k
     set folder = coalesce(p_folder, ''), body = coalesce(p_body, ''),
         saved_from = p_from
   where k.id = v_note.id
  returning * into v_note;
  return nodex.note_result_of('saved', v_note);
end
$$;
--> statement-breakpoint
-- Replaces the body alone, under the version it was edited from. Folds into the current version when that one is by `p_from`
-- and under a minute old (its clock restarts, so ticks keep folding while they come within a minute of each other).
CREATE FUNCTION nodex.tick_note(p_id uuid, p_base_version integer, p_body text, p_from text)
RETURNS nodex.note_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_owner uuid := nodex.person();
  v_note nodex.notes;
  v_fold boolean;
begin
  v_note := nodex.lock_note(p_id, v_owner);
  if v_note.version <> p_base_version then
    return nodex.note_result_of('conflict', v_note);
  end if;
  perform nodex.check_save(v_note.title, p_body, p_from, v_note.folder);
  if v_note.body = normalize(coalesce(p_body, ''), NFC) then
    return nodex.note_result_of('saved', v_note);
  end if;
  v_fold := v_note.saved_from = p_from and v_note.saved_at > pg_catalog.now() - interval '1 minute';
  if v_fold then
    perform pg_catalog.set_config('nodex.fold', 'on', true);
  end if;
  update nodex.notes k
     set body = coalesce(p_body, ''), saved_from = p_from
   where k.id = v_note.id
  returning * into v_note;
  perform pg_catalog.set_config('nodex.fold', 'off', true);
  return nodex.note_result_of('saved', v_note);
end
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION nodex.tick_note(uuid, integer, text, text) FROM PUBLIC, "anon", "service_role";
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION nodex.tick_note(uuid, integer, text, text) TO "authenticated";
