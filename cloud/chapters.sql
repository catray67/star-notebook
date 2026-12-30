-- Optional trial. Apply once after rules.sql and ai-management.sql.
-- Nothing is added to books, its head, question cards, profiles or shared bank.
begin;
create table private.chapter_books(
  member uuid primary key references public.members(id) on delete cascade,
  enabled boolean not null default false,
  revision bigint not null default 1,
  prefs jsonb not null default '{}',
  picks jsonb not null default '{}'
);
alter table private.chapter_books enable row level security;
revoke all on private.chapter_books from public,anon,authenticated,service_role;

-- Public school plans and editorial decisions: docs/textbook-trial.md.
-- Chapter codes are scoped by subject and edition. Digit one is the semester.
create function private.chapter_catalog() returns jsonb
language sql immutable set search_path='' as $$
  select $catalog$
{
  "數學": {
    "edition": "康軒",
    "grade": 7,
    "chapters": {
      "11": {"semester":1,"order":1,"name":"整數的運算"},
      "12": {"semester":1,"order":2,"name":"分數的運算"},
      "13": {"semester":1,"order":3,"name":"一元一次方程式"},
      "21": {"semester":2,"order":1,"name":"二元一次聯立方程式"},
      "22": {"semester":2,"order":2,"name":"直角坐標與二元一次方程式的圖形"},
      "23": {"semester":2,"order":3,"name":"比與比例式"},
      "24": {"semester":2,"order":4,"name":"一元一次不等式"},
      "25": {"semester":2,"order":5,"name":"統計"},
      "26": {"semester":2,"order":6,"name":"生活中的幾何"}
    },
    "units": {
      "正負數的運算": ["11"],
      "指數和科學記號": ["11","12"],
      "因數和倍數": ["12"],
      "分數的運算": ["12"],
      "一元一次方程式": ["13"],
      "線對稱和三視圖": ["26"],
      "二元一次聯立方程式": ["21"],
      "直角坐標和直線圖形": ["22"],
      "比和比例式": ["23"],
      "一元一次不等式": ["24"],
      "統計圖表和平均數": ["25"]
    }
  },
  "生物": {
    "edition": "康軒",
    "grade": 7,
    "chapters": {
      "10": {"semester":1,"order":0,"name":"緒論"},
      "11": {"semester":1,"order":1,"name":"生命的特性"},
      "12": {"semester":1,"order":2,"name":"養分"},
      "13": {"semester":1,"order":3,"name":"生物的運輸與防禦"},
      "14": {"semester":1,"order":4,"name":"生物的協調作用"},
      "15": {"semester":1,"order":5,"name":"生物的恆定性"},
      "21": {"semester":2,"order":1,"name":"生殖"},
      "22": {"semester":2,"order":2,"name":"遺傳"},
      "23": {"semester":2,"order":3,"name":"地球上的生物"},
      "24": {"semester":2,"order":4,"name":"生態系"},
      "25": {"semester":2,"order":5,"name":"人類與環境"}
    },
    "units": {
      "科學方法": ["10"],
      "細胞和顯微鏡": ["11"],
      "養分和酵素": ["12"],
      "光合作用": ["12"],
      "消化作用": ["12"],
      "植物的運輸": ["13"],
      "血液循環和免疫": ["13"],
      "神經和感覺": ["14"],
      "內分泌": ["14"],
      "動物行為和植物感應": ["14"],
      "呼吸作用": ["15"],
      "體內的恆定": ["15"],
      "生殖": ["21"],
      "遺傳": ["22"],
      "演化": ["23"],
      "生物分類": ["23"],
      "生態系": ["24"],
      "保育和環境": ["25"]
    }
  },
  "歷史": {
    "edition": "翰林",
    "grade": 7,
    "chapters": {
      "11": {"semester":1,"order":1,"name":"史前臺灣與原住民文化"},
      "12": {"semester":1,"order":2,"name":"大航海時代各方勢力的競逐"},
      "13": {"semester":1,"order":3,"name":"大航海時代臺灣原住民與外來者"},
      "14": {"semester":1,"order":4,"name":"清帝國統治政策的變遷"},
      "15": {"semester":1,"order":5,"name":"清帝國時期農商業的發展"},
      "16": {"semester":1,"order":6,"name":"清帝國時期社會文化的變遷"},
      "21": {"semester":2,"order":1,"name":"日治時期的政治"},
      "22": {"semester":2,"order":2,"name":"日治時期的經濟"},
      "23": {"semester":2,"order":3,"name":"日治時期的社會與文化"},
      "24": {"semester":2,"order":4,"name":"戰後臺灣的政治"},
      "25": {"semester":2,"order":5,"name":"戰後臺灣的外交"},
      "26": {"semester":2,"order":6,"name":"戰後臺灣的經濟與社會"}
    },
    "units": {
      "史前文化和原住民族": ["11"],
      "大航海時代的臺灣": ["12","13"],
      "清帝國時期的臺灣": ["14","15","16"],
      "日治時期的臺灣": ["21","22","23"],
      "戰後臺灣的政治": ["24","25"],
      "戰後臺灣的經濟社會": ["26"]
    }
  },
  "地理": {
    "edition": "翰林",
    "grade": 7,
    "chapters": {
      "11": {"semester":1,"order":1,"name":"認識位置與地圖"},
      "12": {"semester":1,"order":2,"name":"世界中的臺灣"},
      "13": {"semester":1,"order":3,"name":"地形"},
      "14": {"semester":1,"order":4,"name":"海岸與島嶼"},
      "15": {"semester":1,"order":5,"name":"天氣與氣候"},
      "16": {"semester":1,"order":6,"name":"水文"},
      "21": {"semester":2,"order":1,"name":"人口成長與分布"},
      "22": {"semester":2,"order":2,"name":"人口組成與族群文化"},
      "23": {"semester":2,"order":3,"name":"第一級產業"},
      "24": {"semester":2,"order":4,"name":"第二、三級產業"},
      "25": {"semester":2,"order":5,"name":"聚落體系與都市發展"},
      "26": {"semester":2,"order":6,"name":"區域發展與差異"}
    },
    "units": {
      "地圖和經緯度": ["11","12"],
      "臺灣的地形": ["13"],
      "海岸和島嶼": ["14"],
      "臺灣的天氣和氣候": ["15"],
      "臺灣的水文": ["16"],
      "人口": ["21","22"],
      "族群和文化": ["22"],
      "農業": ["23"],
      "工業和服務業": ["24"],
      "聚落和交通": ["25","26"]
    }
  },
  "公民": {
    "edition": "翰林",
    "grade": 7,
    "chapters": {
      "11": {"semester":1,"order":1,"name":"公民與公民德性"},
      "12": {"semester":1,"order":2,"name":"人性尊嚴與人權保障"},
      "13": {"semester":1,"order":3,"name":"家庭生活"},
      "14": {"semester":1,"order":4,"name":"變遷中的家庭"},
      "15": {"semester":1,"order":5,"name":"學生權利與校園生活"},
      "16": {"semester":1,"order":6,"name":"部落與公民參與"},
      "21": {"semester":2,"order":1,"name":"多元文化"},
      "22": {"semester":2,"order":2,"name":"社會規範"},
      "23": {"semester":2,"order":3,"name":"團體與志願結社"},
      "24": {"semester":2,"order":4,"name":"公共意見"},
      "25": {"semester":2,"order":5,"name":"公平正義"},
      "26": {"semester":2,"order":6,"name":"社會安全與國家責任"}
    },
    "units": {
      "公民和公民德性": ["11"],
      "人性尊嚴和人權": ["12"],
      "家庭和性別平等": ["13","14"],
      "學校和學生權利": ["15"],
      "社區和部落": ["16"],
      "團體和公共參與": ["23","24"],
      "社會規範和多元文化": ["21","22"],
      "社會安全和公平": ["25","26"]
    }
  }
}
$catalog$::jsonb
$$;

