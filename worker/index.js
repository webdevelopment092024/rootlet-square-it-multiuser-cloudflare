const enc = new TextEncoder();
const corsHeaders = origin => ({
 "Access-Control-Allow-Origin": origin || "null",
 "Access-Control-Allow-Methods":"GET,POST,PATCH,DELETE,OPTIONS",
 "Access-Control-Allow-Headers":"Content-Type,Authorization",
 "Vary":"Origin"
});
const json=(data,status=200,origin)=>new Response(JSON.stringify(data),{
 status,headers:{...corsHeaders(origin),"Content-Type":"application/json; charset=utf-8"}
});
const uid=()=>crypto.randomUUID();
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
const fromB64u=s=>Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")+"===".slice((s.length+3)%4)),c=>c.charCodeAt(0));
async function hashPassword(password,salt=b64u(crypto.getRandomValues(new Uint8Array(16)))){
 const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:fromB64u(salt),iterations:210000,hash:"SHA-256"},key,256);
 return `${salt}.${b64u(bits)}`;
}
async function verifyPassword(password,stored){const [salt,expected]=stored.split(".");const actual=(await hashPassword(password,salt)).split(".")[1];return actual===expected;}
async function sign(payload,secret){
 const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const head=b64u(enc.encode(JSON.stringify({alg:"HS256",typ:"JWT"})));
 const body=b64u(enc.encode(JSON.stringify(payload)));
 const sig=b64u(await crypto.subtle.sign("HMAC",key,enc.encode(`${head}.${body}`)));
 return `${head}.${body}.${sig}`;
}
async function auth(req,env){
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
 if(!token||!env.JWT_SECRET)return null;
 try{
  const [h,p,s]=token.split(".");
  const key=await crypto.subtle.importKey("raw",enc.encode(env.JWT_SECRET),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  const valid=await crypto.subtle.verify("HMAC",key,fromB64u(s),enc.encode(`${h}.${p}`));
  if(!valid)return null;
  const data=JSON.parse(new TextDecoder().decode(fromB64u(p)));
  if(data.exp<Date.now()/1000)return null;
  return data;
 }catch{return null;}
}
const tables={
 projects:{table:"projects",fields:["name","client_id","manager_id","description","budget_paisa","status","start_date","due_date"],roles:["super_admin","project_manager"]},
 tasks:{table:"tasks",fields:["project_id","title","description","assignee_id","status","priority","due_date"],roles:["super_admin","project_manager","member"]},
 clients:{table:"clients",fields:["name","contact","email","phone","notes"],roles:["super_admin","project_manager"]},
 payroll:{table:"payroll",fields:["user_id","period","base_salary_paisa","bonus_paisa","advance_paisa","paid_paisa","status","paid_at","notes"],roles:["super_admin","accountant"]},
 transactions:{table:"transactions",fields:["project_id","client_id","user_id","kind","category","description","amount_paisa","currency","payment_method","reference","transaction_date"],roles:["super_admin","accountant"]}
};
export default {async fetch(req,env){
 const origin=req.headers.get("Origin")||"";
 const allowed=(env.ALLOWED_ORIGIN||"").split(",").map(x=>x.trim()).filter(Boolean);
 const corsOrigin=allowed.includes(origin)?origin:(env.APP_ENV==="development"?"*":"");
 if(req.method==="OPTIONS")return new Response(null,{headers:corsHeaders(corsOrigin)});
 const url=new URL(req.url),path=url.pathname;
 try{
  if(path==="/api/health")return json({ok:true,app:"Rootlet Square IT API"},200,corsOrigin);
  if(path==="/api/bootstrap"&&req.method==="POST"){
   if(!env.BOOTSTRAP_SECRET||req.headers.get("X-Bootstrap-Secret")!==env.BOOTSTRAP_SECRET)return json({error:"Forbidden"},403,corsOrigin);
   const count=await env.DB.prepare("SELECT COUNT(*) n FROM users").first();
   if(count.n>0)return json({error:"Bootstrap already completed"},409,corsOrigin);
   const b=await req.json();
   if(!b.name||!b.email||!b.password||b.password.length<12)return json({error:"Provide name, email and a password of at least 12 characters"},400,corsOrigin);
   const id=uid(),ph=await hashPassword(b.password);
   await env.DB.prepare("INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)").bind(id,b.name,b.email.toLowerCase(),ph,"super_admin").run();
   return json({created:true,user:{id,name:b.name,email:b.email,role:"super_admin"}},201,corsOrigin);
  }
  if(path==="/api/login"&&req.method==="POST"){
   const b=await req.json();const u=await env.DB.prepare("SELECT id,name,email,password_hash,role,active FROM users WHERE email=?").bind(String(b.email||"").toLowerCase()).first();
   if(!u||!u.active||!(await verifyPassword(String(b.password||""),u.password_hash)))return json({error:"Invalid email or password"},401,corsOrigin);
   const token=await sign({sub:u.id,name:u.name,email:u.email,role:u.role,exp:Math.floor(Date.now()/1000)+60*60*8},env.JWT_SECRET);
   return json({token,user:{id:u.id,name:u.name,email:u.email,role:u.role}},200,corsOrigin);
  }
  const user=await auth(req,env);if(!user)return json({error:"Authentication required"},401,corsOrigin);
  if(path==="/api/me")return json({user},200,corsOrigin);
  if(path==="/api/summary"){
   const [p,t,c,i,e]=await Promise.all([
    env.DB.prepare("SELECT COUNT(*) n FROM projects").first(),
    env.DB.prepare("SELECT COUNT(*) n FROM tasks").first(),
    env.DB.prepare("SELECT COUNT(*) n FROM clients").first(),
    env.DB.prepare("SELECT COALESCE(SUM(amount_paisa),0) n FROM transactions WHERE kind='income'").first(),
    env.DB.prepare("SELECT COALESCE(SUM(amount_paisa),0) n FROM transactions WHERE kind='expense'").first()
   ]);
   return json({projects:p.n,tasks:t.n,clients:c.n,income_paisa:i.n,expense_paisa:e.n},200,corsOrigin);
  }
  const match=path.match(/^\/api\/(projects|tasks|clients|payroll|transactions)(?:\/([^/]+))?$/);
  if(match){
   const [,key,id]=match,def=tables[key],method=req.method;
   if(!def.roles.includes(user.role))return json({error:"Insufficient permission"},403,corsOrigin);
   if(method==="GET"){
    if(id){const row=await env.DB.prepare(`SELECT * FROM ${def.table} WHERE id=?`).bind(id).first();return row?json({record:row},200,corsOrigin):json({error:"Not found"},404,corsOrigin);}
    const rows=await env.DB.prepare(`SELECT * FROM ${def.table} ORDER BY created_at DESC LIMIT 500`).all();
    return json({records:rows.results},200,corsOrigin);
   }
   if(method==="POST"){
    const b=await req.json(),fields=def.fields.filter(f=>b[f]!==undefined);
    if(!fields.length)return json({error:"No valid fields supplied"},400,corsOrigin);
    if(key==="projects"&&!b.name||key==="tasks"&&!b.title||key==="clients"&&!b.name)return json({error:"Required name/title missing"},400,corsOrigin);
    const newId=uid(),cols=["id",...fields],vals=[newId,...fields.map(f=>b[f])],marks=cols.map(()=>"?").join(",");
    await env.DB.prepare(`INSERT INTO ${def.table} (${cols.join(",")}) VALUES (${marks})`).bind(...vals).run();
    await env.DB.prepare("INSERT INTO audit_log(id,actor_id,action,entity,entity_id) VALUES(?,?,?,?,?)").bind(uid(),user.sub,"create",key,newId).run();
    return json({id:newId,created:true},201,corsOrigin);
   }
   if(method==="PATCH"&&id){
    const b=await req.json(),fields=def.fields.filter(f=>b[f]!==undefined);
    if(!fields.length)return json({error:"No valid fields supplied"},400,corsOrigin);
    await env.DB.prepare(`UPDATE ${def.table} SET ${fields.map(f=>f+"=?").join(",")} WHERE id=?`).bind(...fields.map(f=>b[f]),id).run();
    await env.DB.prepare("INSERT INTO audit_log(id,actor_id,action,entity,entity_id) VALUES(?,?,?,?,?)").bind(uid(),user.sub,"update",key,id).run();
    return json({updated:true},200,corsOrigin);
   }
   if(method==="DELETE"&&id){
    if(user.role!=="super_admin")return json({error:"Only super admin can delete records"},403,corsOrigin);
    await env.DB.prepare(`DELETE FROM ${def.table} WHERE id=?`).bind(id).run();
    await env.DB.prepare("INSERT INTO audit_log(id,actor_id,action,entity,entity_id) VALUES(?,?,?,?,?)").bind(uid(),user.sub,"delete",key,id).run();
    return json({deleted:true},200,corsOrigin);
   }
  }
  return json({error:"Not found"},404,corsOrigin);
 }catch(error) {
  console.error("Worker API Error:", error);
  return json(
    {error:"Server error"},
    500,
    corsOrigin
  );
}
}};
