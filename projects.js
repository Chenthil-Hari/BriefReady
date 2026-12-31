import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {randomBytes, scryptSync, timingSafeEqual, createHash} from 'node:crypto';
import {validateBrief} from './decisions.js';

const db = new DatabaseSync(process.env.BRIEFREADY_DB_PATH || fileURLToPath(new URL('./briefready.sqlite',import.meta.url)));
db.exec(`PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS developers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, developer INTEGER NOT NULL REFERENCES developers(id), expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, developer INTEGER NOT NULL REFERENCES developers(id), title TEXT NOT NULL, client TEXT NOT NULL, invite TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, brief TEXT, approved INTEGER, version INTEGER NOT NULL DEFAULT 0);`);
const token = () => randomBytes(32).toString('hex');
const cookieSecurity=process.env.BRIEFREADY_PUBLIC_PREVIEW==='1'?'; Secure':'';
const hashToken = value => createHash('sha256').update(value).digest('hex');
const passwordHash = (password,salt) => scryptSync(password,salt,64).toString('hex');
const json = (res,status,data) => {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
const clean = (value,max) => typeof value==='string' ? value.trim().slice(0,max) : '';
async function body(req){req.setEncoding('utf8');let content='';for await(const chunk of req){content+=chunk;if(content.length>120000)throw Error('Request too large.')}const parsed=JSON.parse(content);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Invalid request.');return parsed}
function session(req){const raw=(req.headers.cookie||'').match(/(?:^|;\s*)br_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(!raw)return null;return db.prepare('SELECT developers.id, name, email FROM sessions JOIN developers ON developers.id=sessions.developer WHERE token=? AND expires>?').get(hashToken(raw),Date.now())}
function setSession(res,id){const raw=token();db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hashToken(raw),id,Date.now()+7*86400000);res.setHeader('Set-Cookie',`br_session=${raw}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${cookieSecurity}`)}
function projectData(row,includeInvite=false){return {id:row.id,title:row.title,client:row.client,created:row.created,approved:row.approved,version:row.version,brief:row.brief?JSON.parse(row.brief):null,...(includeInvite?{invite:row.invite}:{})}}
export async function projectRoute(req,res,path){
 if(!path.startsWith('/api/'))return false;
 try{
 const method=req.method;
 if(method==='POST'&&req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`){json(res,403,{error:'Request origin is not permitted.'});return true}
 if(method==='POST'&&['/api/register','/api/login'].includes(path)){
  const data=await body(req),email=clean(data.email,254).toLowerCase(),password=typeof data.password==='string'?data.password:'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||password.length>128){json(res,400,{error:'Enter a valid email and a password of 8–128 characters.'});return true}
  if(path==='/api/register'){
   const name=clean(data.name,100);if(!name){json(res,400,{error:'Enter your name.'});return true}
   if(db.prepare('SELECT id FROM developers WHERE email=?').get(email)){json(res,409,{error:'An account already exists for this email.'});return true}
   const salt=token();const result=db.prepare('INSERT INTO developers (name,email,password) VALUES (?,?,?)').run(name,email,`${salt}:${passwordHash(password,salt)}`);setSession(res,result.lastInsertRowid);json(res,201,{name,email});return true;
  }
  const user=db.prepare('SELECT * FROM developers WHERE email=?').get(email);const [salt,expected]=user?user.password.split(':'):[token(),'0'.repeat(128)];const actual=passwordHash(password,salt);if(!timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(expected,'hex'))||!user){json(res,401,{error:'Incorrect email or password.'});return true}setSession(res,user.id);json(res,200,{name:user.name,email:user.email});return true;
 }
 if(method==='POST'&&path==='/api/logout'){const raw=(req.headers.cookie||'').match(/(?:^|;\s*)br_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(raw)db.prepare('DELETE FROM sessions WHERE token=?').run(hashToken(raw));res.setHeader('Set-Cookie',`br_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${cookieSecurity}`);json(res,200,{ok:true});return true}
 const match=path.match(/^\/api\/invite\/([a-f0-9]{64})(\/approve)?$/);
 if(match){const row=db.prepare('SELECT * FROM projects WHERE invite=?').get(match[1]);if(!row){json(res,404,{error:'This invitation link is invalid.'});return true}if(method==='GET'&&!match[2]){json(res,200,projectData(row));return true}if(method==='POST'&&match[2]){const data=await body(req);if(!Number.isInteger(data.version)||data.version<0){json(res,400,{error:'Invalid brief version.'});return true}let brief;try{brief=validateBrief(data.description,data.answers,data.questions,data.assessmentComplete,data.assessmentMode,data.businessDetails)}catch(error){json(res,400,{error:error.message});return true}const updated=db.prepare('UPDATE projects SET brief=?,approved=?,version=version+1 WHERE id=? AND version=?').run(JSON.stringify(brief),Date.now(),row.id,data.version);if(!updated.changes){if(!db.prepare('SELECT id FROM projects WHERE id=?').get(row.id)){json(res,404,{error:'This invitation link is invalid.'});return true}json(res,409,{error:'A newer brief has been approved. Refresh to review the latest version.'});return true}json(res,200,projectData(db.prepare('SELECT * FROM projects WHERE id=?').get(row.id)));return true}}
 const user=session(req);if(!user){json(res,401,{error:'Sign in as a developer to continue.'});return true}
 const deletion=path.match(/^\/api\/projects\/([a-f0-9]{32})\/delete$/);
 if(method==='POST'&&deletion){
  const result=db.prepare('DELETE FROM projects WHERE id=? AND developer=?').run(deletion[1],user.id);
  if(!result.changes){json(res,404,{error:'Project not found.'});return true}
  json(res,200,{ok:true});return true;
 }
 if(method==='GET'&&path==='/api/me'){json(res,200,user);return true}
 if(method==='GET'&&path==='/api/projects'){const rows=db.prepare('SELECT * FROM projects WHERE developer=? ORDER BY created DESC').all(user.id);json(res,200,{projects:rows.map(row=>projectData(row,true))});return true}
 if(method==='POST'&&path==='/api/projects'){const data=await body(req),title=clean(data.title,120),client=clean(data.client,120);if(!title||!client){json(res,400,{error:'Enter a project name and client name.'});return true}const id=randomBytes(16).toString('hex');db.prepare('INSERT INTO projects (id,developer,title,client,invite,created) VALUES (?,?,?,?,?,?)').run(id,user.id,title,client,token(),Date.now());json(res,201,projectData(db.prepare('SELECT * FROM projects WHERE id=?').get(id),true));return true}
 json(res,404,{error:'Not found'});return true;
 }catch(error){if(error instanceof SyntaxError||['Request too large.','Invalid request.'].includes(error.message))json(res,400,{error:'Invalid or oversized request.'});else{console.error(error.message);json(res,500,{error:'Could not complete the request.'})}return true}
}

