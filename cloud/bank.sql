-- 4.8.1. Apply ONCE, after rules.sql and ai-management.sql. Only adds things, so the
-- older site and functions keep working while this is applied.
-- The shared bank holds concept cards and questions written by the AI from those cards.
-- It never holds an original question, a photo, an answer sheet, or who shared a card.
begin;
alter table public.members add column share boolean, add column share_at timestamptz;
alter table private.settings add column bank_month_usd numeric(8,2) not null default 3 check(bank_month_usd between 0 and 50);
-- Questions for the shared bank are paid by the site, not by a member.
alter table private.ai_use alter column member drop not null;

create table private.bank_units(
  n int generated always as identity, sub text not null, unit text not null, grade text not null default '',
  primary key(sub,unit)
);
create table private.bank_cards(
  id bigint generated always as identity primary key,
  sub text not null, unit text not null, concept text not null, core text not null,
  skill text not null default '', trap text not null default '',
  kind text not null check(kind in('choice','multi','blank','work')),
  level smallint not null check(level between 1 and 3),
  times int not null default 1, tries int not null default 0,
  -- The month is enough for looking after the bank. An exact time could be matched with a member.
  month text not null, busy timestamptz,
  foreign key(sub,unit) references private.bank_units(sub,unit)
);
create index on private.bank_cards(sub,unit);
create table private.bank_questions(
  id bigint generated always as identity primary key,
  card bigint not null references private.bank_cards(id) on delete cascade,
  state text not null default 'draft' check(state in('draft','ok','hold','off')),
  passage text not null default '', stem text not null, options jsonb not null,
  answer text not null, explanation text not null, level smallint not null check(level between 1 and 3),
  print text not null unique, month text not null,
  taken int not null default 0, flags int not null default 0, why text not null default '', looked text
);
create index on private.bank_questions(card,state);
alter table private.bank_units enable row level security;
alter table private.bank_cards enable row level security;
alter table private.bank_questions enable row level security;
revoke all on private.bank_units, private.bank_cards, private.bank_questions from public, anon, authenticated;
-- units
insert into private.bank_units(sub,unit,grade) values
  ('國文','字音字形',''),('國文','詞語和成語',''),('國文','詞性和句型',''),('國文','修辭',''),('國文','標點符號',''),('國文','文言文字詞',''),('國文','文言文句意',''),('國文','古典詩詞',''),('國文','現代詩',''),('國文','記敘抒情文閱讀',''),('國文','說明議論文閱讀',''),('國文','段落主旨和寫法',''),('國文','國學常識',''),('國文','應用文',''),('國文','語文表達',''),('國文','其他',''),
  ('英文','be動詞和代名詞','七上'),('英文','現在簡單式','七上'),('英文','現在進行式','七上'),('英文','名詞和數量','七上'),('英文','疑問詞問句','七上'),('英文','助動詞','七上'),('英文','時間和地點介系詞','七上'),('英文','頻率副詞','七下'),('英文','過去簡單式','七下'),('英文','過去進行式','八上'),('英文','未來式','八上'),('英文','不定詞和動名詞','八上'),('英文','連接詞','八上'),('英文','比較級和最高級','八下'),('英文','連綴動詞和使役動詞','八下'),('英文','現在完成式','九上'),('英文','被動語態','九上'),('英文','關係子句','九上'),('英文','分詞','九上'),('英文','附加問句和間接問句','九下'),('英文','單字和片語',''),('英文','對話和情境',''),('英文','短文閱讀',''),('英文','其他',''),
  ('數學','正負數的運算','七上'),('數學','指數和科學記號','七上'),('數學','因數和倍數','七上'),('數學','分數的運算','七上'),('數學','一元一次方程式','七上'),('數學','線對稱和三視圖','七下'),('數學','二元一次聯立方程式','七下'),('數學','直角坐標和直線圖形','七下'),('數學','比和比例式','七下'),('數學','一元一次不等式','七下'),('數學','統計圖表和平均數','七下'),('數學','乘法公式和多項式','八上'),('數學','平方根','八上'),('數學','畢氏定理','八上'),('數學','因式分解','八上'),('數學','一元二次方程式','八上'),('數學','累積次數和圖表','八上'),('數學','數列和級數','八下'),('數學','線型函數','八下'),('數學','三角形的性質','八下'),('數學','平行和四邊形','八下'),('數學','相似形','九上'),('數學','圓','九上'),('數學','幾何證明和三心','九上'),('數學','二次函數','九下'),('數學','四分位數和機率','九下'),('數學','立體圖形','九下'),('數學','其他',''),
  ('生物','科學方法','七上'),('生物','細胞和顯微鏡','七上'),('生物','養分和酵素','七上'),('生物','光合作用','七上'),('生物','消化作用','七上'),('生物','植物的運輸','七上'),('生物','血液循環和免疫','七上'),('生物','神經和感覺','七上'),('生物','內分泌','七上'),('生物','動物行為和植物感應','七上'),('生物','呼吸作用','七上'),('生物','體內的恆定','七上'),('生物','生殖','七下'),('生物','遺傳','七下'),('生物','演化','七下'),('生物','生物分類','七下'),('生物','生態系','七下'),('生物','保育和環境','七下'),('生物','其他',''),
  ('理化','測量和密度','八上'),('理化','水溶液和濃度','八上'),('理化','空氣和氣體','八上'),('理化','波和聲音','八上'),('理化','光和透鏡','八上'),('理化','溫度和熱','八上'),('理化','元素和原子','八上'),('理化','化學式和化學計量','八下'),('理化','氧化還原','八下'),('理化','酸鹼鹽','八下'),('理化','反應速率和平衡','八下'),('理化','有機化合物','八下'),('理化','力和摩擦力','八下'),('理化','壓力和浮力','八下'),('理化','直線運動','九上'),('理化','力和運動','九上'),('理化','功和能','九上'),('理化','力矩和簡單機械','九上'),('理化','電流和電路','九上'),('理化','電的應用','九下'),('理化','電池和電解','九下'),('理化','電和磁','九下'),('理化','其他',''),
  ('地科','水和水資源','九上'),('地科','地質作用','九上'),('地科','岩石和礦物','九上'),('地科','板塊運動和地震','九上'),('地科','地層和化石','九上'),('地科','晝夜和四季','九上'),('地科','月相和日月食','九上'),('地科','潮汐','九上'),('地科','太陽系和宇宙','九上'),('地科','大氣和天氣','九下'),('地科','鋒面和颱風','九下'),('地科','洋流和氣候變遷','九下'),('地科','其他',''),
  ('歷史','史前文化和原住民族','七上'),('歷史','大航海時代的臺灣','七上'),('歷史','清帝國時期的臺灣','七上'),('歷史','日治時期的臺灣','七下'),('歷史','戰後臺灣的政治','七下'),('歷史','戰後臺灣的經濟社會','七下'),('歷史','商周到隋唐','八上'),('歷史','宋元明清的變遷','八上'),('歷史','東亞的交流和貿易','八上'),('歷史','晚清的變局','八上'),('歷史','中華民國的建立和戰爭','八下'),('歷史','中共政權和冷戰東亞','八下'),('歷史','古代西亞埃及','九上'),('歷史','希臘和羅馬','九上'),('歷史','中古歐洲和伊斯蘭','九上'),('歷史','近代歐洲的興起','九上'),('歷史','啟蒙和政治革命','九上'),('歷史','工業革命','九下'),('歷史','民族主義和帝國主義','九下'),('歷史','兩次世界大戰','九下'),('歷史','冷戰和全球化','九下'),('歷史','其他',''),
  ('地理','地圖和經緯度','七上'),('地理','臺灣的地形','七上'),('地理','海岸和島嶼','七上'),('地理','臺灣的天氣和氣候','七上'),('地理','臺灣的水文','七上'),('地理','人口','七下'),('地理','族群和文化','七下'),('地理','農業','七下'),('地理','工業和服務業','七下'),('地理','聚落和交通','七下'),('地理','中國的自然環境','八上'),('地理','中國的人口和產業','八上'),('地理','東北亞','八上'),('地理','東南亞','八下'),('地理','南亞','八下'),('地理','西亞和中亞','八下'),('地理','大洋洲','八下'),('地理','歐洲','九上'),('地理','北美洲','九上'),('地理','中南美洲','九上'),('地理','非洲','九下'),('地理','全球議題','九下'),('地理','其他',''),
  ('公民','公民和公民德性','七上'),('公民','人性尊嚴和人權','七上'),('公民','家庭和性別平等','七上'),('公民','學校和學生權利','七上'),('公民','社區和部落','七下'),('公民','團體和公共參與','七下'),('公民','社會規範和多元文化','七下'),('公民','社會安全和公平','七下'),('公民','國家和政府','八上'),('公民','中央和地方政府','八上'),('公民','政黨和選舉','八上'),('公民','民主和公共意見','八上'),('公民','憲法和法律位階','八下'),('公民','民法','八下'),('公民','刑法和行政法','八下'),('公民','權利救濟','八下'),('公民','少年和法律','八下'),('公民','選擇和機會成本','九上'),('公民','需求和供給','九上'),('公民','貨幣和消費','九上'),('公民','政府和經濟','九上'),('公民','國際貿易','九上'),('公民','科技和生活','九下'),('公民','國際社會','九下'),('公民','其他','');
