-- RF-44, a data step kept apart from 0121 so it can be dropped or held on its own. Deletes only what RF-44 proves is
-- the harness's: an audit row with no actor and no owner whose action is DELETE (the recurring generator, the only
-- other claimless writer, only inserts). A both-null INSERT or UPDATE row is not proved and stays. No policy lets
-- anyone read these rows, so this frees space and changes no answer.
DELETE FROM finances.audit_log
WHERE actor_user_id IS NULL AND owner_user_id IS NULL AND action = 'DELETE';
