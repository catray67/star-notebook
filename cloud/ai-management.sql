-- 4.8.0. Apply ONCE to the existing schema, or after rules.sql on a new install.
-- No prompts, photos, answers, API keys or raw API payloads in this ledger.
begin;
create table private.ai_policy(
  member uuid primary key references public.members(id) on delete cascade,
  revision bigint not null default 1,
  rules jsonb not null
);
alter table private.ai_policy enable row level security;
revoke all on private.ai_policy from public,anon,authenticated;
alter table private.ai_use
  alter column usd type numeric(20,10),
  add column state text not null default 'legacy' check(state in ('legacy','pending','measured','unknown','rejected')),
  add column model text, add column served text, add column effort text,
  add column rates numeric[], add column tokens jsonb, add column result text,
  add column request_id text, add column response_id text;
create index ai_ledger on private.ai_use(member,month,at desc,ticket desc);
-- Standard USD per million [input,output,cache read,30m write,12h write].
-- Freeze these rates per ticket. The API uses the long schedule above 272k input.
create function private.ai_rates(m text,n int) returns numeric[]
language sql immutable set search_path='' as $$
  select array[i, o, i*discount, i*1.25, i*2.5] from (
    select price*case when n>272000 then 2 else 1 end as i,
           price*case when n>272000 then 7.5 else 5 end as o, discount
    from (values ('gpt-6-luna',0.10,0.10),('gpt-6.1-terra',1,0.05),
                 ('gpt-6.2-sol',2,0.05),('gpt-6.3-astra',8,0.05)) as prices(model,price,discount)
    where model=m
  ) rates
$$;
create function private.ai_defaults() returns jsonb language sql immutable set search_path='' as $$
  select '{"circled_questions":["gpt-6.2-sol","low"],"answer":["gpt-6.3-astra","medium"],
           "check":["gpt-6.2-sol","medium"],"same":["gpt-6.2-sol","low"],
           "lesson":["gpt-6.2-sol","medium"],"review":["gpt-6.3-astra","medium"]}'::jsonb
$$;
-- Output to set aside while a request runs: about ten times the usual answer, not the largest
-- possible one. An answer is measured afterwards. If it never arrives, only this much is counted.
create function private.ai_room(kind text,effort text) returns int language sql immutable set search_path='' as $$
  select case kind when 'circled_questions' then 6000 when 'lesson' then 6000 when 'same' then 500
    when 'check' then 3000 else 4000 end * case effort when 'high' then 2 when 'xhigh' then 3 else 1 end
