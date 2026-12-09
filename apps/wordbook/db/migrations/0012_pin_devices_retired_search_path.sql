-- The body touches only `old`, `new` and the built-in `RAISE`, so an empty search_path resolves everything.
ALTER FUNCTION "reading"."devices_retired_is_final"() SET search_path = '';
