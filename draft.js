import {conflictFor,descriptionCoversQuestion,dependentQuestions,localPlan,mergeQuestionPlans,questions,requirementsChecklist,statedRequirements,validateQuestionPlan} from './decisions.js';
import {briefSections,businessDetailRows} from './report.js';

export const draftSectionLabels={
  confirmed:'Confirmed requirements',
  unclear:'Unclear wording & requirements',
  missing:'Missing decisions',
  deliverables:'Deliverables checklist',
  questions:'Questions to ask the client'
};

// Match only broad topics when filling gaps in an AI-generated question plan.
function topic(question){
  const content=question.label+' '+question.question;
  const topics=[
    ['confirmation',/\b(?:confirmation|confirm|reserve|reservation|approve|approval|double.booking)\b/i],
    ['payment',/\b(?:payment|payments|pay|deposit|checkout)\b/i],
    ['channel',/\b(?:ordering channel|booking channel|order method|booking flow|ordering method|customer action|how.*(?:order|book|request|contact))\b/i],
    ['details',/\b(?:customer details|booking details|required fields|information.*(?:provide|submit)|fields.*(?:request|form|booking))\b/i],
    ['pages',/\b(?:website structure|page structure|page count|how many pages|which pages|website sections)\b/i],
    ['content',/\b(?:content ownership|content readiness|who.*(?:provide|supply).*(?:content|photos|images|copy))\b/i],
    ['design',/\b(?:design|look and feel|visual style|visual preference|color palette)\b/i],
    ['deadline',/\b(?:deadline|launch|go.live|timeline|timeframe)\b/i],
    ['business_activity',/\b(?:business activity|business type|industry|what.*business.*do)\b/i],
    ['visitor_goal',/\b(?:visitor goal|primary purpose|main purpose|most important thing.*visitor)\b/i]
  ];
  if(topics.some(([key])=>key===question.id))return question.id;
  return topics.find(([,pattern])=>pattern.test(content))?.[0]||question.id;
}

const specificTiming=/\b(?:ASAP|urgent|soon|quickly|as soon as possible)\b/i;
const vagueDesign=/\b(?:modern|nice|beautiful|professional|clean|simple|good|user-friendly)\b/i;
const tentative=/\b(?:might|maybe|perhaps|possibly|probably|not sure|undecided|not decided|tbd|tbc|may(?=\s+(?!only\b)[a-z]))\b/i;
const paymentTerms=/\b(?:pay|payment|payments|deposit|checkout)\b/i;

function sourceClauses(description){
  return description.split(/(?<=[.!?;])\s+|\n+|\s+(?:and|but)\s+(?=(?:(?:they|we|customers|visitors|I)\s+)?(?:may|might|maybe|perhaps|possibly|probably)\b)/i).map(value=>value.trim()).filter(Boolean);
}

function tentativePayment(description){
  return sourceClauses(description).find(value=>tentative.test(value)&&paymentTerms.test(value));
}

export function draftQuestionPlan(description,aiQuestions=null,complete=false){
  const local=localPlan(description);
  let plan=aiQuestions===null?local:validateQuestionPlan(aiQuestions,{allowEmpty:true,max:8});
  plan=plan.filter(question=>!descriptionCoversQuestion(description,question));
  const essential=new Set(['business_activity','visitor_goal','channel','details','confirmation','payment','pages','content','design','deadline']);
  // A local guide supplies major missing topics, while AI questions keep priority.
  if(aiQuestions!==null&&!complete){
    for(const question of local){
      if(essential.has(topic(question))&&!plan.some(existing=>topic(existing)===topic(question))){
        plan=mergeQuestionPlans(plan,[question]);
      }
    }
  }
  // An ambiguous launch date or visual adjective is evidence even in a short request.
  const baseline=questions(false);
  for(const [id,pattern] of [['design',vagueDesign],['deadline',specificTiming]]){
    const question=baseline.find(item=>item.id===id);
    if(pattern.test(description)&&!descriptionCoversQuestion(description,question)&&!plan.some(item=>topic(item)===id)){
      plan=mergeQuestionPlans(plan,[{...question,clarity:'unclear'}]);
    }
  }
  const result=mergeQuestionPlans(plan,dependentQuestions(description,{},plan))
    .filter(question=>!descriptionCoversQuestion(description,question));
  if(tentativePayment(description)&&!result.some(question=>topic(question)==='payment')){
    result.push({...baseline.find(question=>question.id==='payment'),clarity:'unclear'});
  }
  return result;
}

