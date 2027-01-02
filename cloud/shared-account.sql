-- One account on many devices and in many windows, 2027-01-02.
-- On 2027-01-02 a page that showed an old book kept taking 14 new questions, and their photos, off the
-- cloud. Such a page cannot be told from a real deletion by its request alone. So from here on:
-- 1. only pages that check their book before they send (4.13.5.22 and later) may write,
-- 2. a question that is taken off is kept for 30 days,
-- 3. a photo that a question still uses, or that a kept question used, cannot be removed by anyone.
begin;

create table private.removed(
  student uuid not null references public.members(id) on delete cascade,
  qid int not null,
  data jsonb not null,
  rev bigint not null,
  at timestamptz not null default now(),
  primary key(student,qid,rev)
);
create index on private.removed(at);
alter table private.removed enable row level security;
revoke all on private.removed from public, anon, authenticated;

create function public.push(expected bigint, push_id text, head jsonb, items jsonb, edition int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student'); b public.books; next bigint;
begin
  if edition is null or edition<2 then raise exception 'old_page'; end if;
  if push_id !~ '^[a-f0-9]{32}$' or jsonb_typeof(head)<>'object' or jsonb_typeof(items)<>'array'
    or jsonb_array_length(items)>3000 or pg_column_size(head)>2000000 then raise exception 'bad_data'; end if;
  insert into public.books(student) values(m.id) on conflict do nothing;
  select * into b from public.books where student=m.id for update;
  if push_id=any(b.pushes) then return jsonb_build_object('ok',true,'rev',b.rev,'again',true); end if;
  if b.rev<>expected then return jsonb_build_object('ok',false,'rev',b.rev); end if;
  if exists(select 1 from jsonb_array_elements(items) x where jsonb_typeof(x->'id')<>'number' or pg_column_size(x)>400000
    or not (jsonb_typeof(x->'data') in('object','null')) or (jsonb_typeof(x->'data')='object' and x->'data'->'id' is distinct from x->'id'))
    then raise exception 'bad_data'; end if;
  next:=b.rev+1;
  delete from private.removed where at<now()-interval '30 days';
  insert into private.removed(student,qid,data,rev)
    select i.student,i.qid,i.data,i.rev from public.items i
    where i.student=m.id and i.data is not null
      and i.qid in(select (x->>'id')::int from jsonb_array_elements(items) x where coalesce(jsonb_typeof(x->'data'),'null')='null')
    on conflict do nothing;
  insert into public.items(student,qid,data,rev)
    select m.id,(x->>'id')::int,nullif(x->'data','null'::jsonb),next from jsonb_array_elements(items) x
    on conflict(student,qid) do update set data=excluded.data,rev=excluded.rev;
  if (select count(*) from public.items i where i.student=m.id and i.data is not null)>5000 then raise exception 'too_many'; end if;
  update public.books k set rev=next,head=push.head,updated_at=now(),
    pushes=(array_append(b.pushes,push.push_id))[greatest(1,cardinality(b.pushes)-28):] where k.student=m.id;
  return jsonb_build_object('ok',true,'rev',next);
end $$;

-- Pages before 4.13.5.22 still read everything. What they save stays on their device until they are opened
-- again with the new version, and is sent then.
create or replace function public.push(expected bigint, push_id text, head jsonb, items jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform private.me('student');
  raise exception 'denied';
end $$;

-- The caller's photos that nothing uses: no question, no study material, no question kept for 30 days.
create function private.spare_photos() returns text[] language sql stable security definer set search_path='' as $$
  with used as(
    select r[1] id from public.items i, regexp_matches(i.data::text,'"([a-f0-9]{32})"','g') r where i.student=(select auth.uid()) and i.data is not null
    union select r[1] from public.books b, regexp_matches(b.head::text,'"([a-f0-9]{32})"','g') r where b.student=(select auth.uid())
    union select r[1] from private.removed k, regexp_matches(k.data::text,'"([a-f0-9]{32})"','g') r where k.student=(select auth.uid()))
  select coalesce(array_agg(o.name),'{}') from storage.objects o
  where o.bucket_id='photos' and o.name like (select auth.uid())::text||'/%'
    and split_part(split_part(o.name,'/',2),'.',1) not in(select id from used) $$;
drop policy "own photos: remove" on storage.objects;
create policy "own photos: remove" on storage.objects for delete to authenticated
  using(bucket_id='photos' and private.own_photo(name) and name=any((select private.spare_photos())::text[]));

-- Photos whose 30 days are over. A new photo arrives before its question, so the last day is left out.
create function public.spare_photos() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.members:=private.me('student');
begin
  return (select coalesce(jsonb_agg(split_part(split_part(o.name,'/',2),'.',1)),'[]') from storage.objects o
    where o.bucket_id='photos' and o.created_at<now()-interval '1 day' and o.name=any(private.spare_photos()));
end $$;

revoke execute on function public.push(bigint,text,jsonb,jsonb,int),public.push(bigint,text,jsonb,jsonb),
  public.spare_photos(),private.spare_photos() from public,anon,authenticated,service_role;
grant execute on function public.push(bigint,text,jsonb,jsonb,int),public.push(bigint,text,jsonb,jsonb),
  public.spare_photos(),private.spare_photos() to authenticated;
notify pgrst,'reload schema';
commit;
