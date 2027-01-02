'use strict';
// A stand-in for the cloud, for tests only: the real rules (Postgres) and the real
// server functions (Deno), with small copies of the sign-in, photo and AI services.
// Needs: PGHOST/PGPORT/PGUSER of an empty test database "star", and deno on the path.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{randomBytes}=require('node:crypto');
const {Pool}=require('pg');
const root=path.resolve(__dirname,'../..'),port=Number(process.env.PORT||8100),home='http://localhost:'+port;
const pool=new Pool({database:'star',max:12});
const access=new Map(),refresh=new Map(),photos=new Map();
const world={life:3600,ai:'ok',calls:[],asks:0,cost:{input_tokens:3000,output_tokens:2000},down:false,slow:0,drop:''};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.webp':'image/webp','.png':'image/png','.mp3':'audio/mpeg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const id=()=>randomBytes(24).toString('hex');
function pass(user){const a=id()+id(),r=id();access.set(a,{user,until:Date.now()+world.life*1000});refresh.set(r,{user,used:0});return {access_token:a,refresh_token:r,expires_in:world.life,user:{id:user}};}
async function as(req,fn){
  const key=req.headers.apikey,t=access.get((req.headers.authorization||'').replace('Bearer ',''));
  if(req.headers.authorization&&(!t||t.until<Date.now()))return {status:401,body:{code:'PGRST303',message:'JWT expired'}};
  const role=t?'authenticated':key==='sb_secret_test'?'service_role':'anon',c=await pool.connect();
  try{
    await c.query('begin');await c.query('set local role '+role);
    await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(t?{sub:t.user}:{})]);
    const body=await fn(c,t);await c.query('commit');return {status:200,body};
  }catch(e){await c.query('rollback');return {status:e.code==='42501'?403:400,body:{code:e.code,message:e.message}};}finally{c.release();}
}
const voids=new Set();
async function rpc(req,name,args){
  if(!/^\w+$/.test(name))return {status:404,body:{}};
  const keys=Object.keys(args);
  const r=await as(req,async c=>(await c.query(`select public.${name}(${keys.map((k,i)=>k.replace(/\W/g,'')+' => $'+(i+1)).join(',')}) v`,
    keys.map(k=>args[k]!==null&&typeof args[k]==='object'?JSON.stringify(args[k]):args[k]))).rows[0].v);
  if(r.status===200&&(r.body===''||r.body===undefined))return {status:204};
  return r;
}
function answer(b){
  const n=b.text.format.name,s=b.text.format.schema,one=(k,i)=>({main_no:String(4+i),sub_no:'',parent_circle:'',subject:'數學',topic:'正負數的運算',keywords:[],confident:true,kind:'choice',passage:'',stem:'第 '+(4+i)+' 題：計算 $1+'+(i+1)+'$ 的值',options:['A','B','C','D'].map((x,j)=>({key:x,text:String(j+1)})),figures:[],corrected_answer:'',complete:true});
  // Which photo belongs to which saved questions.
  if(n==='circled_questions'&&!s.$defs.question.properties.stem)return Object.fromEntries(Object.keys(s.properties).map((k,i)=>[k,world.pages?.[i]?{photo:world.pages[i]}:null]));
  if(n==='circled_questions')return Object.fromEntries(Object.keys(s.properties).map((k,i)=>[k,one(k,i)]));
  if(n==='answer')return {solvable:true,answer:'B',explanation:'把兩個數加起來。下次注意：先看清楚符號。',problem:''};
  if(n==='chapter')return {chapter:world.chapterChoice||'?'};
  if(n==='check')return {...(s.properties.chapter?{chapter:world.chapterChoice||'?'}:{}),my_answer:'B',same:true,solvable:true,problem:'',...(s.properties.card?{card:{unit:world.chapterUnit||'正負數的運算',concept:'兩個正數相加',skill:'把兩個數加起來',trap:'漏看符號',level:1}}:{})};
  // The second new question looks like the original, the third one is judged to be wrong.
  if(n==='bank_write')return {questions:[1,2,3,4].map(i=>{const r=randomBytes(3).toString('hex');return {passage:'',stem:i===2?'第 9 題：計算 $1+7$ 的值':`小安有 ${i} 顆石頭，又撿到 2 顆，現在一共有幾顆？（${r}）`,options:['A','B','C','D'].map((x,j)=>({key:x,text:i===2?String(j+1):(i+j+1)+' 顆'})),answer:'B',explanation:'把兩次的石頭加起來。',level:1};})};
  if(n==='bank_review')return {results:[1,2,3].map(i=>({n:i,my_answer:i===2?'C':'B',good:true,problem:''}))};
  if(n==='same')return s.properties.same.type==='boolean'?{same:true}:{same:[true,true,true,true]};
  if(n==='lesson')return {concept:'整數加法',hints:['看符號','先算什麼？','再加一次'],other_way:'用數線想。',questions:[1,2,3,4].map(i=>({kind:'choice',passage:'',stem:'新題 '+i+' '+randomBytes(3).toString('hex'),options:['A','B','C','D'].map(x=>({key:x,text:x+i})),answer:'B',explanation:'同樣的方法。'}))};
  return {results:[1,2,3,4].map(i=>({n:i,my_answer:'B',good:true,problem:''}))};
}
const read=req=>new Promise(ok=>{const a=[];req.on('data',x=>a.push(x)).on('end',()=>ok(Buffer.concat(a)));});
const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,home),raw=await read(req),p=u.pathname;
  const say=(status,body,head={})=>{res.writeHead(status,{'Content-Type':'application/json',...head});res.end(body===undefined?'':Buffer.isBuffer(body)?body:JSON.stringify(body));};
  const j=()=>JSON.parse(raw.toString()||'{}');
  try{
    if(p==='/control'){Object.assign(world,j());return say(200,world);}
    if(p.startsWith('/cloud/')){
      if(world.down)return req.socket.destroy();
      if(world.slow)await new Promise(r=>setTimeout(r,world.slow));
      const secret=req.headers.apikey==='sb_secret_test';
      if(p==='/cloud/auth/v1/token'){
        const b=j();
        if(u.searchParams.get('grant_type')==='password'){
          const q=await pool.query("select id from auth.users where email=$1 and pass=extensions.crypt($2,pass)",[b.email,b.password]);
          return q.rows[0]?say(200,pass(q.rows[0].id)):say(400,{error_code:'invalid_credentials'});
        }
        const r=refresh.get(b.refresh_token);
        if(!r||r.used&&Date.now()-r.used>10000)return say(400,{error_code:'refresh_token_not_found'});
        r.used||=Date.now();return say(200,pass(r.user));
      }
      if(p==='/cloud/auth/v1/logout'){access.delete((req.headers.authorization||'').slice(7));return say(204);}
      if(p.startsWith('/cloud/auth/v1/admin/users')&&secret){
        const who=p.split('/')[6];
        if(req.method==='POST'){
          const b=j();
          if(b.password.length<8)return say(422,{error_code:'weak_password'});
          try{const q=await pool.query("insert into auth.users(email,pass) values($1,extensions.crypt($2,extensions.gen_salt('bf',4))) returning id",[b.email,b.password]);return say(200,{id:q.rows[0].id});}
          catch{return say(422,{error_code:'email_exists',msg:'A user with this email address has already been registered'});}
        }
        if(req.method==='PUT')await pool.query("update auth.users set pass=extensions.crypt($2,extensions.gen_salt('bf',4)) where id=$1",[who,j().password]);
        else await pool.query('delete from auth.users where id=$1',[who]);
        for(const m of [access,refresh])for(const [k,v] of m)if(v.user===who)m.delete(k);
        return say(200,{});
      }
      if(p.startsWith('/cloud/rest/v1/rpc/')){
        const name=p.split('/').pop();
        const r=await rpc(req,name,j());
        // The database did the work, but the answer is lost on the way back.
        if(world.drop===name&&r.status<300){world.drop='';return req.socket.destroy();}
        return say(r.status,r.status===204?undefined:r.body);
      }
      if(p==='/cloud/storage/v1/object/photos'&&req.method==='DELETE'){
        if(world.keep&&!secret)return req.socket.destroy();
        const list=j().prefixes;
        if(secret){await pool.query("delete from storage.objects where bucket_id='photos' and name=any($1)",[list]);return say(200,[]);}
        const r=await as(req,c=>c.query("delete from storage.objects where bucket_id='photos' and name=any($1)",[list]).then(()=>[]));return say(r.status,r.body);
      }
      if(p==='/cloud/storage/v1/object/list/photos'){
        const b=j(),r=await as(req,c=>c.query("select split_part(name,'/',2) as name from storage.objects where bucket_id='photos' and name like $1||'/%' order by name limit $2 offset $3",[b.prefix,b.limit,b.offset]).then(q=>q.rows));
        return say(r.status,r.body);
      }
      const m=/^\/cloud\/storage\/v1\/object\/(authenticated\/)?photos\/(.+)$/.exec(p);
      if(m){
        if(req.method==='POST'){
          if(raw.length>4000000||req.headers['content-type']!=='image/jpeg')return say(400,{statusCode:'413',error:'Payload too large',message:'exceeded the maximum allowed size'});
          const r=await as(req,c=>c.query("insert into storage.objects(bucket_id,name,data) values('photos',$1,$2)",[m[2],raw]));
          return r.status===200?say(200,{Key:m[2]}):/duplicate/.test(r.body.message)?say(400,{statusCode:'409',error:'Duplicate',message:'The resource already exists'}):say(400,{statusCode:'403',error:'Unauthorized',message:r.body.message});
        }
        const r=await as(req,c=>c.query("select data from storage.objects where bucket_id='photos' and name=$1",[m[2]]).then(q=>q.rows[0]?.data));
        return r.status===200&&r.body?say(200,r.body,{'Content-Type':'image/jpeg'}):say(400,{statusCode:'404',error:'not_found'});
      }
      const f=/^\/cloud\/functions\/v1\/(account|ai|bank)$/.exec(p);
      if(f){
        const headers={...req.headers};delete headers.host;delete headers['content-length'];
        const r=await fetch('http://127.0.0.1:'+(port+({account:1,ai:2,bank:3})[f[1]]),{method:'POST',headers,body:raw});
        res.writeHead(r.status,{'Content-Type':r.headers.get('content-type')});
        for await(const x of r.body)res.write(x);
        return res.end();
      }
      return say(404,{});
    }
    if(p==='/openai/responses/input_tokens')return say(200,{input_tokens:world.cost.input_tokens});
    if(p==='/openai/responses'){
      const b=j();world.asks++;world.calls.push({model:b.model,name:b.text.format.name,effort:b.reasoning.effort,store:b.store,images:b.input[0].content.filter(c=>c.type==='input_image').length,detail:b.input[0].content.filter(c=>c.type==='input_image').map(c=>c.detail).join(),text:b.input[0].content.map(c=>c.text||'').join('\n').slice(0,3000)});
      if(world.ai==='quota')return say(429,{error:{code:'insufficient_quota',message:'You exceeded your current quota, balance US$0.00'}});
      if(world.ai==='nomodel'&&b.model==='gpt-6.2-sol')return say(404,{error:{code:'model_not_found',message:'no'}});
      if(world.ai==='detail'&&b.input[0].content.some(c=>c.detail==='original'))return say(400,{error:{code:'invalid_value',message:"Invalid value for 'detail'"}});
      if(!b.stream)return say(200,{id:'resp_'+id(),model:b.model,status:'completed',service_tier:'default',usage:world.cost,output:[{type:'reasoning'},{type:'message',content:[{type:'output_text',text:JSON.stringify(answer(b))}]}]});
      res.writeHead(200,{'Content-Type':'text/event-stream'});
      const out=JSON.stringify(answer(b));
      for(let i=0;i<out.length;i+=400){res.write('data: '+JSON.stringify({type:'response.output_text.delta',delta:out.slice(i,i+400)})+'\n\n');await new Promise(r=>setTimeout(r,world.ai==='hang'?60000:15));}
      res.write('data: '+JSON.stringify({type:'response.completed',response:{usage:world.cost}})+'\n\n');return res.end();
    }
    const file=path.join(root,p.endsWith('/')?p+'index.html':decodeURIComponent(p));
    if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return say(404,{});
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
  }catch(e){console.error('test server',p,e.message);if(!res.headersSent)say(500,{});else res.end();}
});
const kids=[];
async function start(){
  await new Promise(r=>server.listen(port,r));
  const base=home+'/cloud';
  for(const [name,n] of [['account',1],['ai',2],['bank',3]])kids.push(spawn(process.env.DENO||'deno',['run','--allow-net','--allow-env',path.join(root,'cloud/functions',name,'index.ts')],
    {stdio:['ignore','ignore','inherit'],env:{...process.env,DENO_NO_UPDATE_CHECK:'1',NO_PROXY:'localhost,127.0.0.1',no_proxy:'localhost,127.0.0.1',DENO_SERVE_ADDRESS:'tcp:127.0.0.1:'+(port+n),SUPABASE_URL:base,SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',OPENAI_API_KEY:'sk-test',AI_BASE:home+'/openai/',AI_SECONDS:process.env.AI_SECONDS||'20',SITE_ORIGINS:home}}));
  for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:'+(port+1));await fetch('http://127.0.0.1:'+(port+2));await fetch('http://127.0.0.1:'+(port+3));break;}catch{await new Promise(r=>setTimeout(r,200));}}
  return {home,base,pool,world,stop(){kids.forEach(k=>k.kill());server.close();server.closeAllConnections();return pool.end();}};
}
module.exports={start};
if(require.main===module)start().then(()=>console.log('ready',home));