function evidenceFor(question,description){
  const kind=topic(question);
  if(kind==='payment'){
    if(/\b(?:gateway|provider|service|processor)\b/i.test(question.label))return null;
    return tentativePayment(description)||null;
  }
  if(kind==='design')return description.match(vagueDesign)?.[0]||null;
  if(kind==='deadline')return description.match(specificTiming)?.[0]||null;
  const patterns={
    channel:/\b(?:order|orders|ordering|book|booking|appointments?|reserve|reservations?|request|requests|enquiry|inquiry)\b/i,
    confirmation:/\b(?:confirm|confirmation|reserve|reservation|approve|approval)\b/i
  };
  const pattern=patterns[kind];
  if(pattern){
    const clause=description.split(/(?<=[.!?;])\s+|\n+/).find(text=>pattern.test(text)&&!/\b(?:no|without|don't|do not)\s+(?:\w+\s+){0,3}(?:order|book|reserve|payment|checkout)\b/i.test(text));
    if(clause)return clause.trim();
  }
  const tentative=description.split(/(?<=[.!?;])\s+|\n+/).find(text=>/\b(?:maybe|possibly|perhaps|not sure|undecided|tbd|somehow|not decided)\b/i.test(text)&&text.toLowerCase().includes(question.label.toLowerCase()));
  return tentative?.trim()||null;
}

const unique=values=>[...new Set(values.filter(Boolean))];
const labelDetail=item=>item.detail?`${item.label} — ${item.detail}`:item.label;

export function createDraft(description,plan,answers={},businessDetails={},approved=false){
  const groups=requirementsChecklist(description,plan,answers);
  const missing=[];
  const unclear=[];
  const questions=[];
  for(const question of plan){
    const item=groups.unclear.find(row=>row.id===question.id)||groups.missing.find(row=>row.id===question.id);
    if(!item)continue;
    questions.push(question.question);
    const evidence=evidenceFor(question,description);
    if(groups.unclear.includes(item)||evidence){
      const reply=Object.hasOwn(answers,question.id)?answers[question.id]:null;
      const phrase=reply||evidence;
      unclear.push(phrase?`“${phrase}” — ${question.label}: ${question.question}`:`${question.label} — ${question.question}`);
    }else{
      missing.push(`${question.label} — ${question.context}`);
    }
  }
  const {confirmed}=briefSections(description,answers,plan);
  let fromDescription=groups.confirmed.filter(item=>item.source==='description').map(item=>item.label);
  if(!approved&&!Object.keys(answers).length){
    const clauses=sourceClauses(description);
    fromDescription=clauses.filter(clause=>!tentative.test(clause)).flatMap(clause=>{
      const stated=statedRequirements(clause);
      if(stated.length)return stated;
      if(/^(?:build|create|display|send|export|import|show|allow|enable|support|track|record)\s+\S+/i.test(clause)&&!vagueDesign.test(clause)&&!specificTiming.test(clause))return [clause];
      return [];
    });
    for(const clause of clauses.filter(clause=>tentative.test(clause))){
      if(unclear.some(item=>item.includes(clause)))continue;
      unclear.push(`“${clause}” — This has been suggested and needs confirmation.`);
      questions.push(`Should the following be included in the agreed scope? “${clause}”`);
    }
    const disputed=new Set();
    fromDescription.forEach((item,index)=>{
      const previous=Object.fromEntries(fromDescription.slice(0,index).map((text,i)=>['source_'+i,text]));
      const conflict=conflictFor(previous,'source_'+index,item);
      if(!conflict)return;
      disputed.add(item);
      disputed.add(conflict.previous);
      unclear.push(`“${conflict.previous}” and “${item}” describe conflicting rules.`);
      questions.push(`Which rule should the developer follow: “${conflict.previous}” or “${item}”?`);
    });
    fromDescription=fromDescription.filter(item=>!disputed.has(item));
    if(!fromDescription.length&&/\b(?:need|want|build|create|like)\s+(?:a |an )?(?:[\w-]+ ){0,3}(?:website|web app|site)\b/i.test(description)&&!tentative.test(description)&&!disputed.size)fromDescription=['Website requested.'];
  }
  const decisions=groups.confirmed.filter(item=>item.source==='question').map(labelDetail);
  const business=businessDetailRows(businessDetails).map(row=>`${row.label} — ${row.value}`);
  return {
    original:description,approved,
    confirmed:unique([...fromDescription,...decisions,...business]),
    unclear:unique(unclear),
    missing:unique(missing),
    deliverables:unique([...fromDescription,...confirmed.map(item=>item.behavior)]).map(text=>({text,done:false})),
    questions:unique(questions)
  };
}

export const draftEmptyMessages={
  confirmed:'No requirements are clear enough to confirm yet.',
  unclear:'No unclear wording identified.',
  missing:'No missing decisions identified.',
  deliverables:'Clarify the project before committing deliverables.',
  questions:'No additional client questions identified.'
};

export function formatDraft(draft){
  const sections=Object.entries(draftSectionLabels).map(([key,label])=>{
    const rows=draft[key].map(item=>key==='deliverables'?`- [${item.done?'x':' '}] ${item.text}`:`- ${item}`);
    return `${label}\n${rows.length?rows.join('\n'):draftEmptyMessages[key]}`;
  });
  return [draft.approved?'BriefReady — Client-approved project brief':'BriefReady — Draft project brief',
    'Original request\n'+draft.original.split(/\r?\n/).map(line=>'> '+line).join('\n'),
    ...sections, ...(draft.summary?['Project summary\n'+draft.summary]:[]),
    ...(draft.tests?.length?['Acceptance checks\n'+draft.tests.map(check=>'- '+check).join('\n')]:[])
  ].join('\n\n');
}

export async function copyProjectBrief(button,description,plan,answers,businessDetails,approved){
  const draft=createDraft(description,plan,answers,businessDetails,approved);
  const {summary,tests}=briefSections(description,answers,plan);
  try{
    await copyDraft({...draft,summary,tests});
    button.textContent='Copied ✓';
  }catch{
    button.textContent='Clipboard unavailable';
  }
}

export async function copyDraft(draft){
  const text=formatDraft(draft);
  try{
    await navigator.clipboard.writeText(text);
  }catch{
    const field=document.createElement('textarea');
    field.value=text;
    field.setAttribute('readonly','');
    field.style.cssText='position:fixed;top:-1000px;left:0;';
    document.body.append(field);
    field.select();
    const copied=document.execCommand('copy');
    field.remove();
    if(!copied)throw Error('Clipboard access is unavailable.');
  }
}