$$;
create function public.admin_ai_save(p_member uuid,p_revision bigint,p_previous numeric,p_cap numeric,p_rules jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  m public.members; rev bigint; k text; r jsonb; defaults jsonb:=private.ai_defaults();
  checked_rules jsonb:='{}'; cap numeric;
begin
  perform private.boss();
  perform pg_advisory_xact_lock(hashtextextended('ai',0));
  select * into m from public.members where id=p_member and role='student' for update;
  if not found then raise exception 'denied'; end if;
  select revision into rev from private.ai_policy where member=m.id;
  if coalesce(rev,0) is distinct from p_revision or m.ai_usd is distinct from p_previous then
    return '{"error":"changed"}';
  end if;
  if p_cap is null or p_cap not between 0 and 50 or round(p_cap,2)<>p_cap
    or jsonb_typeof(p_rules) is distinct from 'object' or (p_rules-array(select jsonb_object_keys(defaults)))<>'{}'
    then raise exception 'denied'; end if;
  for k in select jsonb_object_keys(defaults) loop
    r:=p_rules->k;
    if jsonb_typeof(r) is distinct from 'object' or not (r ?& array['model','effort','cap'])
       or (r->>'model' is not null and private.ai_rates(r->>'model',0) is null)
       or (r->>'effort' is not null and r->>'effort' not in ('low','medium','high','xhigh'))
       or jsonb_typeof(r->'cap') not in ('number','null') then raise exception 'denied'; end if;
    cap:=(r->>'cap')::numeric;
    if cap not between 0 and 50 or round(cap,2)<>cap then raise exception 'denied'; end if;
    checked_rules:=checked_rules||jsonb_build_object(k,jsonb_build_object('model',r->>'model','effort',r->>'effort','cap',cap));
  end loop;
  if coalesce(checked_rules#>>'{lesson,model}',defaults#>>'{lesson,0}')=
     coalesce(checked_rules#>>'{review,model}',defaults#>>'{review,0}') then return '{"error":"same_model"}'; end if;
  update public.members set ai_usd=p_cap where id=m.id;
  insert into private.ai_policy as a(member,rules) values(m.id,checked_rules)
    on conflict(member) do update set rules=excluded.rules, revision=a.revision+1 returning revision into rev;
  return jsonb_build_object('revision',rev);
end $$;

-- First look up routing, then recheck it under the same budget lock after counting input.
-- The service obtains p_member from the caller's authenticated me(), never from the body.
create function public.ai_plan(p_member uuid,p_kind text,p_deep boolean,p_fallback boolean,
  p_input int default null,p_model text default null,p_effort text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  m public.members; rules jsonb; r jsonb; d jsonb:=private.ai_defaults(); model text; effort text;
  mo text:=private.month(); mine numeric; total numeric; job numeric; available numeric; waiting int;
  other text; alt text; rates numeric[]; base numeric; hold numeric; site_waiting int; t uuid; cap numeric;
begin
  if not coalesce(d ? p_kind,false) then raise exception 'denied'; end if;
  if p_input is not null then perform pg_advisory_xact_lock(hashtextextended('ai',0)); end if;
  select * into m from public.members where id=p_member and role='student' and active for share;
  if not found then return '{"error":"denied"}'; end if;
  select a.rules into rules from private.ai_policy a where member=m.id;
  r:=rules->p_kind;
  cap:=(r->>'cap')::numeric;
  model:=coalesce(r->>'model',d->p_kind->>0);
  effort:=coalesce(r->>'effort',case when p_deep and p_kind='answer' then 'high' else d->p_kind->>1 end);
  -- Explicit model choices never fall back. Keep author and verifier independent.
  if r->>'model' is null then
    alt:=case when p_kind='lesson' then 'gpt-6-luna' when p_kind='answer' then 'gpt-6.2-sol' else 'gpt-6.1-terra' end;
    other:=case p_kind when 'lesson' then 'review' when 'review' then 'lesson' end;
    if other is not null and alt=coalesce(rules->other->>'model',d->other->>0) then alt:=null; end if;
  end if;
  if p_fallback then
    if alt is null then return '{"error":"changed"}'; end if;
    model:=alt; alt:=null;
  end if;
  if p_input is not null and (p_model is not null and p_model<>model or p_effort is not null and p_effort<>effort) then
    return '{"error":"changed"}';
  end if;
  select m.ai_usd-coalesce(sum(usd),0),cap-coalesce(sum(usd) filter(where kind=p_kind),0),
    count(*) filter(where state='pending' and at>=now()-interval '10 minutes')
    into mine,job,waiting from private.ai_use where member=m.id and month=mo;
  select ai_month_usd into total from private.settings for share;
  total:=total-(select coalesce(sum(usd),0) from private.ai_use where month=mo);
  if waiting>=12 then return '{"error":"busy"}'; end if;
  if cap=0 then return '{"error":"feature"}'; end if;
  if mine<=0 then return jsonb_build_object('error',case when waiting>0 then 'busy' else 'mine' end); end if;
  if total<=0 then return jsonb_build_object('error',case when exists(select from private.ai_use where month=mo and state='pending' and at>=now()-interval '10 minutes') then 'busy' else 'all' end); end if;
  if job<=0 then return '{"error":"feature"}'; end if;
  -- Fields for the relay: which model to call, and whether another one may be tried.
  if p_input is null then return jsonb_build_object('model',model,'effort',effort,'fallback',alt is not null); end if;
  if p_input not between 1 and 2000000 then raise exception 'denied'; end if;
  rates:=private.ai_rates(model,p_input);
  if rates is null then raise exception 'denied'; end if;
  available:=least(mine,total,job);
  base:=p_input*rates[4];
  hold:=(base+private.ai_room(p_kind,effort)*rates[2])/1000000;
  if hold>available then
    -- Wait for the running requests to be measured. The last of the allowance is used one at a time.
    select count(*) into site_waiting from private.ai_use where month=mo and state='pending' and at>=now()-interval '10 minutes'
      and (member=m.id or total<hold);
    if site_waiting>0 then return '{"error":"busy"}'; end if;
    if available<(base+600*rates[2])/1000000 then
      return jsonb_build_object('error',case available when job then 'feature' when mine then 'mine' else 'all' end);
    end if;
    hold:=available;
  end if;
  insert into private.ai_use(member,month,kind,usd,state,model,effort,rates)
    values(m.id,mo,p_kind,hold,'pending',model,effort,rates)
    returning ticket into t;
  return jsonb_build_object('ticket',t,'model',model,'effort',effort,'fallback',alt is not null);
end $$;

-- Finalize exactly once, including incomplete responses that still consumed tokens.
-- Missing usage keeps the hold, never converts a guessed charge into a measured one.
create function public.ai_finish(p_ticket uuid,p_result text,p_usage jsonb,p_served text,
  p_request text,p_response text) returns void language plpgsql security definer set search_path='' as $$
declare
  u private.ai_use; r numeric[]; charge numeric; s text:='unknown'; detail jsonb;
  i int; o int; cached int; w30 int; w12 int; reasoning int;
begin
  select * into u from private.ai_use where ticket=p_ticket and state='pending' for update;
  if not found then return; end if;
  r:=u.rates;
  if p_result='rejected' then s:='rejected'; charge:=0;
  elsif p_result in ('completed','incomplete','failed') and jsonb_typeof(p_usage)='object' then
    i:=(p_usage->>'input')::int; o:=(p_usage->>'output')::int;
    cached:=(p_usage->>'cached')::int; w30:=(p_usage->>'write30')::int; w12:=(p_usage->>'write12')::int;
    reasoning:=(p_usage->>'reasoning')::int;
    if i>=0 and o>=0 and cached>=0 and w30>=0 and w12>=0 and cached+w30+w12<=i
      and reasoning between 0 and o and (p_served is null or p_served=u.model or starts_with(p_served,u.model||'-')) then
      -- Reuse the reserved rate snapshot, even if the catalog changed during the call.
      if (i>272000) is distinct from ((p_usage->>'counted')::int>272000) then
        r:=private.ai_rates(u.model,i);
      end if;
      charge:=((i-cached-w30-w12)*r[1]+o*r[2]+cached*r[3]+w30*r[4]+w12*r[5])/1000000;
      detail:=jsonb_build_object('input',i,'output',o,'cached',cached,'write30',w30,'write12',w12,'reasoning',reasoning);
      s:='measured';
    end if;
  end if;
  update private.ai_use set done=true,state=s,usd=coalesce(charge,u.usd),tokens=detail,rates=r,
    served=left(p_served,100),result=left(p_result,24),request_id=left(p_request,128),response_id=left(p_response,128)
    where ticket=p_ticket;
end $$;

create function public.admin_ai_member(p_member uuid,p_month text default null,p_kind text default null,p_page int default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  mo text:=coalesce(p_month,private.month()); m public.members; a private.ai_policy;
  defaults jsonb:=private.ai_defaults(); summary jsonb; items jsonb; n bigint;
begin
  perform private.boss();
  select * into m from public.members where id=p_member and role='student';
  if not found or mo !~ '^[0-9]{4}-(0[1-9]|1[012])$' or mo>private.month()
    or (p_kind is not null and not (defaults ? p_kind)) or p_page is null or p_page not between 0 and 1000000 then
    raise exception 'denied';
  end if;
  select * into a from private.ai_policy where member=m.id;
  select coalesce(jsonb_object_agg(k,jsonb_build_object('count',calls,'amount',amount,'measured',measured,
    'legacy',legacy,'past',past,'held',held,'pending',pending,'unknown',unknown,'rejected',rejected)),'{}')
    into summary from (
      select case when grouping(kind)=1 then 'total' else kind end k,count(*) calls,
        coalesce(sum(usd) filter(where state='measured'),0) amount,
        count(*) filter(where state='measured') measured,
        coalesce(sum(usd) filter(where state='legacy'),0) legacy,
        count(*) filter(where state='legacy') past,
        coalesce(sum(usd) filter(where state in ('pending','unknown')),0) held,
        count(*) filter(where state='pending' and at>=now()-interval '10 minutes') pending,
        count(*) filter(where state='unknown' or (state='pending' and at<now()-interval '10 minutes')) unknown,
        count(*) filter(where state='rejected') rejected
      from (select case when defaults ? u.kind then u.kind else 'other' end kind,u.state,u.at,u.usd
            from private.ai_use u where u.member=m.id and u.month=mo) ledger
      group by grouping sets ((kind),())
    ) groups;
  n:=coalesce((summary->coalesce(p_kind,'total')->>'count')::bigint,0);
  select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc,x.ticket desc),'[]') into items from (
    select ticket,at,kind,model,served,effort,tokens,rates,result,request_id,response_id,
      case when state in ('measured','rejected') then usd end amount,
      case when state='legacy' then usd end legacy,
      case when state in ('pending','unknown') then usd end held,
      case when state='pending' and at<now()-interval '10 minutes' then 'unknown' else state end state
    from private.ai_use where member=m.id and month=mo and (p_kind is null or kind=p_kind)
    order by at desc,ticket desc limit 20 offset p_page*20
  ) x;
  return jsonb_build_object('id',m.id,'name',m.name,'active',m.active,'cap',m.ai_usd,
    'month',mo,'current',private.month(),'site',(select ai_month_usd from private.settings),
    'revision',coalesce(a.revision,0),'rules',coalesce(a.rules,'{}'),'defaults',defaults,
    'models',jsonb_build_array('gpt-6-luna','gpt-6.1-terra','gpt-6.2-sol','gpt-6.3-astra'),
    'summary',summary,'items',items,'count',n,'page',p_page,'kind',p_kind);
end $$;

revoke execute on function private.ai_defaults(),private.ai_rates(text,int),private.ai_room(text,text) from public,anon,authenticated,service_role;
revoke execute on function public.admin_ai_member(uuid,text,text,int),public.admin_ai_save(uuid,bigint,numeric,numeric,jsonb),
  public.ai_plan(uuid,text,boolean,boolean,int,text,text),public.ai_finish(uuid,text,jsonb,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_ai_member(uuid,text,text,int),public.admin_ai_save(uuid,bigint,numeric,numeric,jsonb) to authenticated;
grant execute on function public.ai_plan(uuid,text,boolean,boolean,int,text,text),public.ai_finish(uuid,text,jsonb,text,text,text) to service_role;
notify pgrst, 'reload schema';
commit;

-- STEP 2. On a live site, run this only after the new functions/ai/index.ts is in place,
-- so that the AI never stops in between.
revoke execute on function public.ai_begin(text),public.ai_end(uuid,numeric) from public,anon,authenticated,service_role;