-- /units

-- ---- Sharing is off until the learner says yes ----
create function public.share_set(yes boolean) returns void language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student');
begin
  if yes is null then raise exception 'bad_data' using errcode='P0001'; end if;
  update public.members set share=yes, share_at=now() where id=m.id;
end $$;

-- ---- Which concepts are the same ----
create function private.bank_core(t text,u text) returns text language sql immutable set search_path='' as $$
  select replace(n,regexp_replace(lower(u),'[[:space:]的與和及]','','g'),'') from
    (select regexp_replace(lower(normalize(t,NFKC)),'[[:space:][:punct:]，。、；：？！「」『』（）《》〈〉—…～・的與和及]','','g') n) x
$$;
create function private.bank_near(a text,b text) returns numeric language sql immutable set search_path='' as $$
  with x as (select distinct substr(a,i,2) g from generate_series(1,greatest(length(a)-1,1)) i),
       y as (select distinct substr(b,i,2) g from generate_series(1,greatest(length(b)-1,1)) i)
  select case when a=b then 1 when a='' or b='' then 0
    else 2.0*(select count(*) from x join y using(g))/((select count(*) from x)+(select count(*) from y)) end
$$;
create function private.bank_place(p_sub text,p_unit text,p_concept text) returns bigint language sql stable set search_path='' as $$
  select id from (select id, times, private.bank_near(core,private.bank_core(p_concept,p_unit)) near
    from private.bank_cards where sub=p_sub and unit=p_unit) c
  where near>=0.6 order by near desc, times desc, id limit 1