-- Administrators may change the trial list. They never receive individual picks.
create function public.chapter_members() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.boss();
  return (select coalesce(jsonb_agg(member),'[]') from private.chapter_books where enabled);
end $$;
create function public.chapter_grant(p_student uuid,p_enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform private.boss();
  if p_enabled is null or not exists(select from public.members where id=p_student and role='student')
    then raise exception 'denied'; end if;
  insert into private.chapter_books as b(member,enabled) values(p_student,p_enabled)
    on conflict(member) do update set enabled=excluded.enabled,revision=b.revision+1
    where b.enabled<>excluded.enabled;
end $$;

-- The same policy as ai_plan('check'), without creating a reservation.
create function private.chapter_price(student uuid) returns jsonb
language sql stable set search_path='' as $$
  with policy as (select (select rules->'check' from private.ai_policy where member=student) as r),
       route as (select coalesce(r->>'model',private.ai_defaults()->'check'->>0) as model,
                        coalesce((r->>'cap')::numeric,1)>0 as allowed from policy)
  select jsonb_build_object('model',model,'rates',private.ai_rates(model,0),'allowed',allowed) from route
$$;

create function public.chapter_state(p_seen bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare m public.members:=private.me('student'); b private.chapter_books;
begin
  select * into b from private.chapter_books where member=m.id and enabled;
  if not found then return '{"enabled":false}'; end if;
  if p_seen=b.revision then
    return jsonb_build_object('enabled',true,'unchanged',true,'revision',b.revision,'price',private.chapter_price(m.id));
  end if;
  return jsonb_build_object('enabled',true,'revision',b.revision,'prefs',b.prefs,'picks',b.picks,
    'catalog',private.chapter_catalog(),'price',private.chapter_price(m.id));
end $$;

-- Called with the original user's JWT by the AI relay, never a client-supplied id.
create function public.chapter_context(p_sub text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare m public.members:=private.me('student'); b private.chapter_books; c jsonb:=private.chapter_catalog()->p_sub;
begin
  select * into b from private.chapter_books where member=m.id and enabled;
  if not found or c is null or coalesce(b.prefs->>p_sub,c->>'edition')<>c->>'edition'
    then return '{"enabled":false}'; end if;
  return jsonb_build_object('enabled',true,'subject',c,'price',private.chapter_price(m.id));
end $$;

-- One atomic change per request. A newly received AI result cannot replace a
-- manual selection, including an explicit decision to leave a question pending.
create function public.chapter_write(p_revision bigint,p_sub text,p_action text,p_value text,
    p_key text default '',p_unit text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.members:=private.me('student'); b private.chapter_books; c jsonb:=private.chapter_catalog()->p_sub;
  k text; choices jsonb;
begin
  select * into b from private.chapter_books where member=m.id and enabled for update;
  if not found or c is null then raise exception 'denied'; end if;
  if b.revision is distinct from p_revision then return '{"changed":true}'; end if;
  if p_value is null then raise exception 'bad_data'; end if;
  if p_action='edition' then
    if p_value not in ('',c->>'edition') then raise exception 'bad_data'; end if;
    b.prefs:=jsonb_set(b.prefs,array[p_sub],to_jsonb(p_value));
  else
    if coalesce(b.prefs->>p_sub,c->>'edition')<>c->>'edition' then raise exception 'denied'; end if;
    if p_key is null or p_key !~ '^([0-9a-f]{24}|old-[0-9a-f]{32})$' or p_action is null
       or p_action not in ('manual','auto','reset') or p_unit is null
       or (p_action<>'reset' and p_value<>'?' and not ((c->'chapters') ? p_value))
      then raise exception 'bad_data'; end if;
    k:=p_key||'/'||p_sub||'/'||(c->>'edition');
    if p_action='reset' then
      b.picks:=b.picks-k;
    else
      if p_action='auto' then
        if b.picks->k->>'source'='manual' then return '{"manual":true}'; end if;
        choices:=c->'units'->p_unit;
        if p_unit<>'' and (choices is null or jsonb_array_length(choices)<2
           or (p_value<>'?' and not (choices ? p_value))) then raise exception 'bad_data'; end if;
      elsif p_unit<>'' then raise exception 'bad_data';
      end if;
      b.picks:=jsonb_set(b.picks,array[k],jsonb_build_object('source',p_action,'code',p_value,'unit',p_unit));
    end if;
  end if;
  update private.chapter_books set prefs=b.prefs,picks=b.picks,revision=revision+1
    where member=m.id returning revision into b.revision;
  return jsonb_build_object('revision',b.revision);
end $$;
revoke execute on function private.chapter_catalog(),private.chapter_price(uuid) from public,anon,authenticated,service_role;
revoke execute on function public.chapter_members(),public.chapter_grant(uuid,boolean),public.chapter_state(bigint),
  public.chapter_context(text),public.chapter_write(bigint,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.chapter_members(),public.chapter_grant(uuid,boolean),public.chapter_state(bigint),
  public.chapter_context(text),public.chapter_write(bigint,text,text,text,text,text) to authenticated;
commit;
