-- 30 days of copies, 2027-01-02. Apply ONCE, after shared-account.sql.
-- shared-account.sql keeps what was deleted. What was changed had no copy anywhere: this plan has no
-- automatic backup. From here on:
-- 1. the first change of a day keeps what was there before it, for each question and for the rest of the book,
-- 2. private.rewind puts one book back to the start of a day,
-- 3. only pages that send a deletion after a press on delete (4.13.5.24 and later) may write.
begin;

create table private.daily(
  student uuid not null references public.members(id) on delete cascade,
  qid int not null, -- 0 is the rest of the book: public.books.head
  day date not null,
  data jsonb, -- null: this question was not there when the day began
  primary key(student,qid,day)
);
create index on private.daily(day);
alter table private.daily enable row level security;
revoke all on private.daily from public, anon, authenticated;
create function private.today() returns date language sql stable set search_path='' as
$$ select (now() at time zone 'Asia/Taipei')::date $$;

create or replace function public.push(expected bigint, push_id text, head jsonb, items jsonb, edition int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student'); b public.books; next bigint; today date:=private.today();
begin
  if edition is null or edition<3 then raise exception 'old_page'; end if;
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
  delete from private.daily where day<today-30;
  insert into private.removed(student,qid,data,rev)
    select i.student,i.qid,i.data,i.rev from public.items i
    where i.student=m.id and i.data is not null
      and i.qid in(select (x->>'id')::int from jsonb_array_elements(items) x where coalesce(jsonb_typeof(x->'data'),'null')='null')
    on conflict do nothing;
  if b.rev>0 then
    insert into private.daily(student,qid,day,data)
      select m.id,0,today,b.head
      union all
      select m.id,x.id,today,i.data from (select distinct (e->>'id')::int id from jsonb_array_elements(items) e) x
        left join public.items i on i.student=m.id and i.qid=x.id
      on conflict do nothing;
  end if;
  insert into public.items(student,qid,data,rev)
    select m.id,(x->>'id')::int,nullif(x->'data','null'::jsonb),next from jsonb_array_elements(items) x
    on conflict(student,qid) do update set data=excluded.data,rev=excluded.rev;
  if (select count(*) from public.items i where i.student=m.id and i.data is not null)>5000 then raise exception 'too_many'; end if;
  update public.books k set rev=next,head=push.head,updated_at=now(),
    pushes=(array_append(b.pushes,push.push_id))[greatest(1,cardinality(b.pushes)-28):] where k.student=m.id;
  return jsonb_build_object('ok',true,'rev',next);
end $$;

-- A photo stays as long as a copy uses it.
create or replace function private.spare_photos() returns text[] language sql stable security definer set search_path='' as $$
  with used as(
    select r[1] id from public.items i, regexp_matches(i.data::text,'"([a-f0-9]{32})"','g') r where i.student=(select auth.uid()) and i.data is not null
    union select r[1] from public.books b, regexp_matches(b.head::text,'"([a-f0-9]{32})"','g') r where b.student=(select auth.uid())
    union select r[1] from private.removed k, regexp_matches(k.data::text,'"([a-f0-9]{32})"','g') r where k.student=(select auth.uid())
    union select r[1] from private.daily d, regexp_matches(d.data::text,'"([a-f0-9]{32})"','g') r where d.student=(select auth.uid()))
  select coalesce(array_agg(o.name),'{}') from storage.objects o
  where o.bucket_id='photos' and o.name like (select auth.uid())::text||'/%'
    and split_part(split_part(o.name,'/',2),'.',1) not in(select id from used) $$;

-- For the owner, in the SQL editor only. Without p_go it only counts. Every device takes the result in at its
-- next sync. What is replaced goes to private.removed, so this can be taken back too.
create function private.rewind(p_student uuid, p_day date, p_go boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.books; was jsonb; next bigint; counts jsonb;
begin
  select * into b from public.books where student=p_student for update;
  if not found or p_day is null or p_day>private.today() or p_day<private.today()-30 then raise exception 'bad_day'; end if;
  select jsonb_build_object('back',count(*) filter(where i.data is null),'gone',count(*) filter(where d.data is null),
      'changed',count(*) filter(where i.data is not null and d.data is not null)) into counts
    from (select distinct on(qid) qid,data from private.daily where student=p_student and day>=p_day and qid>0 order by qid,day) d
    left join public.items i on i.student=p_student and i.qid=d.qid where d.data is distinct from i.data;
  if not p_go then return counts; end if;
  next:=b.rev+1;
  select data into was from private.daily where student=p_student and day>=p_day and qid=0 order by day limit 1;
  with d as(select distinct on(qid) qid,data from private.daily where student=p_student and day>=p_day and qid>0 order by qid,day),
    c as(select d.qid,d.data,i.data now,i.rev from d left join public.items i on i.student=p_student and i.qid=d.qid where d.data is distinct from i.data),
    k as(insert into private.removed(student,qid,data,rev) select p_student,qid,now,rev from c where now is not null on conflict do nothing)
  insert into public.items(student,qid,data,rev) select p_student,qid,data,next from c
    on conflict(student,qid) do update set data=excluded.data,rev=excluded.rev;
  -- A number that was given out since then is never given to another question.
  update public.books set rev=next,updated_at=now(),
    head=case when was is null then head else was||jsonb_build_object('serial',greatest((was->>'serial')::int,(head->>'serial')::int)) end
    where student=p_student;
  return counts||jsonb_build_object('rev',next);
end $$;

revoke execute on function private.today(),private.rewind(uuid,date,boolean) from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
