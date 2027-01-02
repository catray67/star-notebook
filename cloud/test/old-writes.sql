-- Only for tests that run an older version beside this one. The real rules refuse its writes, so what it
-- would do to newer data could no longer be seen. OLD_WRITES=1 sh cloud/test/db.sh
create or replace function public.push(expected bigint, push_id text, head jsonb, items jsonb) returns jsonb
language sql security definer set search_path='' as $$ select public.push(expected,push_id,head,items,2) $$;
