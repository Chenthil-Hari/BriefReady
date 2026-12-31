import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {readJson} from './request.js';
import {requestAlternatives,requestPlan,suggestionFailure} from './suggestions.js';
try { process.loadEnvFile(); } catch (error) { if(error.code!=='ENOENT')throw error; }
const {projectRoute} = await import('./projects.js');
const {reserveQuota} = await import('./storage.js');
const root = new URL('./',import.meta.url);
const files = {'/':['home.html','text/html'], '/client':['index.html','text/html'], '/brief-review':['brief-review.html','text/html'], '/brief-review.js':['brief-review.js','text/javascript'], '/draft.js':['draft.js','text/javascript'], '/demo.js':['demo.js','text/javascript'], '/hero.js':['hero.js','text/javascript'], '/motion.js':['motion.js','text/javascript'], '/style.css':['style.css','text/css'], '/app.js':['app.js','text/javascript'], '/decisions.js':['decisions.js','text/javascript'], '/developer':['developer.html','text/html'], '/developer.js':['developer.js','text/javascript'], '/report.js':['report.js','text/javascript'], '/pdf.js':['pdf.js','text/javascript']};
const key=process.env.GEMINI_API_KEY;
const model=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
const publicPreview=process.env.BRIEFREADY_PUBLIC_PREVIEW==='1';
const previewRequests=[];
let previewInFlight=0;
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
async function suggest(req,res,planning=false){
 if(!key)return json(res,503,{error:'Gemini is not configured. You can continue with local choices.'});
 if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`)return json(res,403,{error:'Request origin is not permitted.'});
 let data;try{data=await readJson(req,100000)}catch(error){return json(res,error.message==='Request too large.'?413:400,{error:error.message==='Request too large.'?'Request is too large.':'Invalid request.'})}
 if(!data||typeof data!=='object'||Array.isArray(data)||typeof data.description!=='string'||!data.description.trim()||data.description.length>4000||!data.answers||typeof data.answers!=='object'||Array.isArray(data.answers)||Object.values(data.answers).some(answer=>answer!=null&&(typeof answer!=='string'||answer.length>1000)))return json(res,400,{error:'Invalid project data.'});
 if(planning){if(!['initial','refine'].includes(data.phase)||!Array.isArray(data.questions)||data.questions.length>50||data.questions.some(q=>!q||typeof q.id!=='string'||typeof q.label!=='string'||typeof q.question!=='string'))return json(res,400,{error:'Invalid clarification context.'});}
 else if(typeof data.question!=='string'||!data.question.trim()||data.question.length>500)return json(res,400,{error:'Invalid question.'});
 if(process.env.VERCEL==='1'){
  try{if(!await reserveQuota('ai',40,3600000))return json(res,429,{error:'The shared preview has reached its temporary AI request limit. Continue with local choices or try again later.'})}catch(error){return json(res,503,{error:'AI guidance is temporarily unavailable. Continue with local choices.'})}
 }
 if(publicPreview){
  const now=Date.now();
  while(previewRequests.length&&previewRequests[0]<now-3600000)previewRequests.shift();
  if(previewRequests.length>=40||previewInFlight>=2)return json(res,429,{error:'The shared preview has reached its temporary AI request limit. Continue with local choices or try again later.'});
  previewRequests.push(now);previewInFlight++;
 }
 try{
 const result=planning?await requestPlan(data,{key,model}):{choices:await requestAlternatives(data,{key,model})};
 return json(res,200,result);
 }catch(error){const failure=suggestionFailure(error);return json(res,failure.status,{error:failure.message})}
 finally{if(publicPreview)previewInFlight--}
}
export async function handleRequest(req,res,route){
 const url=new URL(req.url,'http://localhost');
 const path=route||(url.pathname==='/' && url.searchParams.has('invite')?'/client':url.pathname);
 if(await projectRoute(req,res,path))return;
 if(req.method==='POST'&&(path==='/suggest'||path==='/plan'))return suggest(req,res,path==='/plan');
 if(req.method==='GET'&&path==='/status')return json(res,200,{ai:Boolean(key)});
 if(req.method!=='GET'||!Object.hasOwn(files,path))return json(res,404,{error:'Not found'});
 try{
  const [file,type]=files[path];
  const content=await readFile(new URL(file,root));
  res.writeHead(200,{'Content-Type':`${type}; charset=utf-8`});
  res.end(content);
 }catch{return json(res,500,{error:'Unable to load page'})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=http.createServer(handleRequest);
 server.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log(`BriefReady running at http://localhost:${server.address().port}`));
}
