-- 星域創世紀 cloud. Every table is closed to browsers. The site can only call the
-- functions below, and each one works out who is asking from the sign-in itself.
-- New installs: also apply ai-management.sql immediately after this base schema.
-- Existing sites: apply only ai-management.sql, never replay this base schema.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.members(
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check(char_length(name) between 2 and 24),
  norm text not null unique,
  role text not null check(role in('student','parent')),
  admin boolean not null default false,
  active boolean not null default true,
  ai_usd numeric(8,2) not null default 3 check(ai_usd>=0),
  consent jsonb not null,
  created_at timestamptz not null default now()
);
create table private.recovery(
  id uuid primary key references public.members(id) on delete cascade,
  hash text not null
);
create table private.invites(
  code text primary key,
  note text not null default '',
  uses int not null default 0,
  max_uses int not null default 4 check(max_uses between 1 and 50),
  ai_usd numeric(8,2) not null default 3,
  active boolean not null default true,
  expires_at timestamptz not null default now()+interval '30 days',
  created_at timestamptz not null default now()
);
create table private.tries(key text not null, at timestamptz not null default now());
create index on private.tries(key,at);
create table private.settings(id boolean primary key default true check(id), ai_month_usd numeric(8,2) not null default 30);
insert into private.settings default values;

create table public.books(
  student uuid primary key references public.members(id) on delete cascade,
  rev bigint not null default 0,
  head jsonb,
  pushes text[] not null default '{}',
  updated_at timestamptz not null default now()
);
create table public.items(
  student uuid not null references public.members(id) on delete cascade,
  qid int not null check(qid>0),
  data jsonb,
  rev bigint not null,
  primary key(student,qid)
);
create index on public.items(student,rev);

create table private.codes(
  student uuid primary key references public.members(id) on delete cascade,
  number text not null unique, until timestamptz not null, review text not null
);
create table private.links(
  id uuid primary key default gen_random_uuid(),
  student uuid not null references public.members(id) on delete cascade,
  parent uuid not null references public.members(id) on delete cascade,
  accepted boolean not null default false,
  review text not null default '',
  mode text not null default 'watch' check(mode in('watch','joint')),
  allowed jsonb not null default '{}',
  unique(student,parent)
);
create index on private.links(parent);
create table private.proposals(
  nonce uuid primary key default gen_random_uuid(),
  link uuid not null references private.links(id) on delete cascade,
  kind text not null check(kind in('photo','plan','exam','edit')),
  body jsonb not null,
  at timestamptz not null default now()
);
create index on private.proposals(link);
create table private.ai_use(
  ticket uuid primary key default gen_random_uuid(),
  member uuid not null references public.members(id) on delete cascade,
  month text not null, kind text not null,
  usd numeric(10,5) not null default 0, done boolean not null default false,
  at timestamptz not null default now()
);
create index on private.ai_use(member,month);
create index on private.ai_use(month);

alter table public.members enable row level security;
alter table public.books enable row level security;
alter table public.items enable row level security;
alter table private.recovery enable row level security;
alter table private.invites enable row level security;
alter table private.tries enable row level security;
alter table private.settings enable row level security;
alter table private.codes enable row level security;
alter table private.links enable row level security;
alter table private.proposals enable row level security;
alter table private.ai_use enable row level security;
revoke all on public.members, public.books, public.items from public, anon, authenticated;

-- ---- Who is asking ----
create function private.me(want text default null) returns public.members
language plpgsql stable security definer set search_path='' as $$
declare m public.members;
begin
  select * into m from public.members where id=(select auth.uid()) and active;
  if m.id is null then raise exception 'signed_out' using errcode='P0001'; end if;
  if want is not null and m.role<>want then raise exception 'denied' using errcode='P0001'; end if;
  return m;
end $$;
create function private.month() returns text language sql stable set search_path='' as
$$ select to_char(now() at time zone 'Asia/Taipei','YYYY-MM') $$;
create function private.throttle(what text, most int, span interval) returns boolean
language plpgsql security definer set search_path='' as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtextextended('try:'||what,0));
  delete from private.tries where at<now()-interval '1 day';
  select count(*) into n from private.tries where key=what and at>now()-span;
  if n>=most then return false; end if;
  insert into private.tries(key) values(what);
  return true;
end $$;

