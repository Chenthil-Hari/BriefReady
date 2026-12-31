export async function readJson(req,max=120000){
  let content;
  if(req.body!==undefined){
    content=typeof req.body==='string'?req.body:Buffer.isBuffer(req.body)?req.body.toString('utf8'):JSON.stringify(req.body);
  }else{
    req.setEncoding('utf8');
    content='';
    for await(const chunk of req){
      content+=chunk;
      if(content.length>max)throw Error('Request too large.');
    }
  }
  if(content.length>max)throw Error('Request too large.');
  const parsed=JSON.parse(content);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Invalid request.');
  return parsed;
}