$$;
create function private.bank_target(times int) returns int language sql immutable set search_path='' as
$$ select case when times>=5 then 12 when times>=2 then 8 else 4 end $$;
create function private.bank_week() returns text language sql stable set search_path='' as
$$ select to_char(now() at time zone 'Asia/Taipei','IYYY-IW') $$;

-- ---- For the server function only ----
create function public.bank_add(p_member uuid,p_card jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c record; found_id bigint;
begin
  if not exists(select from public.members where id=p_member and role='student' and active and share) then return '{"error":"denied"}'; end if;
  select p_card->>'sub' sub, p_card->>'unit' unit, btrim(p_card->>'concept') concept, btrim(coalesce(p_card->>'skill','')) skill,
    btrim(coalesce(p_card->>'trap','')) trap, p_card->>'kind' kind, case when p_card->>'level' in('1','2','3') then (p_card->>'level')::int end lv into c;
  if c.concept is null or char_length(c.concept) not between 2 and 24 or char_length(c.skill)>60 or char_length(c.trap)>60 or c.lv is null
    or coalesce(c.kind,'') not in('choice','multi','blank','work') or (c.concept||c.skill||c.trap) ~ '[[:cntrl:]]'
    or not exists(select from private.bank_units u where u.sub=c.sub and u.unit=c.unit) then return '{"error":"bad"}'; end if;
  if not private.throttle('share:'||p_member,60,interval '1 day') then return '{"error":"busy"}'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bank:'||c.sub||c.unit,0));
  found_id:=private.bank_place(c.sub,c.unit,c.concept);
  if found_id is null then
    insert into private.bank_cards(sub,unit,concept,core,skill,trap,kind,level,month)
      values(c.sub,c.unit,c.concept,private.bank_core(c.concept,c.unit),c.skill,c.trap,c.kind,c.lv,private.month()) returning id into found_id;
  else update private.bank_cards set times=times+1 where id=found_id; end if;
  return jsonb_build_object('card',found_id);
end $$;
-- One thing to do. Drafts of any card can be checked. New questions are only written for the given card,
-- because only this request can tell whether they look like its original.
create function public.bank_next(p_card bigint,p_write boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare c private.bank_cards; drafts jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('bank:next',0));
  select k.* into c from private.bank_cards k
    left join lateral (select count(*) filter(where state='draft') drafts, count(*) filter(where state in('draft','ok','hold')) stock
      from private.bank_questions q where q.card=k.id) s on true
    where (k.busy is null or k.busy<now()) and (s.drafts>0 or p_write and k.id=p_card and s.stock<private.bank_target(k.times) and k.tries<2+k.times)
    order by k.id is distinct from p_card, s.drafts=0, s.stock, k.id limit 1 for update of k;
  if not found then return '{"do":"none"}'; end if;
  select jsonb_agg(jsonb_build_object('id',id,'passage',passage,'stem',stem,'options',options,'answer',answer) order by id) into drafts
    from private.bank_questions where card=c.id and state='draft';
  update private.bank_cards set busy=now()+interval '4 minutes', tries=tries+case when drafts is null then 1 else 0 end where id=c.id;
  return jsonb_build_object('do',case when drafts is null then 'write' else 'review' end,
    'card',jsonb_build_object('id',c.id,'sub',c.sub,'unit',c.unit,'concept',c.concept,'skill',c.skill,'trap',c.trap,'level',c.level,
      'grade',(select grade from private.bank_units u where u.sub=c.sub and u.unit=c.unit)),
    'drafts',drafts,
    'have',(select coalesce(jsonb_agg(stem),'[]') from (select stem from private.bank_questions where card=c.id order by id desc limit 12) x));
end $$;
create function public.bank_store(p_card bigint,p_questions jsonb) returns int language plpgsql security definer set search_path='' as $$
declare n int;
begin
  insert into private.bank_questions(card,passage,stem,options,answer,explanation,level,print,month)
    select p_card,left(q->>'passage',3000),left(q->>'stem',1500),q->'options',q->>'answer',left(q->>'explanation',800),(q->>'level')::int,q->>'print',private.month()
    from jsonb_array_elements(p_questions) q on conflict(print) do nothing;
  get diagnostics n=row_count;
  update private.bank_cards set busy=null where id=p_card;
  return n;
end $$;
create function public.bank_review(p_card bigint,p_good jsonb,p_bad jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
  update private.bank_questions set state='ok' where card=p_card and state='draft' and p_good @> to_jsonb(id);
  delete from private.bank_questions where card=p_card and state='draft' and p_bad @> to_jsonb(id);
  update private.bank_cards set busy=null where id=p_card;
end $$;
-- The site's own monthly amount for the bank. It also counts towards the total of the whole site.
create function public.bank_plan(p_kind text,p_input int) returns jsonb language plpgsql security definer set search_path='' as $$
declare mo text:=private.month(); rest numeric; model text; rates numeric[]; hold numeric; t uuid;
begin
  if coalesce(p_kind,'') not in('bank_write','bank_review') or p_input is null or p_input not between 1 and 200000 then raise exception 'denied'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai',0));
  select least(s.bank_month_usd-(select coalesce(sum(usd),0) from private.ai_use where month=mo and member is null),
    s.ai_month_usd-(select coalesce(sum(usd),0) from private.ai_use where month=mo)) into rest from private.settings s;
  -- The writer never checks its own questions.
  model:=case p_kind when 'bank_write' then 'gpt-6.2-sol' else 'gpt-6.3-astra' end;
  rates:=private.ai_rates(model,p_input);
  hold:=(p_input*rates[4]+private.ai_room(p_kind,'medium')*rates[2])/1000000;
  if hold>rest then return '{"error":"budget"}'; end if;
  insert into private.ai_use(member,month,kind,usd,state,model,effort,rates) values(null,mo,p_kind,hold,'pending',model,'medium',rates) returning ticket into t;
  return jsonb_build_object('ticket',t,'model',model,'effort','medium');
end $$;

-- ---- For every member ----
create function public.bank_take(p_sub text,p_unit text,p_concept text,p_have jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student'); c bigint; out jsonb;
begin
  if not private.throttle('take:'||m.id,200,interval '1 day') then return '[]'; end if;
  c:=private.bank_place(p_sub,p_unit,left(p_concept,40));
  if c is null then return '[]'; end if;
  with pick as (select id from private.bank_questions where card=c and state='ok' and not coalesce(p_have,'[]') @> to_jsonb(id) order by taken,id limit 4),
    used as (update private.bank_questions q set taken=taken+1 from pick where q.id=pick.id returning q.*)
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'passage',passage,'stem',stem,'options',options,'answer',answer,'explanation',explanation) order by level,id),'[]') into out from used;
  return out;
