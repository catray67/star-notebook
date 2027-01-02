-- The daily copies and going back to one. Runs inside a transaction that is undone at the end:
-- sh cloud/test/db.sh && psql -v ON_ERROR_STOP=1 star -f cloud/test/daily.sql
\pset tuples_only on
begin;
create function pg_temp.ok(b boolean,what text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAILED: %',what; end if; raise notice 'ok: %',what; end $$;
insert into auth.users(id,email) values('00000000-0000-4000-8000-00000000000a','a');
insert into public.members(id,name,norm,role,consent) values('00000000-0000-4000-8000-00000000000a','小星','小星','student','{}');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000000a"}',false);
create function pg_temp.q(n int,t text) returns jsonb language sql as $$ select jsonb_build_object('id',n,'data',jsonb_build_object('id',n,'text',t,'imgs',jsonb_build_array(repeat(n::text,32)))) $$;
create function pg_temp.send(n int,h jsonb,i jsonb) returns jsonb language sql as $$ select public.push(n,lpad(n::text,32,'0'),h,i,3) $$;
create function pg_temp.now() returns jsonb language sql as $$ select jsonb_object_agg(qid,data->'text') from public.items where data is not null $$;
-- Day 1: three questions. Day 2: one is changed twice, one is deleted, one is added. Day 3: everything goes wrong.
select pg_temp.send(0,'{"serial":3,"history":["a"]}',jsonb_build_array(pg_temp.q(1,'one'),pg_temp.q(2,'two'),pg_temp.q(3,'three')));
select pg_temp.ok((select count(*) from private.daily)=0,'a new book has nothing to keep yet');
select pg_temp.send(1,'{"serial":4,"history":["a","b"]}',jsonb_build_array(pg_temp.q(1,'one b'),pg_temp.q(4,'four'),'{"id":2,"data":null}'::jsonb));
select pg_temp.send(2,'{"serial":4,"history":["a","b","c"]}',jsonb_build_array(pg_temp.q(1,'one c')));
select pg_temp.ok((select jsonb_object_agg(qid,data->'text') from private.daily where qid>0)='{"1":"one","2":"two","4":null}','only the first change of a day is kept');
update private.daily set day=day-1;update private.removed set at=at-interval '1 day';
select pg_temp.ok(pg_temp.now()='{"1":"one c","3":"three","4":"four"}','the book before the accident');
select pg_temp.send(3,'{"serial":5,"history":[]}',jsonb_build_array(pg_temp.q(1,'broken'),pg_temp.q(5,'five'),'{"id":3,"data":null}'::jsonb,'{"id":4,"data":null}'::jsonb));
select pg_temp.ok(private.rewind('00000000-0000-4000-8000-00000000000a',private.today())='{"back":2,"gone":1,"changed":1}','it counts first');
select pg_temp.ok(pg_temp.now()='{"1":"broken","5":"five"}','and changes nothing by that');
select pg_temp.ok(private.rewind('00000000-0000-4000-8000-00000000000a',private.today(),true)='{"back":2,"gone":1,"changed":1,"rev":5}','back to this morning');
select pg_temp.ok(pg_temp.now()='{"1":"one c","3":"three","4":"four"}','every question is as it was');
select pg_temp.ok((select head='{"serial":5,"history":["a","b","c"]}' from public.books),'so is the rest, but numbers are not given out twice');
select pg_temp.ok((public.pull(4)->'rev')='5' and jsonb_array_length(public.pull(4)->'items')=4,'every device hears about it');
select pg_temp.ok((select count(*) from private.removed where data->>'text' in('broken','five'))=2,'what was replaced is kept too');
select pg_temp.ok(private.rewind('00000000-0000-4000-8000-00000000000a',private.today()-1,true)->>'back'='1' and pg_temp.now()='{"1":"one","2":"two","3":"three"}','and back to the day before');
insert into storage.objects(bucket_id,name,created_at) select 'photos','00000000-0000-4000-8000-00000000000a/'||repeat(c,32)||'.jpg',now()-interval '2 days' from unnest(array['1','2','3','4','5','9']) c;
select pg_temp.ok(public.spare_photos()=jsonb_build_array(repeat('9',32)),'photos of a copy stay');
update private.daily set day=day-31;
select pg_temp.send(6,(select head from public.books),'[]');
select pg_temp.ok((select count(*) from private.daily)=1,'after 30 days the copies are gone');
rollback;
