import {EXAMPLE} from './decisions.js';
import {createDraft,draftQuestionPlan,draftSectionLabels,draftEmptyMessages,copyDraft,formatDraft} from './draft.js';
import {reveal} from './motion.js';

const $=id=>document.getElementById(id);
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const source=$('request-text'),output=$('draft-output'),form=$('draft-form'),generate=$('generate-draft');
let draft=null,editing=false,edited=false,analyzing=false,mode='';

function updateCount(){
  $('char-count').textContent=`${source.value.length} / 4000`;
}
source.addEventListener('input',updateCount);
$('use-example').onclick=()=>{
  if(analyzing)return;
  source.value=EXAMPLE;
  updateCount();
  source.focus();
};

function rows(key){
  const items=draft[key];
  if(editing){
    const value=items.map(item=>key==='deliverables'?item.text:item).join('\n');
    return `<label class="sr-only" for="edit-${key}">${escape(draftSectionLabels[key])}</label><textarea id="edit-${key}" data-section="${key}" rows="${Math.min(8,Math.max(3,items.length+1))}" placeholder="One item per line">${escape(value)}</textarea>`;
  }
  if(!items.length)return `<p class="draft-section-empty">${draftEmptyMessages[key]}</p>`;
  if(key==='deliverables')return `<ul class="draft-deliverable-list">${items.map((item,index)=>`<li><label><input type="checkbox" data-deliverable="${index}" ${item.done?'checked':''}><span>${escape(item.text)}</span></label></li>`).join('')}</ul>`;
  return `<${key==='questions'?'ol':'ul'} class="draft-item-list">${items.map(item=>`<li>${escape(item)}</li>`).join('')}</${key==='questions'?'ol':'ul'}>`;
}

function renderDraft(){
  if(!draft)return;
  output.innerHTML=`<div class="draft-output-head"><div><h2>Draft project brief</h2><p class="draft-mode">${escape(mode)} · Review before sharing</p></div><div class="draft-actions"><button class="secondary" id="edit-draft" type="button">${editing?'Done editing ✓':'Edit draft ✎'}</button><button class="primary" id="copy-draft" type="button">Copy brief <span>↗</span></button></div></div><div id="copy-feedback" class="draft-copy-feedback" role="status"></div>
  <blockquote class="draft-original"><h3>Original request</h3><p>${escape(draft.original)}</p></blockquote>
  ${editing?'<p class="draft-edit-note">Edit any section directly. Use one line per item. Your original request is preserved as evidence.</p>':''}
  <div class="draft-sections">${Object.entries(draftSectionLabels).map(([key,label])=>`<section class="draft-section draft-${key}" aria-labelledby="draft-heading-${key}"><div class="draft-section-heading"><h3 id="draft-heading-${key}">${escape(label)}</h3><span class="draft-number">${draft[key].length}</span></div>${rows(key)}</section>`).join('')}</div>`;
  $('edit-draft').onclick=()=>{
    editing=!editing;
    renderDraft();
    if(editing)$('edit-confirmed').focus();
    else $('edit-draft').focus();
  };
  $('copy-draft').onclick=async()=>{
    try{
      await copyDraft(draft);
      $('copy-draft').textContent='Copied ✓';
      $('copy-feedback').textContent='Draft copied to clipboard.';
    }catch{
      $('copy-feedback').textContent='Clipboard access was blocked. Select and copy the text below.';
      const field=document.createElement('textarea');
      field.className='draft-copy-fallback';
      field.setAttribute('aria-label','Copyable draft text');
      field.readOnly=true;
      field.value=formatDraft(draft);
      $('copy-feedback').append(field);
      field.focus();
      field.select();
    }
  };
  output.querySelectorAll('[data-section]').forEach(field=>field.oninput=()=>{
    const key=field.dataset.section,items=field.value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
    draft[key]=key==='deliverables'?items.map(text=>({text,done:draft.deliverables.find(item=>item.text===text)?.done||false})):items;
    field.closest('.draft-section').querySelector('.draft-number').textContent=items.length;
    edited=true;
    $('copy-feedback').textContent='';
    $('copy-draft').innerHTML='Copy brief <span>↗</span>';
  });
  output.querySelectorAll('[data-deliverable]').forEach(box=>box.onchange=()=>{
    draft.deliverables[Number(box.dataset.deliverable)].done=box.checked;
    edited=true;
    $('copy-feedback').textContent='';
    $('copy-draft').innerHTML='Copy brief <span>↗</span>';
  });
}

form.onsubmit=async event=>{
  event.preventDefault();
  if(analyzing||!source.value.trim()){
    if(!source.value.trim()){$('draft-input-status').textContent='Enter a project request to generate a draft.';source.focus()}
    return;
  }
  if(edited&&!confirm('Generating a new draft replaces your edits. Continue?'))return;
  const original=source.value,description=original.trim();
  analyzing=true;editing=false;edited=false;
  generate.disabled=true;source.readOnly=true;$('use-example').disabled=true;
  generate.textContent='Analyzing request…';
  $('draft-input-status').textContent='Reviewing project requirements.';
  output.setAttribute('aria-busy','true');
  output.innerHTML='<div class="draft-empty" role="status"><div class="planning-spinner" aria-hidden="true"></div><h2>Analyzing your request</h2><p>Identifying confirmed requirements and decisions to clarify.</p></div>';
  let plan;
  try{
    const response=await fetch('/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({description,phase:'initial',answers:{},questions:[]}),signal:AbortSignal.timeout(17000)});
    const result=await response.json();
    if(!response.ok)throw Error(result.error||'AI guidance unavailable');
    plan=draftQuestionPlan(description,result.questions,Boolean(result.complete));
    mode='AI-assisted draft';
  }catch{
    plan=draftQuestionPlan(description);
    mode='Local guidance';
  }finally{
    analyzing=false;generate.disabled=false;source.readOnly=false;$('use-example').disabled=false;
    generate.innerHTML='Generate draft brief <span>→</span>';
    output.setAttribute('aria-busy','false');
  }
  draft=createDraft(original,plan);
  renderDraft();
  $('draft-input-status').textContent=mode==='Local guidance'?'Draft generated using local guidance.':'Draft generated successfully.';
  reveal(output.querySelectorAll('.draft-original,.draft-section'),{step:45,duration:300});
  if(matchMedia('(max-width: 850px)').matches)output.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
};