end $$;
-- One report is enough to take a question away until the owner has looked at it.
create function public.bank_flag(p_question bigint,p_why text) returns boolean language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student');
begin
  if not private.throttle('flag:'||m.id,20,interval '1 day') then return false; end if;
  update private.bank_questions set flags=flags+1, why=left(coalesce(p_why,''),40), state=case state when 'ok' then 'hold' else state end where id=p_question;
  return true;
end $$;

-- ---- For the owner ----
-- Everything that was reported, and five others each week.
create function private.bank_look() returns setof private.bank_questions language sql stable set search_path='' as $$
  (select * from private.bank_questions where state='hold' order by id limit 30)
  union all
  select * from (select * from private.bank_questions where looked=private.bank_week() or state='ok' and looked is null
    order by md5(id::text||private.bank_week()) limit 5) w where state='ok' and looked is null
$$;
create function public.bank_view() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.boss();
  return jsonb_build_object('cap',(select bank_month_usd from private.settings),
    'used',(select coalesce(sum(usd),0) from private.ai_use where month=private.month() and member is null),
    'sharing',(select count(*) from public.members where share),
    'counts',(select coalesce(jsonb_object_agg(state,n),'{}') from (select state,count(*) n from private.bank_questions group by state) x),
    'cards',(select count(*) from private.bank_cards),
    'units',(select coalesce(jsonb_agg(to_jsonb(x)-'n' order by x.n),'[]') from (
      select u.n,u.sub,u.unit,u.grade,count(distinct c.id) cards,count(q.id) filter(where q.state='ok') ok
      from private.bank_units u join private.bank_cards c using(sub,unit) left join private.bank_questions q on q.card=c.id group by u.n,u.sub,u.unit,u.grade) x),
    'look',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'state',q.state,'why',q.why,'flags',q.flags,'sub',c.sub,'unit',c.unit,'concept',c.concept,
      'passage',q.passage,'stem',q.stem,'options',q.options,'answer',q.answer,'explanation',q.explanation) order by q.state='hold' desc,q.id),'[]')
      from private.bank_look() q join private.bank_cards c on c.id=q.card));
