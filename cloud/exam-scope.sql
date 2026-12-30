-- Optional extension for 4.13.5. Apply after chapters.sql, with no participants.
-- A private operator must opt a student in and increment revision in the same
-- update. The chapter trial by itself does not grant this capability.
begin;
alter table private.chapter_books
  add column if not exists exam_enabled boolean not null default false,
  add column if not exists exam_scope jsonb not null default '{}';

-- Keep the old response shape when the extra trial is off. Older clients
-- never write these columns, including when editing an edition or a pick.
create or replace function public.chapter_state(p_seen bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare m public.members:=private.me('student'); b private.chapter_books;
begin
  select * into b from private.chapter_books where member=m.id and enabled;
  if not found then return '{"enabled":false}'; end if;
  if p_seen=b.revision then
    return jsonb_build_object('enabled',true,'unchanged',true,'revision',b.revision,'price',private.chapter_price(m.id));
  end if;
  return jsonb_build_object('enabled',true,'revision',b.revision,'prefs',b.prefs,'picks',b.picks,
    'catalog',private.chapter_catalog(),'price',private.chapter_price(m.id))
    || case when b.exam_enabled then jsonb_build_object('examScope',b.exam_scope) else '{}'::jsonb end;
end $$;

-- One guarded replacement per save. A subject using general classification
-- keeps its last selection dormant until its original edition is enabled again.
create or replace function public.exam_scope_write(p_revision bigint,p_scope jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student'); b private.chapter_books;
  catalog jsonb:=private.chapter_catalog(); sub text; part jsonb; c jsonb;
  codes jsonb; code jsonb; previous jsonb; saved jsonb:='{}';
begin
  select * into b from private.chapter_books where member=m.id and enabled and exam_enabled for update;
  if not found then raise exception 'denied'; end if;
  if b.revision is distinct from p_revision then return '{"changed":true}'; end if;
  if jsonb_typeof(p_scope) is distinct from 'object' or octet_length(p_scope::text)>4096
    then raise exception 'bad_data'; end if;
  for sub,part in select * from jsonb_each(p_scope) loop
    c:=catalog->sub;
    if c is null or coalesce(b.prefs->>sub,c->>'edition')<>c->>'edition'
      or jsonb_typeof(part) is distinct from 'object' or part->'edition' is distinct from c->'edition'
      or jsonb_typeof(part->'codes') is distinct from 'array'
      then raise exception 'bad_data'; end if;
    codes:=part->'codes';
    if part-array['edition','codes']<>'{}' or jsonb_array_length(codes)=0 then raise exception 'bad_data'; end if;
    previous:='[]';
    for code in select value from jsonb_array_elements(codes) loop
      if jsonb_typeof(code)<>'string' or not ((c->'chapters') ? (code#>>'{}')) or previous @> jsonb_build_array(code)
        then raise exception 'bad_data'; end if;
      previous:=previous||jsonb_build_array(code);
    end loop;
    saved:=jsonb_set(saved,array[sub],part);
  end loop;
  for sub,part in select * from jsonb_each(b.exam_scope) loop
    if b.prefs->>sub='' then saved:=jsonb_set(saved,array[sub],part); end if;
  end loop;
  if saved is distinct from b.exam_scope then
    update private.chapter_books set exam_scope=saved,revision=revision+1
      where member=m.id returning revision into b.revision;
  end if;
  return jsonb_build_object('revision',b.revision,'examScope',saved);
end $$;

revoke execute on function public.chapter_state(bigint),public.exam_scope_write(bigint,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.chapter_state(bigint),public.exam_scope_write(bigint,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