-- ---- The learner's own notebook ----
create function public.pull(since bigint) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.members:=private.me('student'); b public.books;
begin
  select * into b from public.books where student=m.id;
  if b.student is null then return jsonb_build_object('rev',0,'head',null,'items','[]'::jsonb,'pushes','[]'::jsonb); end if;
  return jsonb_build_object('rev',b.rev,'head',b.head,'pushes',to_jsonb(b.pushes),
    'items',(select coalesce(jsonb_agg(jsonb_build_object('id',qid,'data',data)),'[]') from public.items where student=m.id and rev>since));
end $$;

-- One push is all or nothing. It is refused when another device got there first.
create function public.push(expected bigint, push_id text, head jsonb, items jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student'); b public.books; next bigint;
begin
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
  insert into public.items(student,qid,data,rev)
    select m.id,(x->>'id')::int,nullif(x->'data','null'::jsonb),next from jsonb_array_elements(items) x
    on conflict(student,qid) do update set data=excluded.data,rev=excluded.rev;
  if (select count(*) from public.items i where i.student=m.id and i.data is not null)>5000 then raise exception 'too_many'; end if;
  update public.books k set rev=next,head=push.head,updated_at=now(),
    pushes=(array_append(b.pushes,push.push_id))[greatest(1,cardinality(b.pushes)-28):] where k.student=m.id;
  return jsonb_build_object('ok',true,'rev',next);
end $$;

-- ---- Family: the learner decides, and can take it back at any time ----
create function private.due(l private.links) returns boolean language sql stable set search_path='' as
$$ select l.review<>'' and l.review<=private.month() $$;
create function private.brief(l private.links) returns jsonb language sql stable set search_path='' as
$$ select jsonb_build_object('id',l.id,'accepted',l.accepted,'review',private.due(l),'mode',l.mode,'grant',l.allowed) $$;

create function public.family_state() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.members:=private.me(); young boolean:=m.role='student';
begin
  return jsonb_build_object(
    'links',(select coalesce(jsonb_agg(private.brief(l)||jsonb_build_object('name',
        case when young or (l.accepted and not private.due(l)) then o.name else '等待授權' end) order by o.name),'[]')
      from private.links l join public.members o on o.id=case when young then l.parent else l.student end
      where case when young then l.student else l.parent end=m.id),
    'code',case when young then (select jsonb_build_object('number',number,'until',extract(epoch from until)*1000)
      from private.codes where private.codes.student=m.id and until>now()) end);
end $$;

create function public.family_invite(review text) returns void language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student'); n text;
begin
  delete from private.codes where student=m.id or until<now();
  if review='cancel' then return; end if;
  if review<>'adult' and (review !~ '^\d{4}-(0[1-9]|1[0-2])$' or review<=private.month()
    or left(review,4)::int>extract(year from now())::int+18) then raise exception 'bad_month'; end if;
  loop
    n:=lpad(((('x'||encode(extensions.gen_random_bytes(5),'hex'))::bit(40)::bigint)%100000000)::text,8,'0');
    exit when not exists(select 1 from private.codes where number=n);
  end loop;
  insert into private.codes values(m.id,n,now()+interval '15 minutes',case when review='adult' then '' else review end);
end $$;

create function public.family_request(code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('parent'); c private.codes;
begin
  if not private.throttle('pair:'||m.id,10,interval '15 minutes') then return jsonb_build_object('error','slow'); end if;
  select * into c from private.codes where number=regexp_replace(code,'\s','','g') and until>now() for update;
  if c.student is null then return jsonb_build_object('error','code'); end if;
  if exists(select 1 from private.links where student=c.student and parent=m.id) then return jsonb_build_object('error','twice'); end if;
  delete from private.codes where student=c.student;
  insert into private.links(student,parent,review) values(c.student,m.id,c.review);
  return jsonb_build_object('ok',true);
end $$;

create function private.right_for(kind text) returns text language sql immutable set search_path='' as
$$ select case kind when 'photo' then 'send' when 'plan' then 'train' when 'exam' then 'exam' when 'edit' then 'edit' end $$;

create function public.family_allow(link uuid, mode text, options jsonb) returns void language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student'); l private.links; joint boolean:=mode='joint'; renewed boolean; g jsonb;
begin
  select * into l from private.links where id=link and student=m.id for update;
  if l.id is null or mode not in('watch','joint') then raise exception 'denied'; end if;
  renewed:=private.due(l);
  g:=jsonb_build_object('view',coalesce((options->>'view')::boolean,false),
    'send',joint or coalesce((options->>'send')::boolean,false),'exam',joint or coalesce((options->>'exam')::boolean,false),
    'train',joint,'edit',joint and coalesce((options->>'view')::boolean,false) and coalesce((options->>'edit')::boolean,false),
    'backup',coalesce((options->>'backup')::boolean,false));
  update private.links k set mode=family_allow.mode,accepted=true,allowed=g,review=case when renewed then '' else l.review end where k.id=l.id;
  delete from private.proposals p where p.link=l.id and (renewed or not (g->>private.right_for(p.kind))::boolean);
end $$;

create function public.family_unlink(link uuid) returns void language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me();
begin
  delete from private.links where id=link and (student=m.id or parent=m.id);
  if not found then raise exception 'denied'; end if;
end $$;

create function private.reach(link uuid, needs text default null) returns private.links
language plpgsql stable security definer set search_path='' as $$
declare m public.members:=private.me('parent'); l private.links;
begin
  select * into l from private.links where id=link and parent=m.id;
  if l.id is null or not l.accepted or private.due(l) or (needs is not null and not coalesce((l.allowed->>needs)::boolean,false))
    then raise exception 'denied'; end if;
  return l;
end $$;

-- The everyday view never carries answers. Question text and photo names appear only when shared.
create function public.family_visit(link uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare l private.links:=private.reach(link); b public.books; see boolean:=coalesce((l.allowed->>'view')::boolean,false);
begin
  select * into b from public.books where student=l.student;
  return jsonb_build_object('name',(select name from public.members where id=l.student),'link',private.brief(l),
    'rev',coalesce(b.rev,0),'settings',b.head->'settings','world',jsonb_build_object('own',coalesce(b.head->'world'->'own','{}')),
    'history',coalesce((select jsonb_agg(jsonb_build_object('day',h->'day','id',h->'id','sub',h->'sub','rate',h->'rate','stage',h->'stage','fresh',h->'fresh'))
      from jsonb_array_elements(coalesce(b.head->'history','[]')) h
        where not exists(select 1 from public.items d where d.student=l.student and d.data ? 'demo' and to_jsonb(d.qid)=h->'id')),'[]'),
    'qs',coalesce((select jsonb_agg(jsonb_build_object('id',i.data->'id','sub',i.data->'sub','why',i.data->'why','created',i.data->'created',
        'lit',i.data->'lit','track',i.data->'track','step',i.data->'step','typed',jsonb_typeof(i.data->'doc')='object')
        ||case when see then jsonb_build_object('stem',coalesce(i.data->'doc'->>'stem',''),
          'images',coalesce(i.data->'imgs','[]')||case when coalesce(i.data->'doc'->>'page','')<>'' then jsonb_build_array(i.data->'doc'->'page') else '[]'::jsonb end) else '{}'::jsonb end order by i.qid)
      from public.items i where i.student=l.student and i.data is not null and not i.data ? 'demo'),'[]'));
end $$;

create function public.family_book(link uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare l private.links:=private.reach(link,'backup');
begin
  return (select jsonb_build_object('student',l.student,'head',b.head,
    'items',(select coalesce(jsonb_agg(i.data order by i.qid),'[]') from public.items i where i.student=l.student and i.data is not null))
    from public.books b where b.student=l.student);
end $$;

create function public.family_owner(link uuid) returns uuid language sql stable security definer set search_path='' as
$$ select (private.reach(link)).student $$;

create function public.family_send(link uuid, kind text, body jsonb) returns void language plpgsql security definer set search_path='' as $$
declare l private.links; r text:=private.right_for(kind);
begin
  if r is null then raise exception 'denied'; end if;
  l:=private.reach(link,r);
  if jsonb_typeof(body)<>'object' or pg_column_size(body)>1500000 then raise exception 'bad_data'; end if;
  if (select count(*) from private.proposals p where p.link=l.id)>=20 then raise exception 'too_many'; end if;
  insert into private.proposals(link,kind,body) values(l.id,family_send.kind,family_send.body);
end $$;

create function public.family_inbox(remove uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student');
begin
  if remove is not null then
    delete from private.proposals p using private.links l where p.nonce=remove and l.id=p.link and l.student=m.id;
  end if;
  return (select coalesce(jsonb_agg(p.body||jsonb_build_object('nonce',p.nonce,'link',l.id,'from',o.name,'kind',p.kind) order by p.at),'[]')
    from private.proposals p join private.links l on l.id=p.link join public.members o on o.id=l.parent
    where l.student=m.id and l.accepted and not private.due(l) and coalesce((l.allowed->>private.right_for(p.kind))::boolean,false));
end $$;

-- ---- AI: a personal allowance and one for the whole site ----
create function public.ai_begin(kind text) returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student'); mine numeric; everyone numeric; waiting int; t uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('ai',0));
  update private.ai_use set done=true where not done and at<now()-interval '10 minutes';
  select coalesce(sum(usd),0),count(*) filter(where not done) into mine,waiting from private.ai_use where member=m.id and month=private.month();
  select coalesce(sum(usd),0) into everyone from private.ai_use where month=private.month();
  if mine>=m.ai_usd then return jsonb_build_object('error','mine'); end if;
  if everyone>=(select ai_month_usd from private.settings) then return jsonb_build_object('error','all'); end if;
  if waiting>=12 then return jsonb_build_object('error','busy'); end if;
  -- Hold a small amount while it runs, so parallel requests cannot run far past the limit.
  insert into private.ai_use(member,month,kind,usd) values(m.id,private.month(),left(kind,40),0.05) returning ticket into t;
  return jsonb_build_object('ticket',t);
end $$;
create function public.ai_end(ticket uuid, usd numeric) returns void language sql security definer set search_path='' as
$$ update private.ai_use a set usd=greatest(0,ai_end.usd),done=true where a.ticket=ai_end.ticket and not a.done $$;

-- ---- Accounts: only the server function may call these ----
create function public.account_gate(what text, most int, minutes int) returns boolean language sql security definer set search_path='' as
$$ select private.throttle(what,most,make_interval(mins=>minutes)) $$;
create function public.account_free(p_norm text, p_code text) returns text language sql stable security definer set search_path='' as $$
  select case when not exists(select 1 from private.invites where code=p_code and active and uses<max_uses and expires_at>now()) then 'invite'
    when exists(select 1 from public.members where norm=p_norm) then 'name' else 'ok' end $$;
create function public.account_create(p_id uuid, p_name text, p_norm text, p_role text, p_code text, p_hash text, p_consent jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare i private.invites;
begin
  select * into i from private.invites where code=p_code for update;
  if i.code is null or not i.active or i.uses>=i.max_uses or i.expires_at<=now() then return 'invite'; end if;
  if exists(select 1 from public.members where norm=p_norm) then return 'name'; end if;
  update private.invites set uses=uses+1 where code=p_code;
  insert into public.members(id,name,norm,role,ai_usd,consent) values(p_id,p_name,p_norm,p_role,i.ai_usd,p_consent);
  insert into private.recovery values(p_id,p_hash);
  return 'ok';
end $$;
create function public.account_recover(p_norm text, p_hash text, p_new text) returns uuid language plpgsql security definer set search_path='' as $$
declare who uuid;
begin
  update private.recovery r set hash=p_new from public.members m where m.id=r.id and m.norm=p_norm and m.active and r.hash=p_hash returning r.id into who;
  return who;
end $$;
create function public.account_recode(p_id uuid, p_new text) returns void language sql security definer set search_path='' as
$$ update private.recovery set hash=p_new where id=p_id $$;
create function public.account_photos(p_id uuid) returns jsonb language sql stable security definer set search_path='' as
$$ select coalesce(jsonb_agg(name),'[]') from storage.objects where bucket_id='photos' and name like p_id::text||'/%' $$;

-- ---- The site owner: invitations and usage. No access to anyone's questions ----
create function private.boss() returns void language plpgsql stable security definer set search_path='' as $$
begin if not (private.me()).admin then raise exception 'denied'; end if; end $$;
create function public.admin_view() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.boss();
  return jsonb_build_object('month',private.month(),'cap',(select ai_month_usd from private.settings),
    'used',(select coalesce(sum(usd),0) from private.ai_use where month=private.month()),
    'invites',(select coalesce(jsonb_agg(jsonb_build_object('code',code,'note',note,'uses',uses,'max',max_uses,'usd',ai_usd,
      'open',active and uses<max_uses and expires_at>now(),'active',active,'until',expires_at) order by created_at desc),'[]') from private.invites),
    'people',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'role',m.role,'active',m.active,'cap',m.ai_usd,
      'used',(select coalesce(sum(usd),0) from private.ai_use u where u.member=m.id and u.month=private.month()),
      'last',(select updated_at from public.books b where b.student=m.id)) order by m.created_at),'[]') from public.members m));
end $$;
create function public.admin_invite(note text, uses int, usd numeric) returns text language plpgsql security definer set search_path='' as $$
declare c text:=''; k text:='23456789ABCDEFGHJKMNPQRSTUVWXYZ'; r bytea:=extensions.gen_random_bytes(10); n int;
begin
  perform private.boss();
  for n in 0..9 loop c:=c||substr(k,1+get_byte(r,n)%31,1); end loop;
  insert into private.invites(code,note,max_uses,ai_usd) values(c,left(admin_invite.note,40),admin_invite.uses,least(greatest(usd,0),50));
  return c;
end $$;
create function public.admin_set(what text, target text, value numeric) returns void language plpgsql security definer set search_path='' as $$
begin
  perform private.boss();
  if what='invite' then update private.invites set active=value>0 where code=target;
  elsif what='member' then update public.members set active=value>0 where id=target::uuid and not admin;
  elsif what='usd' then update public.members set ai_usd=least(greatest(value,0),50) where id=target::uuid;
  elsif what='month' then update private.settings set ai_month_usd=least(greatest(value,0),500) where id;
  else raise exception 'denied'; end if;
end $$;

-- ---- Photos ----
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('photos','photos',false,4000000,array['image/jpeg']) on conflict(id) do nothing;
create function private.own_photo(path text) returns boolean language sql stable security definer set search_path='' as $$
  select path ~ '^[0-9a-f-]{36}/[a-f0-9]{32}\.jpg$' and split_part(path,'/',1)=(select auth.uid())::text
    and exists(select 1 from public.members where id=(select auth.uid()) and active and role='student') $$;
create function private.room() returns boolean language sql stable security definer set search_path='' as
$$ select count(*)<2000 from storage.objects where bucket_id='photos' and name like (select auth.uid())::text||'/%' $$;
create function private.shared_photo(path text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from private.links l join public.items i on i.student=l.student
    where l.parent=(select auth.uid()) and l.accepted and not private.due(l) and l.student::text=split_part(path,'/',1)
    and exists(select 1 from public.members where id=l.parent and active)
    and ((coalesce((l.allowed->>'view')::boolean,false) and (i.data->'imgs' ? split_part(split_part(path,'/',2),'.',1) or i.data->'doc'->>'page'=split_part(split_part(path,'/',2),'.',1)))
      or (coalesce((l.allowed->>'backup')::boolean,false) and (i.data->'imgs' ? split_part(split_part(path,'/',2),'.',1) or i.data->'answers' ? split_part(split_part(path,'/',2),'.',1) or i.data->'doc'->>'page'=split_part(split_part(path,'/',2),'.',1))))) $$;
create policy "own photos: read" on storage.objects for select to authenticated using(bucket_id='photos' and (private.own_photo(name) or private.shared_photo(name)));
create policy "own photos: add" on storage.objects for insert to authenticated with check(bucket_id='photos' and private.own_photo(name) and private.room());
create policy "own photos: remove" on storage.objects for delete to authenticated using(bucket_id='photos' and private.own_photo(name));

-- ---- Problem reports: what the sender wrote, on which page and device ----
create table private.reports(
  id uuid primary key default gen_random_uuid(),
  member uuid references public.members(id) on delete cascade,
  kind text not null check(kind in('report','error')),
  what text not null check(char_length(what) between 1 and 300),
  note text not null default '',
  place text not null default '', device text not null default '', version text not null default '',
  question jsonb, shot text,
  times int not null default 1,
  first_at timestamptz not null default now(), at timestamptz not null default now(),
  done boolean not null default false, reply text not null default '', seen boolean not null default true
);
create index on private.reports(done,at desc);
create index on private.reports(member);
alter table private.reports enable row level security;

-- A question or a screenshot is kept only when the sender chose to add it.
create function private.file_report(who uuid, b jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare k text:=b->>'kind'; w text:=left(btrim(coalesce(b->>'what','')),300); v text:=left(coalesce(b->>'version',''),20); found_id uuid; pic text:=b->>'shot';
begin
  if k is null or k not in('report','error') or w='' or pg_column_size(b)>900000 then raise exception 'bad_data'; end if;
  if not private.throttle('report:'||coalesce(who::text,'guest')||':'||k,case when who is null then 200 when k='report' then 20 else 80 end,interval '1 day') then return false; end if;
  if k='error' then
    select r.id into found_id from private.reports r where r.kind='error' and r.what=w and r.version=v and r.member is not distinct from who order by r.at desc limit 1;
    if found_id is not null then
      update private.reports r set times=r.times+1,at=now(),done=false,place=left(coalesce(b->>'place',''),40),device=left(coalesce(b->>'device',''),120) where r.id=found_id;
      return true;
    end if;
  end if;
  -- Old screenshots make room for new ones.
  update private.reports r set shot=null where r.shot is not null and (r.at<now()-interval '60 days' or r.done and r.at<now()-interval '14 days');
  if pic is not null and (k<>'report' or who is null or pic !~ '^/9j/' or length(pic)>700000 or (select count(*) from private.reports r where r.shot is not null)>=300) then pic:=null; end if;
  insert into private.reports(member,kind,what,note,place,device,version,question,shot) values(who,k,w,left(coalesce(b->>'note',''),1000),
    left(coalesce(b->>'place',''),40),left(coalesce(b->>'device',''),120),v,
    case when k='report' and who is not null and jsonb_typeof(b->'question')='object' and pg_column_size(b->'question')<40000 then b->'question' end,pic);
  return true;
end $$;
create function public.report_send(body jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me();
begin return private.file_report(m.id,body); end $$;
create function public.report_guest(body jsonb) returns boolean language sql security definer set search_path='' as
$$ select private.file_report(null,body-'shot'-'question') $$;
create function public.report_mine() returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me(); r jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'what',x.what,'note',x.note,'at',x.first_at,'done',x.done,'reply',x.reply,'fresh',not x.seen) order by x.first_at desc),'[]') into r
    from (select * from private.reports where member=m.id and kind='report' order by first_at desc limit 20) x;
  update private.reports set seen=true where member=m.id and not seen;
  return r;
end $$;
create function public.admin_reports() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform private.boss();
  return (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'who',x.member,'name',m.name,'role',m.role,'kind',x.kind,'what',x.what,'note',x.note,'place',x.place,'device',x.device,
    'version',x.version,'question',x.question,'shot',x.shot is not null,'times',x.times,'at',x.at,'done',x.done,'reply',x.reply) order by x.done,x.at desc),'[]')
    from (select * from private.reports order by done,at desc limit 200) x left join public.members m on m.id=x.member);
