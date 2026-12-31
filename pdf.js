import {briefSections,businessDetailRows} from './report.js';

const width = 595;
const height = 842;
const margin = 48;
const encoder = new TextEncoder();
const green = [0.286, 0.388, 0.31];
const ink = [0.165, 0.224, 0.18];
const muted = [0.36, 0.408, 0.369];
const winAnsi = new Map([[0x20ac,128],[0x201a,130],[0x0192,131],[0x201e,132],[0x2026,133],[0x2020,134],[0x2021,135],[0x02c6,136],[0x2030,137],[0x0160,138],[0x2039,139],[0x0152,140],[0x017d,142],[0x2018,145],[0x2019,146],[0x201c,147],[0x201d,148],[0x2022,149],[0x2013,150],[0x2014,151],[0x02dc,152],[0x2122,153],[0x0161,154],[0x203a,155],[0x0153,156],[0x017e,158],[0x0178,159]]);

function pdfChar(character) {
  const code = character.codePointAt(0);
  return code <= 127 || (code >= 160 && code <= 255) ? code : winAnsi.get(code);
}

function pdfLiteral(text) {
  return [...text].map(character => {
    const code = pdfChar(character);
    if (code == null) throw Error('Text requires extended font rendering.');
    if (code === 40 || code === 41 || code === 92) return '\\' + character;
    return code < 32 || code > 126 ? '\\' + code.toString(8).padStart(3,'0') : character;
  }).join('');
}

function reportBlocks(description, answers,plan,assessmentComplete,assessmentMode,businessDetails) {
  const sections = briefSections(description,answers,plan);
  const blocks = [];
  const add = (text, size=11, bold=false, color=ink, gap=6, group=null) => blocks.push({text,size,bold,color,gap,group});
  const heading = text => add(text,15,true,green,7);
  add('Project brief',26,true,green,7);
  add('Client-approved project requirements',11,false,muted,17);
  heading('Original request');
  add(description,11,false,ink,14);
  const businessRows=businessDetailRows(businessDetails);
  if(businessRows.length){heading('Additional business information');businessRows.forEach(row=>add(`${row.label}: ${row.value}`,11,false,ink,8));}
  heading('Client summary');
  add(sections.summary || 'No decisions have been confirmed yet.',11,false,ink,14);
  heading('Developer checklist');
  if (!sections.confirmed.length&&!sections.sourceRequirements.length) add('No confirmed items yet.');
  sections.sourceRequirements.forEach(requirement=>add(requirement,11,false,ink,8));
  if(sections.sourceRequirements.length)add('Source: original client description.',9,false,muted,11);
  for (const item of sections.confirmed) {
    add(item.label,12,true,ink,4,item.label);
    add(item.behavior,11,false,ink,3,item.label);
    add(`Source reply: ${item.answer}`,9,false,muted,11,item.label);
  }
  heading('Acceptance checks');
  if (!sections.tests.length) add('Additional agreed behavior is needed to define acceptance checks.');
  sections.tests.forEach((text,index)=>add(`${index+1}. ${text}`,11,false,ink,9));
  heading('Open questions & readiness');
  add(`${sections.total?`${sections.confirmed.length} of ${sections.total} decisions answered.`:'No additional clarification questions were required.'} ${!assessmentComplete?'Clarification is still in progress. ':assessmentMode==='ai'?'AI clarity review completed. ':'Local clarity checks completed. '} ${sections.open.length?'Open questions may affect the quote and delivery date.':'Checklist coverage is complete; confirm project-specific dependencies before agreeing a fixed quote.'}`,11,false,ink,9);
  if (!sections.open.length) add(sections.total?`All ${sections.total} questions have an answer.`:'All stated requirements are available in the approved description.');
  sections.open.forEach(item=>{add(`${item.label}: ${item.question}`,11,false,ink,7);if(item.reply)add(`Client reply (undecided): ${item.reply}`,9,false,muted,7);});
  return blocks;
}

