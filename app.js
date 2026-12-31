import {copyProjectBrief} from './draft.js';
import {downloadBriefPdf} from './pdf.js';
import {reveal,pulse} from './motion.js';
import {getDemoProject,approveDemoProject} from './demo.js';
import {buildReport,reportPreview} from './report.js';
import {EXAMPLE,questions,questionsForBrief,localPlan,mergeQuestionPlans,dependentQuestions,applyAdaptiveDecision,conflictFor,resolveConflict,validateBrief,requestObservations,validateQuestionPlan,isConfirmedAnswer,unresolvedConflict,descriptionCoversQuestion,reviseQuestionPlan,questionIsObsolete,missingBusinessDetails,businessDetailFields,requirementsChecklist} from './decisions.js';

const $=id=>document.getElementById(id);
const html=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const params=new URLSearchParams(location.search);
const inviteToken=params.get('invite'),demoProjectId=params.get('demoProject');
let inviteProject=null;
let stage='describe',description='',plan=[],answers={},businessDetails={},assessmentComplete=false,assessmentMode='incomplete';
let active='',selected='',custom=false,approved=false,conflict=null,alternatives=[];
let token=0,loading=false,submitting=false,aiAvailable=null,notice='',planningNotice='',submissionError='';
let lastView='',lastCount=-1;
const confirmedCount=()=>plan.filter(q=>isConfirmedAnswer(answers[q.id])).length;
const currentQuestion=()=>plan.find(q=>q.id===active);
const header=(sub,tag)=>`<div class="panel-head"><div class="assistant-label"><div class="avatar">✦</div><div><h2>BriefReady Assistant</h2><p>${sub}</p></div></div><span class="panel-tag">${tag}</span></div>`;
const footer=()=>`<div class="panel-foot"><span>◈ &nbsp; Your unapproved draft stays in this browser session.</span><span>Questions adapt to your project.</span></div>`;
function currentIndex(){return plan.findIndex(q=>q.id===active)}
function invalidateApproval(){approved=false;assessmentComplete=false;assessmentMode='incomplete';submissionError='';}
function renderChecklist(){
  const checklist=$('checklist');
  if(!description.trim()){
    checklist.innerHTML='<p class="tiny muted checklist-empty">Your requirements checklist will appear after you describe the project.</p>';
    return;
  }
  const groups=requirementsChecklist(description,plan,answers,conflict?.id);
  if(assessmentComplete){
    for(const field of businessDetailFields){
      const value=businessDetails[field.id];
      if(typeof value==='string'&&value.trim())groups.confirmed.push({id:field.id,label:field.label,detail:value,source:'business'});
    }
    if(!approved)for(const field of missingBusinessDetails(description,answers,plan))if(!businessDetails[field.id]?.trim())groups.missing.push({id:field.id,label:field.label,detail:'Optional business information',source:'business'});
  }
  const titles={missing:'Missing Information',unclear:'Unclear Requirements',confirmed:'Confirmed Requirements'};
  const empty={missing:'No missing items',unclear:'No unclear items',confirmed:'No confirmed requirements yet'};
  const row=(item,kind)=>{
    const completed=kind==='confirmed',current=item.source==='question'&&stage==='decide'&&active===item.id;
    const disabled=stage==='planning'||stage==='describe'||submitting;
    const label=html(item.label);
    const content=`<span class="requirement-label">${label}</span>${item.detail?`<small>${html(item.detail)}</small>`:''}${item.source==='description'?'<small class="requirement-source">From description</small>':''}`;
    return `<li class="requirement-row ${completed?'is-confirmed':''} ${current?'is-current':''}"><input class="requirement-checkbox" type="checkbox" ${completed?'checked':''} disabled tabindex="-1" aria-label="${label} ${completed?'confirmed':'not confirmed'}">${item.source==='question'?`<button type="button" class="requirement-link" data-edit="${html(item.id)}" ${disabled?'disabled':''} ${current?'aria-current="step"':''}>${content}</button>`:item.source==='business'&&stage==='review'&&!approved?`<button type="button" class="requirement-link" data-business-target="${html(item.id)}" ${disabled?'disabled':''}>${content}</button>`:`<div class="requirement-static">${content}</div>`}</li>`;
  };
  checklist.innerHTML=Object.entries(groups).map(([kind,items])=>`<section class="requirement-group requirement-${kind}" aria-labelledby="requirement-${kind}-heading"><div class="requirement-group-head"><h3 id="requirement-${kind}-heading">${titles[kind]}</h3><span class="requirement-count" aria-label="${items.length} items">${items.length}</span></div>${items.length?`<ul class="requirement-list">${items.map(item=>row(item,kind)).join('')}</ul>`:`<p class="requirement-empty">${stage==='planning'&&kind!=='confirmed'?'Analyzing your project…':empty[kind]}</p>`}</section>`).join('');
  checklist.querySelectorAll('[data-edit]').forEach(button=>button.onclick=()=>edit(button.dataset.edit));
  checklist.querySelectorAll('[data-business-target]').forEach(button=>button.onclick=()=>$(`business-${button.dataset.businessTarget}`)?.focus());
}
function render(){
  const view=stage==='decide'?`${stage}-${active}-${Boolean(conflict)}`:stage;
  const changed=view!==lastView,count=confirmedCount();
  $('count').textContent=plan.length?`${count} of ${plan.length}`:assessmentComplete?'✓':'0';
  $('count').nextElementSibling.textContent=!plan.length&&assessmentComplete?'No questions needed':'questions confirmed';
  $('progress').style.width=`${plan.length?count/plan.length*100:assessmentComplete?100:0}%`;
  $('reset').disabled=stage==='planning'||stage==='unavailable'||submitting;
  renderChecklist();
  const step=stage==='planning'?'decide':stage;
  ['describe','decide','review'].forEach((name,index)=>$(`step${index+1}`).className=`step ${step===name?'active':['describe','decide','review'].indexOf(step)>index?'done':''}`);
  const panel=$('main-panel');
  if(stage==='describe')renderDescribe(panel);
  if(stage==='planning')renderPlanning(panel);
  if(stage==='decide')renderQuestion(panel);
  if(stage==='review')renderReview(panel);
  if(changed){const container=panel.querySelector('.panel-body');if(container)reveal(container.querySelectorAll('.welcome > *, .question > h2, .question > p, .choice, .review-body > h2, .review-row'),{step:40,duration:300});lastView=view}
  if(lastCount>=0&&lastCount!==count)pulse($('count'));lastCount=count;
}
function renderDescribe(panel){
  panel.innerHTML=header('Tell us about your project','DESCRIBE')+`<div class="panel-body"><div class="welcome"><div class="feature-icon">✎</div><h2>Let’s turn your idea into a clear project brief.</h2><p>Your developer has invited you to describe what your website should accomplish. BriefReady will examine your request, ask relevant clarification questions, and record the decisions you confirm.</p><div class="client-explain"><strong>How it works</strong><ol><li>Describe your project, the people who will use it, and the features you imagine.</li><li>Answer tailored questions. Select an option, request more options, or write your own answer.</li><li>Review and approve the resulting scope. Your developer receives the confirmed requirements and anything that still needs discussion.</li></ol></div><form id="start-form"><div class="fieldtop"><label for="description">Describe your website</label><span>In your own words</span></div><textarea id="description" placeholder="What is your business, who is the website for, and what should visitors be able to do?" required maxlength="4000">${html(description)}</textarea><p class="tiny muted ai-disclosure">BriefReady uses Gemini to tailor questions to your description and replies. Please leave out private or sensitive information. Local guidance is available if AI is busy.</p><div class="actions"><span class="muted tiny">No technical knowledge needed.</span><button class="primary" type="submit">Start clarification <span>→</span></button></div></form>${demoProjectId?'<div class="example"><span class="example-icon">▤</span><div><strong>Try a sample request</strong><small>A bakery website with cake orders.</small></div><button id="sample">Use example ↗</button></div>':''}</div></div>`+footer();
  $('sample')?.addEventListener('click',()=>{$('description').value=EXAMPLE;$('description').focus()});
  $('start-form').onsubmit=async event=>{event.preventDefault();const next=$('description').value.trim();if(!next)return;if(description&&description!==next&&Object.keys(answers).length&&!confirm('Changing the original request clears its existing decisions. Continue?'))return;if(description!==next||!plan.length){description=next;answers={};businessDetails={};plan=[];invalidateApproval();await planQuestions('initial')}else resumeQuestions()};
}
function renderPlanning(panel){panel.innerHTML=header('Tailoring your clarification','ANALYZING')+`<div class="panel-body"><div class="welcome planning-state"><div class="planning-spinner" aria-hidden="true"></div><h2>${plan.length?'Checking for remaining decisions':'Understanding your project'}</h2><p>${plan.length?'BriefReady is checking your replies for details the developer still needs.':'BriefReady is selecting questions that matter to your specific website.'}</p><p class="muted tiny">If Gemini is unavailable, project-specific local guidance will continue.</p></div></div>`+footer()}
async function planQuestions(phase,retry=false,revision=null){
  const existingConflict=unresolvedConflict(answers);
  if(existingConflict){edit(existingConflict.id);conflict=existingConflict;render();return}
  const request=++token;stage='planning';render();
  let incoming=[],finished=false,usedAI=false;
  try{
    if(aiAvailable===false)throw Error('Local guidance is active.');
    const response=await fetch('/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({description,phase,answers,questions:plan.map(({id,label,question})=>({id,label,question})),...(revision?{revision}:{})}),signal:AbortSignal.timeout(17000)});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Could not analyze the project.');
    incoming=validateQuestionPlan(result.questions,{allowEmpty:true,max:8});finished=Boolean(result.complete);usedAI=true;
    planningNotice='';
  }catch(error){
    if(request!==token)return;
    incoming=phase==='initial'?localPlan(description,answers):dependentQuestions(description,answers,plan);
    finished=incoming.length===0;planningNotice='Using project-specific local guidance. Your developer can review any remaining uncertainties.';
  }
  if(request!==token)return;
  // A Gemini conflict question identifies existing replies that need to be
  // reconciled. Reopen one of those decisions rather than recording a third
  // answer alongside the incompatible pair.
  const aiConflict=incoming.find(q=>/(?:^|_)conflict_resolution$/.test(q.id)&&q.dependsOn?.filter(id=>isConfirmedAnswer(answers[id])&&plan.some(item=>item.id===id)).length===2);
  if(aiConflict){
    const [previousId,id]=aiConflict.dependsOn.filter(key=>isConfirmedAnswer(answers[key])&&plan.some(item=>item.id===key));
    const previous=answers[previousId],value=answers[id];
    answers=applyAdaptiveDecision(answers,plan,id,null);delete answers[id];
    invalidateApproval();edit(id);conflict={id,value,previousId,previous,replacement:null,reason:aiConflict.context};render();return;
  }
  incoming=incoming.filter(q=>!questionIsObsolete(q,answers)&&(!descriptionCoversQuestion(description,q)||revision?.invalidated.some(item=>item.id===q.id)));
  if(phase==='initial'&&!incoming.length&&!finished)incoming=localPlan(description,answers);
  const before=plan.length;plan=mergeQuestionPlans(plan,incoming);
  // A selected ordering channel needs a follow-up for its required customer information.
  plan=mergeQuestionPlans(plan,dependentQuestions(description,answers,plan).filter(q=>!questionIsObsolete(q,answers)));
  const next=plan.find(q=>!Object.hasOwn(answers,q.id));
  if(next){assessmentComplete=false;edit(next.id);return}
  if(usedAI&&!finished&&plan.length===before&&!retry){await planQuestions('refine',true,revision);return}
  assessmentComplete=true;assessmentMode=usedAI&&finished?'ai':'local';
  if(assessmentMode==='local')planningNotice='Local clarity checks are complete. AI could not finish a distinct review; you can retry the AI check or share the remaining uncertainties with your developer.';
  stage='review';render();
}
function edit(id){if(submitting||!plan.some(q=>q.id===id))return;token++;active=id;stage='decide';selected=answers[id]||'';custom=Boolean(selected&&!currentQuestion().choices.some(c=>c.answer===selected));alternatives=[];notice='';loading=false;conflict=null;submissionError='';render()}
function resumeQuestions(){const next=plan.find(q=>!Object.hasOwn(answers,q.id));if(next)edit(next.id);else if(assessmentComplete){stage='review';render()}else planQuestions('refine')}
function advance(){token++;loading=false;const index=currentIndex();const next=[...plan.slice(index+1),...plan.slice(0,index)].find(q=>!Object.hasOwn(answers,q.id));if(next)edit(next.id);else if(assessmentComplete){stage='review';render()}else planQuestions('refine')}
function refreshDependentQuestion(id,oldValue,newValue){if(id==='channel'&&oldValue!==newValue){const index=plan.findIndex(q=>q.id==='details');if(index>=0){const previous=questions(/bakery|cake/i.test(description),oldValue).find(q=>q.id==='details');if(oldValue!==undefined||plan[index].question===previous.question){const updated=questions(/bakery|cake/i.test(description),answers.channel).find(q=>q.id==='details');plan[index]={...updated,dependsOn:['channel']}}}plan=mergeQuestionPlans(plan,dependentQuestions(description,answers,plan))}}
function commitAnswer(value){
  const id=active,old=answers[id],hadAnswer=Object.hasOwn(answers,id);
  if(!hadAnswer||old!==value){
    const label=currentQuestion().label;
    answers=applyAdaptiveDecision(answers,plan,id,value);invalidateApproval();
    const revised=reviseQuestionPlan(answers,plan,hadAnswer?[id]:[]);
    plan=revised.plan;answers=revised.answers;
    if(hadAnswer){
      conflict=null;
      const revision={decisionId:id,label,previous:old,value,invalidated:revised.removed.map(({id,label,question})=>({id,label,question}))};
      return planQuestions('refine',false,revision);
    }
    refreshDependentQuestion(id,old,value);
  }
  advance();
}
function accept(value){if(!value||submitting)return;const found=conflictFor(answers,active,value);if(found){token++;loading=false;conflict=found;render();return}commitAnswer(value)}
function acceptConflict(){const old=answers;const resolved=[conflict,...(conflict.additional||[])];answers=resolveConflict(answers,conflict,true);const explicit=[active,...resolved.map(item=>item.previousId)];const revised=reviseQuestionPlan(answers,plan,explicit);plan=revised.plan;answers=revised.answers;refreshDependentQuestion('channel',old.channel,answers.channel);invalidateApproval();conflict=null;advance()}
function requestContext(){const observations=requestObservations(description);return `<details class="request-context"><summary>Original request &amp; clarification notes</summary><p class="description-box">${html(description)}</p><ul>${observations.map(item=>`<li>${item.phrase?`<strong>“${html(item.phrase)}”</strong> · Unclear`:'<strong>Missing</strong>'} · ${html(item.question)}</li>`).join('')||'<li>Only relevant unanswered decisions are asked.</li>'}</ul></details>`}
function renderQuestion(panel){
  const q=currentQuestion(),index=currentIndex();if(!q)return;
  const all=[...q.choices,...alternatives];
  const conflictContent=conflict?`<div class="warning"><h3>These choices conflict</h3>${conflict.reason?`<p>${html(conflict.reason)}</p>`:''}<p>You previously selected <b>${html(conflict.previous)}</b>. Choosing <b>${html(conflict.value)}</b> ${conflict.replacement?'requires changing the earlier decision to '+html(conflict.replacement):'requires revisiting the earlier decision'}.</p>${(conflict.additional||[]).map(item=>`<p>Also, <b>${html(item.previous)}</b> ${item.replacement?'must change to <b>'+html(item.replacement)+'</b>':'must be clarified again'}.</p>`).join('')}</div><div class="choices"><button id="keep" class="choice"><span class="radio"></span><div><strong>${conflict.additional?.length?'Keep earlier decisions':'Keep '+html(conflict.previous)}</strong><small>Return to the question and choose another option.</small></div></button><button id="change" class="choice"><span class="radio"></span><div><strong>Use ${html(conflict.value)}</strong><small>Apply the listed changes and revisit any dependent questions.</small></div></button></div>`:'';
  panel.innerHTML=header('One relevant decision at a time','CLARIFY')+`<div class="panel-body"><div class="question">${requestContext()}<div class="question-meta"><span>QUESTION ${index+1}</span> ${html(q.label)}</div><h2>${html(q.question)}</h2><p>${html(q.context)}</p>${conflict?conflictContent:`<div class="choices">${all.map((choice,j)=>`<button class="choice ${selected===choice.answer&&!custom?'selected':''}" data-choice="${j}" aria-pressed="${selected===choice.answer&&!custom}"><span class="radio"></span><div><strong>${html(choice.answer)}${j>=q.choices.length?' <span class="badge">Additional option</span>':''}</strong><small>${html(choice.tradeoff)}</small></div></button>`).join('')}</div><div class="inline-actions"><button class="text-btn" id="other">＋ Other</button><button class="text-btn" id="skip">I'm not sure</button><button class="text-btn" id="suggest" ${loading?'disabled':''}>✦ ${loading?'Finding more options…':'More options'}</button></div>${custom?`<textarea class="custom" id="custom" placeholder="Type your own answer…" maxlength="1000">${html(selected)}</textarea>`:''}${notice?`<p class="notice" role="status">${html(notice)}</p>`:''}<div class="actions"><button class="quiet" id="back">← Back</button><button class="primary" id="continue" ${selected.trim()?'':'disabled'}>Confirm decision <span>→</span></button></div>`}</div></div>`+footer();
  if(conflict){$('keep').onclick=()=>{conflict=null;selected='';custom=false;render()};$('change').onclick=acceptConflict;return}
  document.querySelectorAll('[data-choice]').forEach(button=>button.onclick=()=>{const choiceIndex=Number(button.dataset.choice);selected=all[choiceIndex].answer;custom=false;render();document.querySelector(`[data-choice="${choiceIndex}"]`)?.focus({preventScroll:true})});
  $('other').onclick=()=>{custom=true;selected='';render();$('custom').focus()};
  if(custom)$('custom').oninput=event=>{selected=event.target.value;$('continue').disabled=!selected.trim()};
  $('continue').onclick=()=>accept(selected.trim());$('skip').onclick=()=>commitAnswer(null);
  $('back').onclick=()=>{if(index===0){token++;loading=false;stage='describe';render()}else edit(plan[index-1].id)};
  $('suggest').onclick=()=>moreOptions(q);
}
async function moreOptions(q){
  if(aiAvailable===false){notice='More options are temporarily unavailable. You can use an existing option or write your own answer.';render();return}
  const request=++token;loading=true;notice='';render();
  try{const response=await fetch('/suggest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({description,answers,question:q.question}),signal:AbortSignal.timeout(17000)});const result=await response.json();if(!response.ok)throw Error(result.error);if(request!==token)return;alternatives=result.choices.filter(c=>!q.choices.some(local=>local.answer.trim().toLowerCase()===c.answer.trim().toLowerCase()));if(selected&&!custom&&![...q.choices,...alternatives].some(c=>c.answer===selected))selected='';notice=alternatives.length?'Choose an additional option if it fits your project.':'No distinct additional options returned.';}catch(error){if(request===token)notice=error.name==='TimeoutError'?'More options timed out. Continue with local choices or write your own answer.':error.message||'More options are temporarily unavailable.';}finally{if(request===token){loading=false;render()}}
}
function renderBusinessDetails(){
  if(!assessmentComplete||approved)return '';
  const fields=missingBusinessDetails(description,answers,plan);
  if(!fields.length)return '';
  return `<section class="business-details"><h3>Additional business information</h3><p>Share any remaining details for your developer. Previously supplied information is already in your brief. All fields are optional.</p><div class="business-fields">${fields.map(field=>`<div class="business-field ${field.type==='textarea'?'wide':''}"><label for="business-${field.id}">${html(field.label)}</label>${field.type==='textarea'?`<textarea id="business-${field.id}" data-business="${field.id}" maxlength="${field.max}" rows="4" placeholder="${html(field.placeholder)}" ${submitting?'disabled':''}>${html(businessDetails[field.id]||'')}</textarea>`:`<input id="business-${field.id}" data-business="${field.id}" type="${field.type}" maxlength="${field.max}" placeholder="${html(field.placeholder)}" value="${html(businessDetails[field.id]||'')}" ${submitting?'disabled':''}>`}</div>`).join('')}</div><p class="tiny muted">Use public business contact details. These details go directly to your developer.</p></section>`;
}
function renderReview(panel){
  const count=confirmedCount(),open=plan.length-count;
  panel.innerHTML=header('Review your requirements','REVIEW')+`<div class="panel-body"><div class="review-body"><h2>Your project brief</h2><p>Review the requirements before sending them to your developer. Edit anything that needs clarification.</p><p class="muted tiny">Original request. Confirmed decisions below reflect any subsequent revisions.</p><div class="description-box">${html(description)}</div>${plan.map(q=>`<div class="review-row"><div><strong>${html(q.label)}</strong><span class="badge ${isConfirmedAnswer(answers[q.id])?'':'open'}">${isConfirmedAnswer(answers[q.id])?'Confirmed':'Open'}</span><p>${html(isConfirmedAnswer(answers[q.id])?answers[q.id]:q.question)}</p>${isConfirmedAnswer(answers[q.id])?'<span class="source">Source: client-confirmed reply</span>':answers[q.id]?`<span class="source">Client reply (undecided): ${html(answers[q.id])}</span>`:''}</div><button class="text-btn" data-review-edit="${html(q.id)}" ${submitting?'disabled':''}>Edit</button></div>`).join('')}${reportPreview(description,answers,plan,approved?businessDetails:{})}${renderBusinessDetails()}<div class="notice">${plan.length?`${count} of ${plan.length} discovered decisions confirmed.`:'No additional clarification questions were needed.'} ${!assessmentComplete?'Continue clarifying before approving.':open?'Open questions will be shared with your developer and may affect the estimate.':assessmentMode==='ai'?'AI clarity review is complete. Your developer can review the agreed scope.':'Local clarity checks are complete. Your developer can review the scope and confirm any remaining dependencies.'}</div>${planningNotice?`<div class="notice">${html(planningNotice)}</div>`:''}${submissionError?`<div class="error" role="alert">${html(submissionError)}</div>`:''}${approved?'<div class="approved">✓ Brief approved. Your developer can now access it.</div>':''}<div class="actions">${!plan.length&&!submitting?'<button class="secondary" id="edit-description">Edit description</button>':''}${assessmentComplete&&assessmentMode==='local'&&!approved?'<button class="secondary" id="retry-plan">Retry AI check</button>':''}${!assessmentComplete?'<button class="primary" id="resume">Continue clarifying →</button>':`<button class="${approved?'secondary':'primary'}" id="approve" ${approved||submitting?'disabled':''}>${submitting?'Approving…':approved?'Approved ✓':open?'Approve with open questions':'Approve brief'}</button>`}<button class="secondary" type="button" id="copy-brief">Copy brief</button><button class="${approved?'primary':'secondary'}" id="pdf" ${approved&&!submitting?'':'disabled'}>Save as PDF ↓</button></div></div></div>`+footer();
  document.querySelectorAll('[data-business]').forEach(field=>field.oninput=()=>{businessDetails[field.dataset.business]=field.value;renderChecklist()});
  $('copy-brief').onclick=event=>copyProjectBrief(event.currentTarget,description,plan,answers,businessDetails,approved);
  document.querySelectorAll('[data-review-edit]').forEach(button=>button.onclick=()=>edit(button.dataset.reviewEdit));$('edit-description')?.addEventListener('click',()=>{stage='describe';render()});$('resume')?.addEventListener('click',resumeQuestions);$('retry-plan')?.addEventListener('click',()=>planQuestions('refine'));$('approve')?.addEventListener('click',approveBrief);$('pdf').onclick=()=>{if(!approved||submitting)return;try{downloadBriefPdf(description,answers,plan,assessmentComplete,assessmentMode,undefined,businessDetails);$('pdf').textContent='Download again ↓'}catch(error){submissionError=error.message||'Could not generate the PDF.';render()}};
}
async function approveBrief(){if(approved||submitting||!assessmentComplete)return;submitting=true;submissionError='';render();try{const brief=validateBrief(description,answers,plan,assessmentComplete,assessmentMode,businessDetails);if(demoProjectId)inviteProject=approveDemoProject(demoProjectId,brief.description,brief.answers,inviteProject.version,brief.questions,brief.assessmentComplete,brief.assessmentMode,brief.businessDetails);else{const response=await fetch(`/api/invite/${inviteToken}/approve`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...brief,version:inviteProject.version})});const result=await response.json();if(!response.ok)throw Error(result.error);inviteProject=result}description=brief.description;answers=brief.answers;plan=brief.questions;businessDetails=brief.businessDetails||{};approved=true;$('print-report').innerHTML=buildReport(description,answers,plan,assessmentComplete,assessmentMode,businessDetails);}catch(error){submissionError=error.message||'Unable to submit the brief.'}finally{submitting=false;render()}}
function unavailable(message){stage='unavailable';$('main-panel').innerHTML=header('Invitation access','CLIENT WORKSPACE')+`<div class="panel-body"><div class="welcome"><div class="feature-icon">◈</div><h2>A project invitation is required.</h2><p>${html(message)}</p><a class="secondary nav-link" href="/">Return to BriefReady</a></div></div>`;$('reset').disabled=true;}
$('reset').onclick=()=>{if(submitting||stage==='planning')return;if(description&&!confirm('Clear the local draft? Your last approved version remains available to the developer.'))return;token++;description='';answers={};businessDetails={};plan=[];active='';approved=false;assessmentComplete=false;assessmentMode='incomplete';conflict=null;submissionError='';planningNotice='';stage='describe';render()};
document.querySelector('.brand').onclick=event=>{if(submitting||(description&&!approved&&!confirm('Leave this draft and return to the homepage?')))event.preventDefault()};
fetch('/status').then(response=>response.json()).then(status=>{aiAvailable=Boolean(status.ai);if(status.ai)$('mode').innerHTML='<i></i> AI available';}).catch(()=>{aiAvailable=false});
async function initialize(){if(!inviteToken&&!demoProjectId){unavailable('Ask your developer to create a project in BriefReady and send you its invitation link.');return}$('reset').disabled=true;try{let project;if(demoProjectId){project=getDemoProject(demoProjectId);if(!project)throw Error('This demo invitation is unavailable in this browser.')}else{const response=await fetch(`/api/invite/${encodeURIComponent(inviteToken)}`);project=await response.json();if(!response.ok)throw Error(project.error)}inviteProject=project;document.querySelector('.eyebrow').innerHTML=`<span class="tiny-square"></span> ${demoProjectId?'CLIENT DEMO':'CLIENT WORKSPACE'}`;document.querySelector('.workspace-head h1').textContent=project.title;document.querySelector('.workspace-head p').textContent=`Welcome, ${project.client}. Your developer has invited you to clarify your website requirements and approve a shared brief.`;if(project.brief){description=project.brief.description;answers=project.brief.answers;businessDetails=project.brief.businessDetails||{};plan=questionsForBrief(description,answers,project.brief.questions);assessmentComplete=project.brief.assessmentComplete??true;assessmentMode=project.brief.assessmentMode??'local';approved=true;stage='review'}render();}catch(error){unavailable(error.message||'This invitation link is unavailable.');}}
initialize();