end $$;
create function public.bank_judge(p_question bigint,p_good boolean) returns void language plpgsql security definer set search_path='' as $$
begin
  perform private.boss();
  update private.bank_questions set state=case when p_good then 'ok' else 'off' end, looked=private.bank_week() where id=p_question and state<>'draft';
end $$;
create function public.bank_cap(p_usd numeric) returns void language plpgsql security definer set search_path='' as $$
begin
  perform private.boss();
  update private.settings set bank_month_usd=least(greatest(p_usd,0),50) where id;
end $$;
create or replace function public.me() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.members:=private.me();
begin
  return jsonb_build_object('id',m.id,'name',m.name,'role',m.role,'admin',m.admin,'share',m.share,
    'ai',jsonb_build_object('cap',m.ai_usd,'used',(select coalesce(sum(usd),0) from private.ai_use where member=m.id and month=private.month())),
    'replies',(select count(*) from private.reports r where r.member=m.id and r.kind='report' and not r.seen),
    'reports',case when m.admin then (select count(*) from private.reports r where not r.done) else 0 end,
    'look',case when m.admin then (select count(*) from private.bank_look()) else 0 end);
end $$;

-- ---- Doors ----
revoke execute on function private.bank_core(text,text),private.bank_near(text,text),private.bank_place(text,text,text),private.bank_target(int),
  private.bank_week(),private.bank_look() from public,anon,authenticated,service_role;
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text sig, p.proname n from pg_proc p where p.pronamespace='public'::regnamespace
    and p.proname in('share_set','bank_add','bank_next','bank_store','bank_review','bank_plan','bank_take','bank_flag','bank_view','bank_judge','bank_cap') loop
    execute format('revoke execute on function %s from public,anon,authenticated,service_role',f.sig);
    execute format('grant execute on function %s to %s',f.sig,case when f.n in('bank_add','bank_next','bank_store','bank_review','bank_plan') then 'service_role' else 'authenticated' end);
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