function approximateWidth(text, size) {
  return [...text].reduce((total, character) => total + (/[MW@%]/.test(character) ? .95 : /[ilI.,'! |]/.test(character) ? .31 : /[A-Z0-9]/.test(character) ? .7 : .6),0)*size;
}

function wrap(text, maxWidth, measure) {
  const lines = [];
  for (const paragraph of String(text).replace(/\r\n?/g,'\n').split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const combined = line ? `${line} ${word}` : word;
      if (measure(combined) <= maxWidth) { line=combined; continue; }
      if (line) lines.push(line);
      line='';
      if (measure(word) <= maxWidth) { line=word; continue; }
      for (const character of word) {
        if (line && measure(line+character)>maxWidth) {lines.push(line);line='';}
        line+=character;
      }
    }
    lines.push(line);
  }
  return lines;
}

function layout(blocks, measure=approximateWidth) {
  const pages=[[]];
  let top=68;
  function newPage() {pages.push([]);top=68;}
  for (let index=0;index<blocks.length;index++) {
    const block=blocks[index];
    const lineHeight=block.size*1.43;
    const lines=wrap(block.text,width-margin*2,text=>measure(text,block.size,block.bold));
    if(block.group&&blocks[index-1]?.group!==block.group) {
      let groupHeight=0;
      for(let next=index;next<blocks.length&&blocks[next].group===block.group;next++) {
        const item=blocks[next];
        groupHeight+=wrap(item.text,width-margin*2,text=>measure(text,item.size,item.bold)).length*item.size*1.43+item.gap;
      }
      if(groupHeight<=height-128&&top+groupHeight>height-60)newPage();
    }
    if (block.bold && top+lineHeight*2>height-60) newPage();
    for (const line of lines) {
      if (top+lineHeight>height-60) newPage();
      pages.at(-1).push({...block,text:line,x:margin,y:top+block.size});
      top+=lineHeight;
    }
    top+=block.gap;
  }
  return pages.map((lines,index)=>[
    {text:'BRIEFREADY',x:margin,y:36,size:10,bold:true,color:green},
    ...lines,
    {text:`BriefReady project brief  |  ${index+1} / ${pages.length}`,x:margin,y:height-28,size:9,bold:false,color:muted}
  ]);
}

function concat(chunks) {
  const size=chunks.reduce((sum,chunk)=>sum+chunk.length,0);
  const result=new Uint8Array(size);
  let offset=0;
  for (const chunk of chunks) {result.set(chunk,offset);offset+=chunk.length;}
  return result;
}

function streamObject(data, dictionary='') {
  return concat([encoder.encode(`<< /Length ${data.length} ${dictionary} >>\nstream\n`),data,encoder.encode('\nendstream')]);
}

function serialize(objects) {
  const chunks=[encoder.encode('%PDF-1.4\n')];
  const offsets=[0];
  let length=chunks[0].length;
  objects.forEach((object,index)=>{
    const bytes=typeof object==='string'?encoder.encode(object):object;
    const chunk=concat([encoder.encode(`${index+1} 0 obj\n`),bytes,encoder.encode('\nendobj\n')]);
    offsets.push(length);length+=chunk.length;chunks.push(chunk);
  });
  chunks.push(encoder.encode(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(offset=>`${String(offset).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`));
  return concat(chunks);
}

function vectorPdf(pages) {
  const pageIds=pages.map((_,i)=>5+i*2);
  const objects=['<< /Type /Catalog /Pages 2 0 R >>',`<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  pages.forEach((lines,index)=>{
    const content=lines.map(line=>`BT /${line.bold?'F2':'F1'} ${line.size} Tf ${line.color.join(' ')} rg 1 0 0 1 ${line.x} ${Math.round((height-line.y)*100)/100} Tm (${pdfLiteral(line.text)}) Tj ET`).join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageIds[index]+1} 0 R >>`,streamObject(encoder.encode(content)));
  });
  return serialize(objects);
}

function rasterPdf(pages, canvas, context) {
  const scale=2;
  canvas.width=width*scale;canvas.height=height*scale;
  const pageIds=pages.map((_,i)=>3+i*3);
  const objects=['<< /Type /Catalog /Pages 2 0 R >>',`<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] >>`];
  pages.forEach((lines,index)=>{
    context.setTransform(scale,0,0,scale,0,0);context.fillStyle='#fff';context.fillRect(0,0,width,height);
    for (const line of lines) {
      context.font=`${line.bold?700:400} ${line.size}px Arial, sans-serif`;
      context.fillStyle=`rgb(${line.color.map(value=>Math.round(value*255)).join(',')})`;
      context.fillText(line.text,line.x,line.y);
    }
    const image=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.94).split(',')[1]),character=>character.charCodeAt(0));
    const pageId=pageIds[index];
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Image ${pageId+1} 0 R >> >> /Contents ${pageId+2} 0 R >>`,
      streamObject(image,`/Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`),
      streamObject(encoder.encode(`q ${width} 0 0 ${height} 0 0 cm /Image Do Q`)));
  });
  return serialize(objects);
}

export function createBriefPdf(description, answers,plan,assessmentComplete=true,assessmentMode='local',businessDetails) {
  const blocks=reportBlocks(description,answers,plan,assessmentComplete,assessmentMode,businessDetails);
  const extended=blocks.some(block=>[...block.text].some(character=>pdfChar(character)==null));
  if (extended && typeof document!=='undefined') {
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('2d');
    if (!context) throw Error('Unable to generate the PDF on this browser.');
    const pages=layout(blocks,(text,size,bold)=>{context.font=`${bold?700:400} ${size}px Arial, sans-serif`;return context.measureText(text).width;});
    return rasterPdf(pages,canvas,context);
  }
  return vectorPdf(layout(blocks));
}

export function downloadBriefPdf(description, answers,plan,assessmentComplete=true,assessmentMode='local',filename='BriefReady-project-brief.pdf',businessDetails) {
  const data=createBriefPdf(description,answers,plan,assessmentComplete,assessmentMode,businessDetails);
  const url=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));
  const link=document.createElement('a');
  link.href=url;link.download=filename;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
