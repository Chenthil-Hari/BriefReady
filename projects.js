import {database,reserveQuota} from './storage.js';
import {readJson} from './request.js';
import {randomBytes, scryptSync, timingSafeEqual, createHash} from 'node:crypto';
import {validateBrief} from './decisions.js';

const token = () => randomBytes(32).toString('hex');
const cookieSecurity=(process.env.BRIEFREADY_PUBLIC_PREVIEW==='1'||process.env.VERCEL==='1')?'; Secure':'';
const hashToken = value => createHash('sha256').update(value).digest('hex');
const passwordHash = (password,salt) => scryptSync(password,salt,64).toString('hex');
const json = (res,status,data) => {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
const clean = (value,max) => typeof value==='string' ? value.trim().slice(0,max) : '';
const body=readJson;
async function session(req,db){const raw=(req.headers.cookie||'').match(/(?:^|;\s*)br_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(!raw)return null;return db.get('SELECT developers.id, name, email FROM sessions JOIN developers ON developers.id=sessions.developer WHERE token=? AND expires>?',hashToken(raw),Date.now())}
async function setSession(res,id,db){const raw=token();await db.run('DELETE FROM sessions WHERE expires<=?',Date.now());await db.run('INSERT INTO sessions VALUES (?,?,?)',hashToken(raw),id,Date.now()+7*86400000);res.setHeader('Set-Cookie',`br_session=${raw}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${cookieSecurity}`)}
function projectData(row,includeInvite=false){return {id:row.id,title:row.title,client:row.client,created:Number(row.created),approved:row.approved===null?null:Number(row.approved),version:Number(row.version),brief:row.brief?JSON.parse(row.brief):null,...(includeInvite?{invite:row.invite}:{})}}
export async function projectRoute(req,res,path){
 if(!path.startsWith('/api/'))return false;
 try{
 const db=await database();
 const method=req.method;
 if(method==='POST'&&req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`){json(res,403,{error:'Request origin is not permitted.'});return true}
 if(method==='POST'&&['/api/register','/api/login'].includes(path)){
  const data=await body(req),email=clean(data.email,254).toLowerCase(),password=typeof data.password==='string'?data.password:'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||password.length>128){json(res,400,{error:'Enter a valid email and a password of 8–128 characters.'});return true}
  if(process.env.VERCEL==='1'&&(!await reserveQuota('auth-email:'+hashToken(email),12,900000)||!await reserveQuota('auth-network:'+hashToken(String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'unknown')),40,900000))){json(res,429,{error:'Too many account attempts. Try again later.'});return true}
  if(path==='/api/register'){
   const name=clean(data.name,100);if(!name){json(res,400,{error:'Enter your name.'});return true}
   const salt=token();const result=await db.get('INSERT INTO developers (name,email,password) VALUES (?,?,?) ON CONFLICT(email) DO NOTHING RETURNING id',name,email,`${salt}:${passwordHash(password,salt)}`);if(!result){json(res,409,{error:'An account already exists for this email.'});return true}await setSession(res,result.id,db);json(res,201,{name,email});return true;
  }
  const user=await db.get('SELECT * FROM developers WHERE email=?',email);const [salt,expected]=user?user.password.split(':'):[token(),'0'.repeat(128)];const actual=passwordHash(password,salt);if(!timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(expected,'hex'))||!user){json(res,401,{error:'Incorrect email or password.'});return true}await setSession(res,user.id,db);json(res,200,{name:user.name,email:user.email});return true;
 }
 if(method==='POST'&&path==='/api/logout'){const raw=(req.headers.cookie||'').match(/(?:^|;\s*)br_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(raw)await db.run('DELETE FROM sessions WHERE token=?',hashToken(raw));res.setHeader('Set-Cookie',`br_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${cookieSecurity}`);json(res,200,{ok:true});return true}
 const match=path.match(/^\/api\/invite\/([a-f0-9]{64})(\/approve)?$/);
 if(match){const row=await db.get('SELECT * FROM projects WHERE invite=?',match[1]);if(!row){json(res,404,{error:'This invitation link is invalid.'});return true}if(method==='GET'&&!match[2]){json(res,200,projectData(row));return true}if(method==='POST'&&match[2]){const data=await body(req);if(!Number.isInteger(data.version)||data.version<0){json(res,400,{error:'Invalid brief version.'});return true}let brief;try{brief=validateBrief(data.description,data.answers,data.questions,data.assessmentComplete,data.assessmentMode,data.businessDetails)}catch(error){json(res,400,{error:error.message});return true}const updated=await db.get('UPDATE projects SET brief=?,approved=?,version=version+1 WHERE id=? AND version=? RETURNING *',JSON.stringify(brief),Date.now(),row.id,data.version);if(!updated){if(!await db.get('SELECT id FROM projects WHERE id=?',row.id)){json(res,404,{error:'This invitation link is invalid.'});return true}json(res,409,{error:'A newer brief has been approved. Refresh to review the latest version.'});return true}json(res,200,projectData(updated));return true}}
 const user=await session(req,db);if(!user){json(res,401,{error:'Sign in as a developer to continue.'});return true}
 const deletion=path.match(/^\/api\/projects\/([a-f0-9]{32})\/delete$/);
 if(method==='POST'&&deletion){
  const result=await db.run('DELETE FROM projects WHERE id=? AND developer=?',deletion[1],user.id);
  if(!result.changes){json(res,404,{error:'Project not found.'});return true}
  json(res,200,{ok:true});return true;
 }
 if(method==='GET'&&path==='/api/me'){json(res,200,user);return true}
 if(method==='GET'&&path==='/api/projects'){const rows=await db.all('SELECT * FROM projects WHERE developer=? ORDER BY created DESC',user.id);json(res,200,{projects:rows.map(row=>projectData(row,true))});return true}
 if(method==='POST'&&path==='/api/projects'){const data=await body(req),title=clean(data.title,120),client=clean(data.client,120);if(!title||!client){json(res,400,{error:'Enter a project name and client name.'});return true}const id=randomBytes(16).toString('hex');const project=await db.get('INSERT INTO projects (id,developer,title,client,invite,created) VALUES (?,?,?,?,?,?) RETURNING *',id,user.id,title,client,token(),Date.now());json(res,201,projectData(project,true));return true}
 json(res,404,{error:'Not found'});return true;
 }catch(error){if(error instanceof SyntaxError||['Request too large.','Invalid request.'].includes(error.message))json(res,400,{error:'Invalid or oversized request.'});else{console.error('Project request failed',error.name,error.code||'');json(res,500,{error:'Could not complete the request.'})}return true}
}