end $$;
create function public.admin_shot(report uuid) returns text language plpgsql stable security definer set search_path='' as $$
begin perform private.boss(); return (select shot from private.reports where id=report); end $$;
create function public.admin_answer(report uuid, reply text, done boolean) returns void language plpgsql security definer set search_path='' as $$
begin
  perform private.boss();
  update private.reports r set done=admin_answer.done,shot=case when admin_answer.done then null else r.shot end,reply=left(btrim(coalesce(admin_answer.reply,'')),500),
    seen=case when btrim(coalesce(admin_answer.reply,''))<>r.reply or admin_answer.done<>r.done then false else r.seen end where r.id=admin_answer.report;
end $$;
create function public.me() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.members:=private.me();
begin
  return jsonb_build_object('id',m.id,'name',m.name,'role',m.role,'admin',m.admin,
    'ai',jsonb_build_object('cap',m.ai_usd,'used',(select coalesce(sum(usd),0) from private.ai_use where member=m.id and month=private.month())),
    'replies',(select count(*) from private.reports r where r.member=m.id and r.kind='report' and not r.seen),
    'reports',case when m.admin then (select count(*) from private.reports r where not r.done) else 0 end);
end $$;

-- ---- Doors: nothing is callable unless listed here ----
revoke execute on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.own_photo(text), private.shared_photo(text), private.room() to authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text sig, p.proname from pg_proc p where p.pronamespace='public'::regnamespace
    and p.proname in('me','pull','push','family_state','family_invite','family_request','family_allow','family_unlink','family_visit','family_book','family_owner','family_send','family_inbox',
      'ai_begin','ai_end','account_gate','account_free','account_create','account_recover','account_recode','account_photos','admin_view','admin_invite','admin_set',
      'report_send','report_guest','report_mine','admin_reports','admin_shot','admin_answer') loop
    execute format('revoke execute on function %s from public, anon, authenticated',f.sig);
    if f.proname in('ai_end','report_guest') or f.proname like 'account\_%' then execute format('grant execute on function %s to service_role',f.sig);
    else execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;
