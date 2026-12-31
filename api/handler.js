import {handleRequest} from '../server.js';

export default async function handler(req,res){
  const url=new URL(req.url,'http://localhost');
  const route=req.query?.__br_route||url.searchParams.get('__br_route')||url.pathname;
  if(typeof route!=='string'||!/^\/(?:api\/[a-z0-9_/-]+|plan|suggest|status)$/.test(route)){
    res.writeHead(404,{'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify({error:'Not found'}));
    return;
  }
  return handleRequest(req,res,route);
}
