\set ON_ERROR_STOP 1
\pset tuples_only on
-- helpers
create schema t; grant usage on schema t to authenticated, anon, service_role;
create function t.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claims',json_build_object('sub',u)::text,false); end $$;
create function t.ok(b boolean, what text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAILED: %',what; end if; end $$;
create function t.fails(q text, like_msg text, what text) returns void language plpgsql as $$ begin
  begin execute q; exception when others then if sqlerrm like like_msg then return; end if; raise exception 'FAILED: % -> %',what,sqlerrm; end; raise exception 'FAILED: % (was allowed)',what; end $$;
grant execute on all functions in schema t to authenticated, anon, service_role;
insert into auth.users(id,email) values('00000000-0000-4000-8000-00000000000a','a'),('00000000-0000-4000-8000-00000000000b','b'),('00000000-0000-4000-8000-0000000000c1','p'),('00000000-0000-4000-8000-0000000000d1','q'),('00000000-0000-4000-8000-0000000000ee','stranger');
insert into private.invites(code,max_uses) values('FAMILYCODE',3);
set role service_role;
select t.ok(public.account_free('a','NOPE')='invite','bad invite refused');
select t.ok(public.account_create('00000000-0000-4000-8000-00000000000a','小星','小星','student','FAMILYCODE','h1','{}')='ok','create a');
select t.ok(public.account_create('00000000-0000-4000-8000-00000000000b','遠航','小星','student','FAMILYCODE','h2','{}')='name','same name');
select t.ok(public.account_create('00000000-0000-4000-8000-00000000000b','遠航','遠航','student','FAMILYCODE','h2','{}')='ok','create b');
select t.ok(public.account_create('00000000-0000-4000-8000-0000000000c1','媽媽','媽媽','parent','FAMILYCODE','h3','{}')='ok','create p');
select t.ok(public.account_create('00000000-0000-4000-8000-0000000000d1','別人','別人','parent','FAMILYCODE','h4','{}')='invite','invite used up');
select t.ok(public.account_recover('小星','wrong','x') is null,'wrong recovery');
select t.ok(public.account_recover('小星','h1','h9')='00000000-0000-4000-8000-00000000000a','right recovery');
select t.ok(public.account_recover('小星','h1','h9') is null,'recovery is single use');
reset role; update private.invites set max_uses=9;
set role service_role; select t.ok(public.account_create('00000000-0000-4000-8000-0000000000d1','別人','別人','parent','FAMILYCODE','h4','{}')='ok','create q'); reset role;
-- nobody signed in
set role anon;
select t.fails($$select * from public.members$$,'permission denied%','anon reads members');
select t.fails($$select public.me()$$,'permission denied%','anon calls me');
select t.fails($$select public.account_free('a','b')$$,'permission denied%','anon calls account_free');
reset role;
-- signed in, but without an invitation
set role authenticated; select t.as_user('00000000-0000-4000-8000-0000000000ee');
select t.fails($$select public.me()$$,'signed_out%','no membership');
select t.fails($$select public.pull(0)$$,'signed_out%','no membership pull');
select t.fails($$select public.ai_begin('x')$$,'permission denied%','no membership ai');
select t.fails($$select * from public.items$$,'permission denied%','table closed');
select t.fails($$select * from public.books$$,'permission denied%','table closed');
select t.fails($$select * from private.links$$,'permission denied%','private closed');
select t.fails($$select private.me()$$,'permission denied%','private fn closed');
select t.fails($$select public.ai_end(gen_random_uuid(),0)$$,'permission denied%','ai_end closed');
select t.fails($$select public.account_photos('00000000-0000-4000-8000-00000000000a')$$,'permission denied%','account_photos closed');
-- student a saves
select t.as_user('00000000-0000-4000-8000-00000000000a');
select t.ok((public.pull(0)->>'rev')='0','empty notebook');
select t.ok(public.push(0,repeat('1',32),'{"settings":{"mins":5},"world":{"mat":2,"own":{"garage":"2026-12-24"}},"history":[{"day":"2026-12-24","id":1,"sub":"數學","rate":"自己會","stage":0,"fresh":false,"secret":"x"}]}',
 '[{"id":1,"data":{"id":1,"sub":"數學","why":"不會","created":"2026-12-24","lit":"","track":"live","step":1,"imgs":["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],"answers":["bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],"text":"答案：B","doc":{"stem":"題幹","page":"cccccccccccccccccccccccccccccccc"}}},{"id":2,"data":{"id":2,"sub":"英文","imgs":[],"answers":[],"text":"y","doc":null}}]',3)->>'rev'='1','first push');
select t.ok(public.push(0,repeat('1',32),'{}','[]',3)->>'again'='true','repeat of the same push is harmless');
select t.ok(public.push(0,repeat('2',32),'{}','[]',3)->>'ok'='false','second device must pull first');
select t.ok(public.push(1,repeat('3',32),'{"settings":{"mins":7}}'::jsonb||(public.pull(0)->'head'),'[{"id":2,"data":null}]',3)->>'rev'='2','delete');
select t.ok(jsonb_array_length(public.pull(1)->'items')=1 and public.pull(1)->'items'->0->'data'='null','deletion travels');
select t.fails($$select public.push(2,repeat('4',32),'{}','[{"id":5,"data":{"id":6}}]',3)$$,'bad_data%','id mismatch');
select t.fails($$select public.push(2,'zz','{}','[]',3)$$,'bad_data%','bad push id');
select t.fails($$select public.admin_view()$$,'denied%','not admin');
-- pages from before 4.13.5.22 only read
select t.fails($$select public.push(2,repeat('5',32),'{}','[]')$$,'denied%','an old page cannot write');
select t.fails($$select public.push(2,repeat('5',32),'{}','[{"id":1,"data":null}]')$$,'denied%','an old page cannot delete');
select t.fails($$select public.push(2,repeat('5',32),'{}','[]',2)$$,'old_page%','nor by naming an old edition');
select t.fails($$select * from private.daily$$,'permission denied%','the daily copies are closed');
select t.fails($$select private.rewind('00000000-0000-4000-8000-00000000000a',current_date,true)$$,'permission denied%','only the owner goes back in time');
select t.fails($$select * from private.removed$$,'permission denied%','kept questions are closed');
select t.fails($$select public.family_visit(gen_random_uuid())$$,'denied%','student cannot visit');
insert into storage.objects(bucket_id,name) select 'photos','00000000-0000-4000-8000-00000000000a/'||repeat(c,32)||'.jpg' from unnest(array['a','b','c','d']) c;
select t.ok((select count(*) from storage.objects)=4,'own photos');
-- a photo in use stays, whoever asks; one that nothing uses can go
delete from storage.objects where bucket_id='photos';
select t.ok((select count(*) from storage.objects)=3 and not exists(select 1 from storage.objects where name like '%/dddd%'),'only the unused photo can be removed');
select t.ok(public.push(2,repeat('6',32),public.pull(0)->'head','[{"id":1,"data":null}]',3)->>'rev'='3','delete a question with photos');
delete from storage.objects where bucket_id='photos';
select t.ok((select count(*) from storage.objects)=3,'its photos are kept with it');
select t.ok(public.spare_photos()='[]','nothing to clear yet');
reset role;
select t.ok((select count(*) from private.removed where student='00000000-0000-4000-8000-00000000000a')=2,'both deleted questions are kept');
update private.removed set at=now()-interval '31 days' where qid=1;
-- the copies of today: the question before its first change, and the empty place where it was added
select t.ok((select jsonb_object_agg(qid,data->'text') from private.daily where student='00000000-0000-4000-8000-00000000000a' and qid>0)='{"1":"答案：B","2":"y"}','the first change of a day keeps what was there');
select t.ok((select data->'settings'->>'mins' from private.daily where student='00000000-0000-4000-8000-00000000000a' and qid=0)='5','and the rest of the book');
update private.daily set day=day-31;
set role authenticated; select t.as_user('00000000-0000-4000-8000-00000000000a');
-- put it back the way it was: everything is still there
select t.ok(public.push(3,repeat('7',32),public.pull(0)->'head',(select jsonb_build_array(jsonb_build_object('id',1,'data',jsonb_build_object('id',1,'sub','數學','why','不會','created','2026-12-24','lit','','track','live','step',1,'imgs',jsonb_build_array(repeat('a',32)),'answers',jsonb_build_array(repeat('b',32)),'text','答案：B','doc',jsonb_build_object('stem','題幹','page',repeat('c',32)))))),3)->>'rev'='4','put back');
reset role;
select t.ok((select count(*) from private.removed where student='00000000-0000-4000-8000-00000000000a')=1,'after 30 days it is gone');
select t.ok((select count(*) from private.daily where student='00000000-0000-4000-8000-00000000000a' and day<private.today())=0 and
  (select data is null from private.daily where student='00000000-0000-4000-8000-00000000000a' and qid=1),'so are the copies, and a new day starts a new one');
update storage.objects set created_at=now()-interval '2 days';
insert into storage.objects(bucket_id,name,created_at) values('photos','00000000-0000-4000-8000-00000000000a/'||repeat('d',32)||'.jpg',now()-interval '2 days'),('photos','00000000-0000-4000-8000-00000000000a/'||repeat('e',32)||'.jpg',now());
set role authenticated; select t.as_user('00000000-0000-4000-8000-00000000000a');
select t.ok(public.spare_photos()=jsonb_build_array(repeat('d',32)),'a leftover photo can be cleared, a new one not yet');
delete from storage.objects where name like '%/eeee%';
select t.fails($$insert into storage.objects(bucket_id,name) values('photos','00000000-0000-4000-8000-00000000000b/'||repeat('a',32)||'.jpg')$$,'%row-level security%','write into another folder');
select t.fails($$insert into storage.objects(bucket_id,name) values('photos','00000000-0000-4000-8000-00000000000a/../x.jpg')$$,'%row-level security%','odd path');
-- student b sees nothing of a
select t.as_user('00000000-0000-4000-8000-00000000000b');
select t.ok(public.pull(0)->>'rev'='0' and (select count(*) from storage.objects)=0,'b sees nothing');
delete from storage.objects; 
-- pairing
select t.as_user('00000000-0000-4000-8000-00000000000a');
select t.fails($$select public.family_invite('2020-01')$$,'bad_month%','past month');
select public.family_invite('2032-05'); select public.family_state()->'code'->>'number' as code \gset
select t.ok(length(:'code')=8,'pair code');
select t.as_user('00000000-0000-4000-8000-0000000000c1');
select t.ok((select count(*) from storage.objects)=0,'parent sees no photo before link');
select t.ok(public.family_request('12')->>'error'='code','wrong code');
select t.ok(public.family_request(:'code')->>'ok'='true','request');
select t.as_user('00000000-0000-4000-8000-0000000000d1');
select t.ok(public.family_request(:'code')->>'error'='code','code is single use');
select t.as_user('00000000-0000-4000-8000-0000000000c1');
select public.family_state()->'links'->0->>'id' as link \gset
select t.ok(public.family_state()->'links'->0->>'name'='等待授權','name hidden until accepted');
select t.fails(format('select public.family_visit(%L)',:'link'),'denied%','no view before accept');
select t.as_user('00000000-0000-4000-8000-00000000000a');
select public.family_allow(:'link','watch','{}');
select t.as_user('00000000-0000-4000-8000-0000000000c1');
select t.ok(public.family_visit(:'link')->>'name'='小星' and not (public.family_visit(:'link')->'qs'->0 ? 'stem') and public.family_visit(:'link')::text not like '%答案%' and public.family_visit(:'link')::text not like '%secret%' and public.family_visit(:'link')::text not like '%題幹%','summary only');
select t.ok((select count(*) from storage.objects)=0,'watching shows no photos');
select t.fails(format('select public.family_book(%L)',:'link'),'denied%','no export');
select t.fails(format('select public.family_send(%L,''plan'',''{}'')',:'link'),'denied%','no plan');
select t.as_user('00000000-0000-4000-8000-0000000000d1');
select t.fails(format('select public.family_visit(%L)',:'link'),'denied%','another parent');
select t.fails(format('select public.family_unlink(%L)',:'link'),'denied%','another parent unlink');
select t.as_user('00000000-0000-4000-8000-00000000000b');
select t.fails(format('select public.family_allow(%L,''joint'',''{"view":true}'')',:'link'),'denied%','another student');
select t.as_user('00000000-0000-4000-8000-00000000000a');
select public.family_allow(:'link','joint','{"view":true,"edit":true}');
select t.as_user('00000000-0000-4000-8000-0000000000c1');
select t.ok((select string_agg(substr(name,38,1),'' order by name) from storage.objects)='ac','shared: question and page photo, never the answer photo or an unlisted one');
select t.ok(public.family_visit(:'link')->'qs'->0->>'stem'='題幹' and public.family_visit(:'link')::text not like '%bbbbbbbb%','question text, no answers');
delete from storage.objects; select t.ok((select count(*) from storage.objects)=2,'parent cannot delete photos');
select public.family_send(:'link','plan','{"mins":10}'); select public.family_send(:'link','photo','{"jpeg":"x"}');
select t.as_user('00000000-0000-4000-8000-00000000000a');
select t.ok(jsonb_array_length(public.family_inbox())=2,'two suggestions');
select public.family_allow(:'link','watch','{"send":true}');
select t.ok(jsonb_array_length(public.family_inbox())=1 and public.family_inbox()->0->>'kind'='photo','withdrawn right drops its suggestions');
select t.ok(jsonb_array_length(public.family_inbox((public.family_inbox()->0->>'nonce')::uuid))=0,'handled');
reset role; update private.links set review='2020-01'; set role authenticated;
select t.as_user('00000000-0000-4000-8000-0000000000c1'); select t.fails(format('select public.family_visit(%L)',:'link'),'denied%','18: must agree again');
select t.ok((select count(*) from storage.objects)=0,'18: photos closed');
-- ai allowance
select t.as_user('00000000-0000-4000-8000-00000000000a');
select t.fails($$select public.ai_begin('read')$$,'permission denied%','old browser holds disabled');
select t.fails($$select public.admin_ai_member('00000000-0000-4000-8000-00000000000a')$$,'denied%','cannot view admin ledger');
select t.fails($$select public.ai_plan('00000000-0000-4000-8000-00000000000a','answer',false,false)$$,'permission denied%','cannot book own hold');
reset role; set role service_role;
-- Saving several questions at once must fit a US$3 allowance, and an answer that never arrives costs little.
select t.ok((select count(*) filter(where p ? 'ticket')=12 from (select public.ai_plan('00000000-0000-4000-8000-00000000000a','answer',false,false,900) p from generate_series(1,12)) x),'twelve questions at once');
select t.ok(public.ai_plan('00000000-0000-4000-8000-00000000000a','answer',false,false,900)->>'error'='busy','thirteenth waits');
reset role; select public.ai_finish(ticket,'interrupted',null,null,null,null) from private.ai_use where member='00000000-0000-4000-8000-00000000000a' and state='pending';
select t.ok((select max(usd)<0.2 and min(usd)>0 and bool_and(state='unknown') from private.ai_use where member='00000000-0000-4000-8000-00000000000a' and state<>'legacy'),'a lost answer counts a little');
delete from private.ai_use where member='00000000-0000-4000-8000-00000000000a' and state<>'legacy';
-- The last of the allowance: one request at a time, then it is used up.
insert into private.ai_use(member,month,kind,usd,state,done) select '00000000-0000-4000-8000-00000000000a',private.month(),'answer',2.9-coalesce(sum(usd),0),'measured',true from private.ai_use where member='00000000-0000-4000-8000-00000000000a' and month=private.month();
set role service_role;
select public.ai_plan('00000000-0000-4000-8000-00000000000a','answer',false,false,900) as last \gset
select t.ok(:'last'::jsonb ? 'ticket' and :'last'::jsonb->>'model'='gpt-6.3-astra','last one runs');
select t.ok(public.ai_plan('00000000-0000-4000-8000-00000000000a','answer',false,false,900)->>'error'='busy','next one waits');
select public.ai_finish((:'last'::jsonb->>'ticket')::uuid,'completed','{"input":900,"output":2000,"cached":0,"write30":0,"write12":0,"reasoning":1000,"counted":900}',null,null,null);
select t.ok(public.ai_plan('00000000-0000-4000-8000-00000000000a','answer',false,false,900)->>'error'='mine','too little left');
reset role; delete from private.ai_use where member='00000000-0000-4000-8000-00000000000a' and state<>'legacy'; set role service_role;
select public.ai_plan('00000000-0000-4000-8000-00000000000a','answer',false,false,108000,'gpt-6.3-astra','medium')->>'ticket' as tick \gset
reset role; set role authenticated;
select t.fails(format('select public.ai_finish(%L,''rejected'',null,null,null,null)',:'tick'),'permission denied%','cannot settle own bill');
reset role; set role service_role;
select public.ai_finish(:'tick','completed','{"input":108000,"output":48000,"cached":0,"write30":108000,"write12":0,"reasoning":1000,"counted":108000}',null,null,null);
select t.ok(public.ai_plan('00000000-0000-4000-8000-00000000000a','answer',false,false)->>'error'='mine','own limit reached');
reset role; set role authenticated;
select t.ok((public.me()->'ai'->>'used')::numeric=3,'usage shown');
select t.as_user('00000000-0000-4000-8000-0000000000c1');
select t.fails($$select public.admin_ai_member('00000000-0000-4000-8000-00000000000a')$$,'denied%','parent cannot view admin ledger');
reset role; update private.settings set ai_month_usd=1; set role service_role;
select t.ok(public.ai_plan('00000000-0000-4000-8000-00000000000b','answer',false,false)->>'error'='all','site limit reached');
-- owner
reset role; update public.members set admin=true where name='媽媽'; set role authenticated; select t.as_user('00000000-0000-4000-8000-0000000000c1');
select t.ok(length(public.admin_invite('表姊家',4,3))=10,'new invite');
select t.ok(jsonb_array_length(public.admin_view()->'people')=4 and public.admin_view()::text not like '%題幹%','owner sees usage, not questions');
-- A member override is not a site default. Never let stale edits overwrite it.
select t.ok(public.admin_ai_member('00000000-0000-4000-8000-00000000000a')#>>'{summary,total,measured}'='1','usage accounted once');
select public.admin_set('month','',30);
select t.ok(public.admin_ai_save('00000000-0000-4000-8000-00000000000b',0,3,4.50,
  '{"circled_questions":{"model":"gpt-6.1-terra","effort":"high","cap":0.02},
    "answer":{"model":null,"effort":null,"cap":null},"check":{"model":null,"effort":null,"cap":null},
    "same":{"model":null,"effort":null,"cap":null},"lesson":{"model":null,"effort":null,"cap":0},
    "review":{"model":null,"effort":null,"cap":null}}')->>'revision'='1','owner sets per-job controls');
select t.ok(public.admin_ai_save('00000000-0000-4000-8000-00000000000b',0,3,5,'{}')->>'error'='changed','stale write blocked');
select t.ok(public.admin_ai_member('00000000-0000-4000-8000-00000000000a')->'rules'='{}','other student unchanged');
reset role; set role service_role;
select t.ok(public.ai_plan('00000000-0000-4000-8000-00000000000b','lesson',false,false)->>'error'='feature','one feature off');
select t.ok(public.ai_plan('00000000-0000-4000-8000-00000000000b','circled_questions',false,false)
  @> '{"model":"gpt-6.1-terra","effort":"high","fallback":false}','pinned route');
select t.ok(public.ai_plan('00000000-0000-4000-8000-00000000000b','circled_questions',false,false,4000) @> '{"model":"gpt-6.1-terra","effort":"high"}','small feature limit still works');
reset role; set role authenticated;
select public.admin_set('member','00000000-0000-4000-8000-00000000000b',0);
select t.as_user('00000000-0000-4000-8000-00000000000b'); select t.fails($$select public.pull(0)$$,'signed_out%','stopped member');
-- problem reports
select t.as_user('00000000-0000-4000-8000-00000000000a');
select t.ok(public.report_send('{"kind":"report","what":"按了沒反應","note":"存題那頁","place":"存題","device":"iPhone","version":"4.1.0","shot":"/9j/abc","question":{"stem":"祕密題幹"}}'),'send a report');
select t.ok(public.report_send('{"kind":"error","what":"讀題：沒找到紅圈","version":"4.1.0","shot":"/9j/abc","question":{"stem":"不該留下"}}') and public.report_send('{"kind":"error","what":"讀題：沒找到紅圈","version":"4.1.0"}'),'the same error twice');
select t.fails($$select public.report_send('{"kind":"other","what":"x"}')$$,'bad_data%','unknown kind');
select t.fails($$select public.admin_reports()$$,'denied%','learner cannot list reports');
select t.fails($$select public.report_guest('{"kind":"report","what":"x"}')$$,'permission%','guest door is for the server only');
select t.ok(jsonb_array_length(public.report_mine())=1,'only own reports, not errors');
reset role; select t.ok((select times=2 and shot is null and question is null from private.reports where kind='error'),'errors are counted, never with content');
set role service_role; select t.ok(public.report_guest('{"kind":"report","what":"不能登入","shot":"/9j/abc","question":{"a":1}}'),'guest report');
reset role; select t.ok((select shot is null and question is null from private.reports where member is null),'guest cannot attach'); set role authenticated;
select t.as_user('00000000-0000-4000-8000-0000000000c1');
select t.ok(jsonb_array_length(public.admin_reports())=3 and (public.me()->>'reports')::int=3,'owner sees all three');
select t.ok(public.admin_shot((select (x->>'id')::uuid from jsonb_array_elements(public.admin_reports()) x where (x->>'shot')::boolean))='/9j/abc','owner opens the screenshot');
select public.admin_answer((select (x->>'id')::uuid from jsonb_array_elements(public.admin_reports()) x where (x->>'shot')::boolean),'修好了',true);
select t.as_user('00000000-0000-4000-8000-00000000000a');
select t.ok((public.me()->>'replies')::int=1 and public.me()->>'reports'='0','learner is told about the reply');
select t.ok(public.report_mine()->0->>'reply'='修好了','reply arrives'); select t.ok((public.me()->>'replies')::int=0,'reply read once');
do $$ declare n int:=0; begin for i in 1..30 loop if public.report_send('{"kind":"report","what":"x"}') then n:=n+1; end if; end loop; perform t.ok(n=19,'daily limit '||n); end $$;
select t.as_user('00000000-0000-4000-8000-0000000000ee'); select t.fails($$select public.report_send('{"kind":"report","what":"x"}')$$,'signed_out%','strangers cannot report as members');
reset role;
-- the shared bank
set role authenticated; select t.as_user('00000000-0000-4000-8000-00000000000a');
select t.ok(public.me()->'share'='null','nobody has shared before being asked');
select t.fails($$select * from private.bank_questions$$,'permission denied%','bank closed'); select t.fails($$select * from private.bank_cards$$,'permission denied%','cards closed');
select t.fails($$select public.bank_add(gen_random_uuid(),'{}')$$,'permission denied%','adding is for the server'); select t.fails($$select public.bank_next(1,true)$$,'permission denied%','stock is for the server');
select t.fails($$select public.bank_plan('bank_write',100)$$,'permission denied%','paying is for the server'); select t.fails($$select public.bank_store(1,'[]')$$,'permission denied%','storing is for the server');
select t.fails($$select public.bank_review(1,'[]','[]')$$,'permission denied%','approving is for the server');
select t.fails($$select public.bank_view()$$,'denied%','learner cannot open the bank'); select t.fails($$select public.bank_judge(1,true)$$,'denied%','learner cannot judge'); select t.fails($$select public.bank_cap(9)$$,'denied%','learner cannot pay more');
select t.fails($$select private.bank_place('數學','畢氏定理','x')$$,'permission denied%','matching closed');
reset role; create function t.card(u text,c text) returns jsonb language sql as $$ select jsonb_build_object('sub','數學','unit',u,'concept',c,'skill','找出斜邊','trap','把斜邊當成股','kind','choice','level',2) $$;
create function t.qs(p text,n int) returns jsonb language sql as $$ select jsonb_agg(jsonb_build_object('passage','','stem',p||i,'options','[{"key":"A","text":"1"},{"key":"B","text":"2"},{"key":"C","text":"3"},{"key":"D","text":"4"}]'::jsonb,'answer','B','explanation','因為','level',1,'print',p||i)) from generate_series(1,n) i $$;
grant execute on all functions in schema t to service_role, authenticated;
set role service_role;
select t.ok(public.bank_add('00000000-0000-4000-8000-00000000000a',t.card('畢氏定理','求斜邊的長'))->>'error'='denied','no consent, no card');
reset role; set role authenticated; select t.as_user('00000000-0000-4000-8000-00000000000a'); select public.share_set(true); select t.ok((public.me()->>'share')::boolean,'consent is kept');
select t.as_user('00000000-0000-4000-8000-0000000000c1'); select t.fails($$select public.share_set(true)$$,'denied%','a parent does not share for the child');
reset role; set role service_role;
select t.ok(public.bank_add('00000000-0000-4000-8000-00000000000a',t.card('畢氏定理','求斜邊的長'))->>'card'='1','first card');
select t.ok(public.bank_add('00000000-0000-4000-8000-00000000000a',t.card('畢氏定理','求斜邊長'))->>'card'='1','same concept in other words is one card');
select t.ok(public.bank_add('00000000-0000-4000-8000-00000000000a',t.card('畢氏定理','判斷直角三角形'))->>'card'='2','another concept');
select t.ok(public.bank_add('00000000-0000-4000-8000-00000000000a',t.card('沒有的單元','x觀念'))->>'error'='bad','unknown unit');
select t.ok(public.bank_add('00000000-0000-4000-8000-00000000000a',t.card('畢氏定理',repeat('長',25)))->>'error'='bad','long text is not a concept');
select t.ok(public.bank_add('00000000-0000-4000-8000-00000000000a',t.card('畢氏定理','x')||'{"level":9}')->>'error'='bad','odd level');
select t.ok(public.bank_next(1,true) @> '{"do":"write","card":{"id":1,"grade":"八上"},"have":[]}','first write');
select t.ok(public.bank_next(1,true)->>'do'='none','two requests do not write the same card');
select t.ok(public.bank_store(1,t.qs('甲',4))=4 and public.bank_store(1,t.qs('甲',4))=0,'the same question is stored once');
reset role; set role authenticated; select t.as_user('00000000-0000-4000-8000-00000000000a');
select t.ok(public.bank_take('數學','畢氏定理','求斜邊的長','[]')='[]','unchecked questions are never given out');
reset role; set role service_role;
do $$ declare n jsonb:=public.bank_next(2,true); begin perform t.ok(n->>'do'='review' and n#>>'{card,id}'='1' and jsonb_array_length(n->'drafts')=4 or n->>'do'='write','work left behind is found'); end $$;
select public.bank_review(1,'[1,2,3]','[4]');
reset role; select t.ok((select string_agg(state,',' order by id) from private.bank_questions)='ok,ok,ok','a rejected question is gone');
set role authenticated; select t.as_user('00000000-0000-4000-8000-00000000000a');
select t.ok(jsonb_array_length(public.bank_take('數學','畢氏定理','求斜邊長','[1]'))=2,'given out, without the ones already used');
select t.ok(public.bank_take('數學','畢氏定理','完全不同','[]')='[]' and public.bank_take('數學','平方根','求斜邊長','[]')='[]','only for the same concept');
select t.ok(public.bank_flag(2,'答案不對'),'flag'); select t.ok(jsonb_array_length(public.bank_take('數學','畢氏定理','求斜邊長','[]'))=2,'a reported question stops at once');
select t.ok((public.me()->>'look')::int=0,'learners are not asked to look');
select t.as_user('00000000-0000-4000-8000-0000000000c1');
select t.ok((public.me()->>'look')::int=3 and jsonb_array_length(public.bank_view()->'look')=3 and public.bank_view()#>>'{look,0,state}'='hold','the owner sees the report first');
select t.ok(public.bank_view()::text not like '%0000-4000-8000%' and public.bank_view()::text not like '%小星%','the owner cannot see who shared');
select public.bank_judge(2,false); select public.bank_judge(1,true); select t.ok((public.me()->>'look')::int=1,'looked at once');
select public.bank_cap(0.01); reset role; set role service_role; select t.ok(public.bank_plan('bank_write',1000)->>'error'='budget','bank budget');
reset role; set role authenticated; select public.bank_cap(3); reset role; set role service_role;
select t.ok(public.bank_plan('bank_write',1000) @> '{"model":"gpt-6.2-sol"}' and public.bank_plan('bank_review',1000) @> '{"model":"gpt-6.3-astra"}','writer and judge differ');
reset role; select t.ok((select count(*)=2 and bool_and(member is null) from private.ai_use where kind like 'bank%'),'paid by the site, not by the learner');
select t.ok((public.bank_add('00000000-0000-4000-8000-00000000000b',t.card('畢氏定理','求斜邊的長'))->>'error')='denied','consent is personal');
select t.ok((select count(*)=0 from information_schema.columns where table_schema='private' and table_name in('bank_cards','bank_questions') and (column_name ~ 'member|student|owner|user' or data_type='uuid')),'the bank has no place for a person');
set role authenticated; select t.as_user('00000000-0000-4000-8000-00000000000a'); select public.share_set(false); reset role; set role service_role;
select t.ok(public.bank_add('00000000-0000-4000-8000-00000000000a',t.card('畢氏定理','求斜邊的長'))->>'error'='denied','stopped sharing'); reset role;
-- Supabase refuses an UPDATE or DELETE without a WHERE, also inside a function. This database does not, so look for them.
select t.ok(not exists(select from pg_proc p, regexp_split_to_table(p.prosrc,';') st where p.pronamespace in('public'::regnamespace,'private'::regnamespace)
  and st ~* '(^|\s)(update|delete\s+from)\s+(public|private)\.' and st !~* '\swhere\s'),'every change says which rows');
-- leaving takes everything along
delete from auth.users where id='00000000-0000-4000-8000-00000000000a';
select t.ok((select count(*) from private.bank_cards)=2,'cards stay when a learner leaves');
select t.ok(not exists(select 1 from public.items where student='00000000-0000-4000-8000-00000000000a') and not exists(select 1 from public.books where student='00000000-0000-4000-8000-00000000000a') and not exists(select 1 from private.links) and not exists(select 1 from private.reports where member='00000000-0000-4000-8000-00000000000a'),'account removal removes all');
\echo ALL RULES PASS
