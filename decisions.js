export const EXAMPLE = 'I need a modern website for my bakery ASAP. Customers should be able to order cakes.';
const choice = (answer, tradeoff) => ({answer, tradeoff});
export function questions(bakery = true, channel = '') { return [
{id:'pages',label:'Website structure',question:'How many pages should your website have?',context:'Choose the structure that fits what customers need to see.',choices:[choice('One-page website','Everything in a single scrolling page.'),choice('Multi-page website','Separate pages for services, about and contact.')]},
{id:'channel',label:'Ordering channel',question:bakery?'How should customers order a cake?':'How should customers make a request?',context:'Each option affects the amount of work and how you handle requests.',choices:[choice('WhatsApp','Opens a message; your team handles replies and confirmations.'),choice('Website form','Collects customer details on the site; someone must monitor submissions.'),choice('Online checkout','Customers complete a purchase; requires payment setup and order management.')]},
{id:'details',label:'Customer details',question:channelQuestion(channel),context:'Specify the information needed to handle each request.',choices:bakery?(isWebsiteForm(channel)||isOnlineCheckout(channel)?[choice('Cake name, size and contact details','Supports the order and customer follow-up.'),choice('Cake name, quantity and pickup details','Captures the items and fulfilment information.'),choice('Cake name and size','Collects the selected cake and size.')]:[choice('Cake name only','Customers specify the cake.'),choice('Cake name and quantity','Includes the cake and number of items.'),choice('Cake name and size','Includes the selected cake and size.')]):[choice('Name and contact details','Enough to follow up on the request.'),choice('Name, contact details and request details','Captures what the customer wants.')]},
{id:'confirmation',label:'Confirmation rule',question:bakery?'Two customers ask for the last cake. Who gets it?':'Two customers request the same limited slot or item. What happens?',context:'A real-world scenario helps clarify exactly when an order becomes confirmed.',choices:[choice('Staff confirm availability','Both receive a request acknowledgement until staff confirm. Sending a request does not reserve anything.'),choice('First request reserves it','The system must reserve availability immediately and prevent double booking.')]},
{id:'payment',label:'Payment method',question:'When and how should customers pay?',context:'Payment choices affect the ordering workflow and development scope.',choices:[choice('Pay at pickup','Payment is handled in person; no online payment integration.'),choice('Pay online','The site needs a payment integration and payment status handling.'),choice('No payment required','The site is only for enquiries or free requests.')]},
{id:'content',label:'Content ownership',question:'Who will provide the website content?',context:bakery?'Think about cake photos, menu descriptions and prices.':'Think about photos, descriptions and other information.',choices:[choice('Client supplies content','The business provides the copy, images and pricing.'),choice('Developer creates content','Content creation must be included in the scope.'),choice('Shared responsibility','Agree on who supplies each item before work begins.')]},
{id:'deadline',label:'Launch deadline',question:'When does the website need to launch?',context:'A firm date helps the developer plan and estimate the work.',choices:[choice('Within 2 weeks','A short timeline may require a smaller launch scope.'),choice('Within 1 month','Allows time for development and review.'),choice('Flexible deadline','Agree on the schedule with the developer.')]},
{id:'design',label:'Design preference',question:'What look and feel should the website have?',context:'Share the style you prefer or add a reference using Other.',choices:[choice('Clean and minimal','Simple layout, restrained colors and clear typography.'),choice('Warm and friendly','Inviting colors, approachable typography and photography.'),choice('Bold and modern','Strong contrast, large typography and expressive imagery.')]}
] }
export function isChoice(value, choice) {
  return typeof value === 'string' && value.trim().toLowerCase() === choice.toLowerCase();
}

export function isConfirmedAnswer(value) {
  if(typeof value!=='string'||!value.trim())return false;
  const reply=value.trim().replace(/’/g,"'");
  if(/^(?:(?:i|we) (?:have|want|need) )?(?:some|a few|something|anything|yes|no|okay|ok|depends|later|normal|basic|standard|whatever|no preference|idk)[.!?]*$/i.test(reply))return false;
  return !/\b(?:not sure|unsure|(?:do not|don't) know|undecided|not decided|to be (?:decided|confirmed)|tbd|tbc|maybe|possibly|haven't decided|decide later|need to check|not clear yet|will supply a description before development)\b/i.test(reply);
}

// A statement supplied by the client provides evidence of the requested scope.
// Uncertain descriptions are left for clarification instead of becoming decisions.
export function statedRequirements(description){
  if(!description?.trim()||vagueDescription(description))return [];
  const statements=description.split(/(?<=[.!?;])\s+|\n+/).map(text=>text.trim()).filter(Boolean);
  const result=[];
  for(const statement of statements){
    const vagueStyle=/\b(?:modern|nice|beautiful|professional|simple|good|clean|user-friendly)\b/i.test(statement)&&!/\b(?:white|blue|green|black|ivory|sage|red|purple|orange|teal|navy|palette|reference|brand colors)\b/i.test(statement);
    const vagueTiming=/\b(?:ASAP|soon|quickly|urgent|as soon as possible)\b/i.test(statement)&&!/\b(?:within|by)\s+(?:\d+|one|two|three|four|five|six|seven|eight)\b/i.test(statement);
    if(!isConfirmedAnswer(statement)||vagueStyle||vagueTiming){
      const business=statement.match(/\b(?:for|about)\s+(?:my|our)\s+(?:bakery|shop|store|restaurant|clinic|studio|salon|portfolio|gym|club|company|organization|school)\b/i);
      if(business&&!/\b(?:maybe|possibly|not sure)\b/i.test(business[0]))result.push(`Website ${business[0]}`);
      continue;
    }
    if(!vagueDescription(statement)&&/\b(?:website|site|business|shop|customers?|visitors?|students?|members?|staff|admin|pages?|sections?|order|orders|book|booking|classes?|payments?|pay|accounts?|contact|address|phone|email|photos?|logo|content|launch|delivery|pickup|service|schedule|reports?|design|style|notifications?|gallery|products?|forms?|online|no|without)\b/i.test(statement))result.push(statement);
  }
  return [...new Set(result)];
}

function unclearQuestion(q,description,answers){
  if(q.clarity==='unclear'||/_clarify$/.test(q.id)||q.dependsOn?.some(id=>Object.hasOwn(answers,id)&&!isConfirmedAnswer(answers[id])))return true;
  const topic=`${q.label} ${q.question}`;
  if(/\b(?:design|look and feel|visual style|aesthetic)\b/i.test(topic)&&/\b(?:modern|nice|beautiful|professional|simple|clean|user-friendly)\b/i.test(description))return true;
  if(/\b(?:deadline|timeline|launch|timing)\b/i.test(topic)&&/\b(?:ASAP|soon|quickly|urgent|as soon as possible)\b/i.test(description))return true;
  const tentative=description.split(/(?<=[.!?;])\s+|\n+/).filter(text=>!isConfirmedAnswer(text)).join(' ');
  if(tentative){
    const terms=topic.toLowerCase().match(/\b[A-Za-z]{4,}\b/g)||[];
    if(terms.some(word=>!['what','which','should','would','your','need','website','could','want','about','will','they','have','customer','customers','project'].includes(word)&&new RegExp(`\\b${word}\\w*\\b`,'i').test(tentative)))return true;
  }
  return false;
}

export function requirementsChecklist(description,plan=[],answers={},conflictId=null){
  const groups={missing:[],unclear:[],confirmed:[]};
  for(const q of plan){
    const hasReply=Object.hasOwn(answers,q.id),reply=answers[q.id];
    const kind=q.id===conflictId?'unclear':isConfirmedAnswer(reply)?'confirmed':hasReply||unclearQuestion(q,description,answers)?'unclear':'missing';
    groups[kind].push({id:q.id,label:q.label,detail:kind==='confirmed'?reply:hasReply?(reply||'Still undecided'):q.question,source:'question'});
  }
  for(const statement of statedRequirements(description)){
    const revisedDelivery=pickupOnly(answers)&&includesPositiveChoice(statement,/\b(?:delivery|shipping|deliveries)\b/i);
    const revisedPages=/\b(?:one|single)[ -]page\b/i.test(answerFor(answers,pageIds))&&/\b(?:multi|multiple)[ -]page\b/i.test(statement);
    const contradicted=Object.entries(answers).some(([id,reply])=>isConfirmedAnswer(reply)&&incompatibleEffects(statement,reply,'original',id));
    if(!revisedDelivery&&!revisedPages&&!contradicted)groups.confirmed.push({label:statement,source:'description'});
  }
  return groups;
}

function vagueDescription(description){
  return /^(?:i|we)\s+(?:need|want|would like|am looking for|are looking for)\s+(?:a\s+)?(?:nice\s+|good\s+|modern\s+|professional\s+|simple\s+|basic\s+|new\s+|beautiful\s+)*(?:website|site|web app)(?:\s+for\s+(?:my|our|the|a)\s+(?:business|company|project|brand|organization))?[.!?\s]*$/i.test(description.trim())||/^(?:website|site|web app|business website|company website)[.!?\s]*$/i.test(description.trim());
}

const businessQuestion={id:'business_activity',label:'Business activity',question:'What does your business or organization do?',context:'Tell us what visitors should be able to learn or do. You can describe your specific business using Other.',choices:[choice('We offer services','Describe the services and who needs them.'),choice('We sell products','Clarify the products and whether orders happen online.'),choice('We run an organization or community','Clarify membership, information or activities.')],dependsOn:[]};
const purposeQuestion={id:'visitor_goal',label:'Visitor goal',question:'What is the most important thing visitors should be able to do?',context:'This determines the core website requirements.',choices:[choice('Learn about the business and contact us','An informational website with contact details.'),choice('Request or book a service','Clarify requests and scheduling.'),choice('Browse products and place orders','Clarify ordering and payment requirements.'),choice('Access information or member resources','Clarify who needs access and what is available.')],dependsOn:['business_activity']};

// Each unresolved foundational decision gets one practical, narrower prompt.
// Keep the original reply intact so the developer can see what remains uncertain.
export function uncertaintyQuestions(answers,plan){
  const followups={
    business_activity:{label:'Business example',question:'What is one item, service or activity your business provides?',context:'A concrete example helps identify the website scope.',choices:[choice('I will supply a description before development','The developer still needs the business details.') ]},
    visitor_goal:{label:'First visitor action',question:'Imagine a customer arriving on the website. What should they do next?',context:'Choose the simplest useful first action.',choices:[choice('Read information and contact us','Provide business details and contact information.'),choice('Send a request for a service or product','Provide an enquiry or ordering method.'),choice('Complete a booking or purchase on the site','Clarify the online transaction.') ]},
    channel:{label:'Customer action',question:'Should visitors complete the request on the website, or contact a person to finish it?',context:'This narrows the main interaction without requiring technical knowledge.',choices:[choice('Contact a person by phone or message','Handle the request manually.'),choice('Submit a request on the site','Collect requests for staff review.'),choice('Complete an order or booking on the site','Clarify the transaction and any payment.') ]},
    content:{label:'Available materials',question:'Which website materials do you already have ready to share?',context:'This helps establish what the developer must prepare.',choices:[choice('Logo and photos only','Text still needs to be prepared.'),choice('Text only','Images and branding still need to be prepared.'),choice('No materials ready yet','Agree on content preparation responsibilities.'),choice('Text, logo and photos ready','Materials can be supplied to the developer.') ]},
    pages:{label:'Essential sections',question:'What information must visitors find on the first version of the website?',context:'Choose the essential content areas even if you are unsure about the number of pages.',choices:[choice('About, offerings and contact information','The developer can propose the page structure.'),choice('Offerings, examples of work and contact information','Include a showcase or catalogue.') ]},
    payment:{label:'Payment expectation',question:'Does a customer need to pay through the website to complete the request?',context:'This determines whether payment processing is part of the project.',choices:[choice('Yes, payment on the website','Clarify payment provider and checkout.'),choice('No, payment is arranged separately','Exclude online payment integration.') ]}
  };
  const result=[];
  for(const q of plan){
    const broadBusiness=q.id==='business_activity'&&businessQuestion.choices.some(option=>option.answer===answers[q.id]);
    if(!Object.hasOwn(answers,q.id)||(isConfirmedAnswer(answers[q.id])&&!broadBusiness)||!followups[q.id])continue;
    const next=followups[q.id];
    if(plan.some(item=>item.id===`${q.id}_clarify`||item.dependsOn?.includes(q.id)&&item.label.toLowerCase()===next.label.toLowerCase()))continue;
    result.push({id:`${q.id}_clarify`,...next,dependsOn:[q.id]});
  }
  return result;
}

export function filterRepeatedClarifications(incoming,answers,plan){
  const topics={
    business_activity:/\b(?:business (?:activity|type|example|description)|what (?:does|kind of).*business|what (?:products|services).*offer|one (?:item|service|activity))\b/i,
    visitor_goal:/\b(?:visitor (?:goal|action)|primary purpose|main goal|first visitor action|what should.*visitors?.*do)\b/i,
    channel:/\b(?:customer action|ordering method|ordering channel|how.*(?:customer|visitor).*(?:order|request|contact))\b/i,
    content:/\b(?:content (?:materials|readiness)|available materials|which .*?(?:materials|content).*?(?:have|ready|provide)|what .*?(?:materials|content).*?(?:ready|provide)|already have.*(?:content|text|images))\b/i,
    pages:/\b(?:essential sections|required pages|page list|website structure|which pages|what information.*visitors)\b/i,
    payment:/\b(?:payment expectation|payment method|how.*(?:pay|payment)|pay.*(?:website|online))\b/i
  };
  const attempted=Object.keys(topics).filter(id=>Object.hasOwn(answers,`${id}_clarify`)&&plan.some(q=>q.id===`${id}_clarify`));
  return incoming.filter(q=>!attempted.some(id=>topics[id].test(`${q.label} ${q.question}`)));
}

// Match explicit choices in client-confirmed labels without assigning meaning to a negated phrase.
function includesPositiveChoice(value, pattern) {
  if (typeof value !== 'string') return false;
  const matches = [...value.matchAll(new RegExp(pattern.source,'gi'))];
  return matches.some(match => {
    const before = value.slice(0,match.index).split(/[,.!?;\n]/).at(-1);
    return !/\b(?:not|no|never|without|exclude|avoid|instead of|rather than|don't|do not)\s*(?:\w+\s+){0,3}$/i.test(before);
  });
}

export function isOnlineCheckout(value) {
  return includesPositiveChoice(value, /\b(?:online|e-commerce|ecommerce|web)\s+checkout\b|\bcheckout\s+with\s+(?:online\s+)?payment\b|\b(?:online|e-commerce|ecommerce)\s+(?:store|shop|cart|ordering)\s+with\s+(?:(?:online|instant|upfront|integrated|secure)\s+)?payments?\b/i);
}

export function isWhatsAppChannel(value) {
  return includesPositiveChoice(value, /\bWhatsApp\b/i);
}

export function isWebsiteForm(value) {
  return includesPositiveChoice(value, /\bform\b/i);
}

export function requiresOnlinePayment(value) {
  if (typeof value!=='string' || /\boptional\b/i.test(value)) return false;
  return isOnlineCheckout(value) || includesPositiveChoice(value,/\b(?:online|instant|integrated|upfront)\s+payments?\b|\bpayment\s+gateway\b|\bpay\s+online\b/i);
}

function channelQuestion(channel) {
  const channels = [isWhatsAppChannel(channel),isOnlineCheckout(channel),isWebsiteForm(channel)];
  if (channels.filter(Boolean).length !== 1) return 'What information should the customer provide?';
  if (channels[0] && !/\b(?:phone|call|email|SMS)\b/i.test(channel)) return 'What should the WhatsApp message contain?';
  if (channels[1]) return 'What information should checkout collect?';
  return 'What information should the customer provide?';
}

function isOfflinePayment(value) {
  if (includesPositiveChoice(value,/\bpay\s+online\b|\bonline\s+payments?\b/i)) return false;
  return isChoice(value,'No payment required') || /^(?:no payment(?:s)? (?:needed|required)(?: at (?:booking|checkout|registration|ordering))?|free requests?)$/i.test(value||'') ||
    /\b(?:no|without)\s+online\s+payments?\b|\b(?:do not|don't|never)\s+pay\s+online\b/i.test(value||'') ||
    includesPositiveChoice(value, /\b(?:pay(?:ment)?|collect payment|cash|card payment)\s+(?:at|on|upon)\s+(?:pickup|pick-up|collection|delivery|the venue|the appointment)\b|\bcash on delivery\b|\bpay(?:ment)?\s+in person\b/i);
}

function reservationEffect(value) {
  if (includesPositiveChoice(value,/\b(?:instant|automatic|immediate|real-time)\s+(?:\w+\s+){0,3}(?:reservations?|bookings?)(?!\s+(?:email|notification|message))\b|\b(?:instant|automatic|immediate)\s+confirmation(?!\s+(?:email|notification|message))\b|\bautomatically\s+(?:reserv(?:e|es|ing)|confirm(?:s|ed)?)(?!\s+(?:email|notification|message))\b|\breserv(?:e|es|ing)\s+(?:it\s+)?(?:automatically|immediately|instantly)\b/i)) return 'automatic';
  if (includesPositiveChoice(value,/\bmanual\s+(?:confirmation|approval)\b|\b(?:staff|owner|tutor|admin)\s+(?:manually\s+)?(?:confirm(?:s|ation)?|approve(?:s)?)\b|\b(?:booking|reservation)\s+(?:requires|needs)\s+(?:staff|manual|admin)\s+(?:approval|confirmation)\b/i)) return 'manual';
  return null;
}

function confirmationEffect(value) {
  if (isChoice(value,'First request reserves it')) return 'automatic';
  if (isChoice(value,'Staff confirm availability')) return 'manual';
  return reservationEffect(value);
}

function loginEffect(value){
  if(/\b(?:no|without)\s+(?:user\s+|member\s+)?(?:logins?|login|sign[ -]?in|accounts?|authentication)\b|\b(?:nobody|no one)\s+(?:needs|must|can)\s+(?:log in|sign in)\b|\b(?:login|sign in|account)\s+(?:is\s+)?not required\b/i.test(value||''))return 'no_login';
  if(includesPositiveChoice(value,/\b(?:after|by|must|require(?:s|d)?|using)\s+(?:\w+\s+){0,2}(?:log(?:ging)?[ -]?in|sign(?:ing)?[ -]?in|accounts?|authentication)\b|\b(?:member|user)\s+(?:login|accounts?)\s+(?:required|mandatory)\b|\bpassword.protected\b|\bonly\s+(?:approved|registered)\s+members\s+(?:may|can|are allowed to)\s+(?:\w+\s+){0,5}(?:login|log in|sign in)\b/i))return 'login_required';
  return null;
}

function paymentEffect(value){
  if(isOfflinePayment(value))return 'offline';
  if(requiresOnlinePayment(value)&&!includesPositiveChoice(value,/\b(?:cash|pay(?:ment)?)\s+(?:at|on|upon)\s+(?:pickup|pick-up|collection|delivery)\b|\bcash on delivery\b|\bpay(?:ment)?\s+in person\b/i))return 'online';
  return null;
}

function incompatibleEffects(left,right,leftId,rightId){
  const different=(effect)=>effect(left)&&effect(right)&&effect(left)!==effect(right);
  const membershipApproval=(id,value)=>/\b(?:approval_workflow|member_approval|membership_approval|registration_approval|account_activation)\b/i.test(id)||/\b(?:membership|member|account)\s+(?:registration|approval|activation)\b|\bapprove\s+(?:new\s+)?(?:members|registrations?|accounts?)\b/i.test(value);
  const appointment=(id,value)=>/\b(?:class|booking|reservation|appointment|order)\b/i.test(id.replace(/_/g,' '))||/\b(?:bookings?|class slots?|appointments?|reservations?|orders?)\b/i.test(value);
  const independentlyScoped=(membershipApproval(leftId,left)&&appointment(rightId,right))||(membershipApproval(rightId,right)&&appointment(leftId,left));
  return different(paymentEffect)||different(loginEffect)||(!independentlyScoped&&different(confirmationEffect));
}

export function applyDecision(answers, id, value) {
  const next = {...answers};
  if (id === 'channel' && !isChoice(next[id], value ?? '') && next[id] !== value) delete next.details;
  next[id] = value;
  return next;
}

export function conflictFor(answers, id, value) {
  if(!isConfirmedAnswer(value))return null;
  answers=Object.fromEntries(Object.entries(answers).filter(([,answer])=>isConfirmedAnswer(answer)));
  const conflicts=[];
  if (id === 'channel' && requiresOnlinePayment(value) && isOfflinePayment(answers.payment)) {
    conflicts.push({id, value, previousId:'payment', previous:answers.payment, replacement:'Pay online'});
  }
  if (id === 'payment' && isOfflinePayment(value) && requiresOnlinePayment(answers.channel)) {
    conflicts.push({id, value, previousId:'channel', previous:answers.channel, replacement:null});
  }
  if (id==='channel') {
    const nextEffect=reservationEffect(value), previousEffect=confirmationEffect(answers.confirmation);
    if (nextEffect && previousEffect && nextEffect!==previousEffect) conflicts.push({id,value,previousId:'confirmation',previous:answers.confirmation,replacement:nextEffect==='automatic'?'First request reserves it':'Staff confirm availability'});
  }
  if(id==='confirmation') {
    const nextEffect=confirmationEffect(value), previousEffect=reservationEffect(answers.channel);
    if(nextEffect&&previousEffect&&nextEffect!==previousEffect) conflicts.push({id,value,previousId:'channel',previous:answers.channel,replacement:null});
  }
  for(const [previousId,previous] of Object.entries(answers)){
    if(previousId===id||conflicts.some(item=>item.previousId===previousId))continue;
    if(incompatibleEffects(value,previous,id,previousId))conflicts.push({id,value,previousId,previous,replacement:null});
  }
  if (!conflicts.length) return null;
  const [first,...additional]=conflicts;
  return additional.length?{...first,additional}:first;
}

export function unresolvedConflict(answers){
  for(const [id,value] of Object.entries(answers)){
    const conflict=conflictFor(answers,id,value);
    if(conflict)return conflict;
  }
  return null;
}

export function resolveConflict(answers, conflict, accept) {
  if (!accept) return answers;
  let next={...answers};
  for(const item of [conflict,...(conflict.additional||[])]) {
    next=applyDecision(next,item.previousId,item.replacement);
    if(item.replacement===null)delete next[item.previousId];
  }
  return applyDecision(next, conflict.id, conflict.value);
}

// Only explicitly submitted answers are recorded. The description is never used to commit a decision.
export const businessDetailFields=[
  {id:'business_name',label:'Shop or business name',placeholder:'e.g. Sweet Crumbs Bakery',max:160,type:'text'},
  {id:'phone',label:'Public contact number',placeholder:'e.g. +91 98765 43210',max:80,type:'tel'},
  {id:'email',label:'Public contact email',placeholder:'e.g. hello@example.com',max:254,type:'email'},
  {id:'address',label:'Business address or service area',placeholder:'Shop address, city or the locations you serve',max:500,type:'text'},
  {id:'social_links',label:'Social media or existing website links',placeholder:'Instagram, Facebook, or your current website',max:500,type:'text'},
  {id:'notes',label:'Additional information or instructions',placeholder:'Anything else your developer needs to know, such as opening hours, branding, or special instructions…',max:1500,type:'textarea'}
];

export function missingBusinessDetails(description,answers={},plan=[]){
  const confirmed=Object.entries(answers).filter(([,value])=>isConfirmedAnswer(value));
  const text=[description,...confirmed.map(([,value])=>value)].join('\n');
  const answeredTopic=(pattern)=>confirmed.some(([id])=>pattern.test(`${id.replace(/_/g,' ')} ${plan.find(q=>q.id===id)?.label||''}`));
  const phoneNumbers=text.match(/(?:\+?\d[\d ().-]{6,}\d)/g)||[];
  const phone=phoneNumbers.some(value=>{const digits=value.replace(/\D/g,'');return digits.length>=10&&digits.length<=15||digits.length>=7&&digits.length<=9&&/\b(?:phone|contact number|telephone|mobile|call|whatsapp)\b/i.test(text);});
  const name=/\b(?:shop|business|company|brand|studio|organization|restaurant|bakery|store|clinic)\s+name\s*(?:is\s+|[:=-]\s*)[\p{L}\d][^\n.!?;,]{1,100}|\b(?:called|named|known as)\s+[\p{L}\d][^\n.!?;,]{1,100}/iu.test(text)||/\bfor\s+[A-Z][\p{L}\d&'’-]+(?:\s+[A-Z][\p{L}\d&'’-]+){1,5}(?=[,.!?:;]|\s+(?:a|an|we|with|that)\b|$)/u.test(text);
  const namedBusiness=/\b(?:shop|business|company|studio|restaurant|bakery|store|clinic|salon)\s+[A-Z][\p{L}\d'’-]*(?:\s+(?:&|and|[A-Z][\p{L}\d'’-]*)){1,5}(?=[,.!?:;]|\s+(?:for|in|with|that|we)\b|$)/u.test(text);
  const known={
    business_name:name||namedBusiness||answeredTopic(/\b(?:business|shop|company|brand|organization) name\b/i),
    phone:phone||answeredTopic(/\b(?:phone|contact|telephone|mobile) number\b/i)||/\b(?:no|without)\s+(?:public\s+)?(?:phone numbers?|phone contact|phone calls)\b/i.test(text),
    email:/[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}/i.test(text)||answeredTopic(/\b(?:contact|business|public) email\b/i)||/\b(?:no|without)\s+(?:public\s+)?(?:contact email|email address|email contact)\b/i.test(text),
    address:/\b(?:address|service area|location)\s*[:=]\s*[^\n.!?]{3,}|\b(?:located at|based in|serving)\s+[A-Z][\p{L}\d ,.'’-]{2,}|\b\d+[A-Za-z]?\s+[A-Z][\p{L} .'-]+\s+(?:street|road|lane|avenue|st\.?|rd\.?)\b/iu.test(text)||answeredTopic(/\b(?:business address|shop address|service area|business location)\b/i)||/\b(?:online[- ]only|no physical (?:location|shop|address))\b/i.test(text),
    social_links:/https?:\/\/\S+|\b(?:Instagram|Facebook|TikTok|LinkedIn)\s*(?::\s*@?[\w.]+|@\s*[\w.]+)/i.test(text)||answeredTopic(/\b(?:social (?:media )?(?:links|profiles)|website url)\b/i)||/\bno social media\b/i.test(text),
    notes:/\b(?:additional (?:notes|information|instructions)|other instructions)\s*[:=]\s*[^\n]+/i.test(text)||answeredTopic(/\b(?:additional notes|other instructions)\b/i)
  };
  return businessDetailFields.filter(field=>!known[field.id]);
}

export function validateBusinessDetails(value={}){
  if(value==null||typeof value!=='object'||Array.isArray(value))throw Error('Invalid additional business information.');
  const details={};
  for(const field of businessDetailFields){const reply=value[field.id];if(reply==null||reply==='')continue;if(typeof reply!=='string'||reply.length>field.max)throw Error(`Invalid ${field.label.toLowerCase()}.`);if(reply.trim())details[field.id]=reply.trim();}
  return details;
}

export function validateBrief(description, answers, questionPlan, assessmentComplete=false, assessmentMode='local',businessDetails) {
  if (typeof description !== 'string' || !description.trim() || description.length > 4000 ||
      !answers || typeof answers !== 'object' || Array.isArray(answers)) throw Error('Invalid brief.');
  const plan=questionPlan===undefined?questions(/bakery|cake/i.test(description), answers.channel):validateQuestionPlan(questionPlan,{allowEmpty:Boolean(assessmentComplete)});
  const normalized = {};
  for (const question of plan) {
    const value = answers[question.id];
    if (value != null && (typeof value !== 'string' || !value.trim() || value.length > 1000)) throw Error('Invalid decision.');
    normalized[question.id] = value == null ? null : value.trim();
  }
  if (unresolvedConflict(normalized)) throw Error('Resolve the conflicting requirements before approval.');
  if(assessmentComplete&&plan.some(q=>questionIsObsolete(q,normalized)||answerNeedsRevisit(q,normalized)))throw Error('Review the updated requirements before approval. Some decisions still refer to an earlier scope.');
  if(assessmentComplete&&questionPlan!==undefined&&groupClassBooking(description)&&dependentQuestions(description,normalized,plan).length)throw Error('The booking and membership requirements still need clarification before approval.');
  const details=businessDetails===undefined?{}:validateBusinessDetails(businessDetails);
  return {description:description.trim(), answers:normalized,...(questionPlan===undefined?{}:{questions:plan,assessmentComplete:Boolean(assessmentComplete),assessmentMode:assessmentComplete&&(assessmentMode==='ai'||assessmentMode==='local')?assessmentMode:'incomplete'}),...(Object.keys(details).length?{businessDetails:details}:{})};
}

const questionId=/^[a-z][a-z0-9_]{0,39}$/;
const forbiddenIds=new Set(['constructor','prototype','__proto__']);

export function validateQuestionPlan(value,{allowEmpty=false,max=50}={}) {
  if(!Array.isArray(value)||value.length>max||(!allowEmpty&&!value.length))throw Error('Invalid clarification questions.');
  const seen=new Set();
  return value.map(item=>{
    if(!item||typeof item.id!=='string'||!questionId.test(item.id)||forbiddenIds.has(item.id)||seen.has(item.id)||typeof item.label!=='string'||!item.label.trim()||item.label.length>80||typeof item.question!=='string'||!item.question.trim()||item.question.length>350||typeof item.context!=='string'||item.context.length>400||!Array.isArray(item.choices)||item.choices.length<1||item.choices.length>4)throw Error('Invalid clarification question.');
    seen.add(item.id);
    const choices=item.choices.map(option=>{
      if(!option||typeof option.answer!=='string'||!option.answer.trim()||option.answer.length>120||typeof option.tradeoff!=='string'||!option.tradeoff.trim()||option.tradeoff.length>280)throw Error('Invalid clarification option.');
      return {answer:option.answer.trim(),tradeoff:option.tradeoff.trim()};
    }).filter((option,index,array)=>array.findIndex(other=>other.answer.toLowerCase()===option.answer.toLowerCase())===index);
    const dependsOn=Array.isArray(item.dependsOn)?[...new Set(item.dependsOn.filter(id=>typeof id==='string'&&questionId.test(id)&&id!==item.id&&!forbiddenIds.has(id)))].slice(0,6):[];
    if(item.id==='details'&&!dependsOn.includes('channel'))dependsOn.push('channel');
    return {id:item.id,label:item.label.trim(),question:item.question.trim(),context:item.context.trim(),choices,dependsOn,...(['missing','unclear'].includes(item.clarity)?{clarity:item.clarity}:{})};
  });
}

// Canonical IDs describe the decision's meaning, not an AI-generated label.
export function normalizePlannerQuestions(value) {
  const plan=validateQuestionPlan(value,{allowEmpty:true,max:8});
  const replacements=new Map();
  for(const q of plan) {
    const topic=`${q.label} ${q.question}`;
    if(q.id==='class_capacity'&&/\b(?:when|once|if)\b[^?]*\b(?:full|reach(?:es)? (?:maximum )?capacity)\b/i.test(q.question)&&! /\b(?:how many|maximum number|set capacity|number of places)\b/i.test(q.question))replacements.set(q.id,'waitlist_policy');
    else if(q.id==='channel'&&/\b(?:primary purpose|main purpose|main goal|primary goal|visitor goal)\b/i.test(topic))replacements.set(q.id,'visitor_goal');
    else if(q.id==='channel'&&/\b(?:notifications?|alerts?|receive new|staff receive|notify|reminders?)\b/i.test(topic))replacements.set(q.id,'order_notifications');
    else if(q.id==='channel'&&/\b(?:standalone|embeddable|embed|booking page|where will (?:students|customers|visitors) go)\b/i.test(topic))replacements.set(q.id,'booking_placement');
    else if(q.id==='content'&&/\b(?:import|existing member records|csv|migration|spreadsheet)\b/i.test(topic))replacements.set(q.id,'data_preparation');
    else if(q.id==='content'&&/\b(?:manage|update|upload|edit)\b/i.test(topic))replacements.set(q.id,/\b(?:gallery|galleries|portfolio|photos?)\b/i.test(topic)?'gallery_management':'catalogue_management');
    else if(q.id==='content'&&/\b(?:sections|pages|information.*included)\b/i.test(topic))replacements.set(q.id,'page_content');
  }
  const used=new Set();
  return validateQuestionPlan(plan.map(q=>{
    let id=replacements.get(q.id)||q.id;
    if(used.has(id))id=q.id;
    if(used.has(id))id=`${q.id.slice(0,32)}_detail`;
    used.add(id);
    return {...q,id,dependsOn:q.dependsOn.map(dependency=>replacements.get(dependency)||dependency).filter(dependency=>dependency!==id)};
  }),{allowEmpty:true,max:8});
}

export function questionsForBrief(description,answers,plan) {
  return Array.isArray(plan)?plan:questions(/bakery|cake/i.test(description),answers.channel);
}

// Explicit scope in the original request should not become a redundant question.
// Only suppress broad topics for which the request actually supplies a concrete rule.
export function descriptionCoversQuestion(description,q){
  const text=description.split(/(?<=[.!?])\s+|\n+/).filter(isConfirmedAnswer).join(' ');
  const has=pattern=>pattern.test(text);
  const id=q.id;
  const topic=`${q.label} ${q.question}`;
  if(/conflict|specific (?:provider|gateway|account)|which (?:provider|gateway|account)|payment provider/i.test(topic))return false;
  if(['pages','page_structure','website_structure'].includes(id)&&has(/\b(?:one|single)[ -]page\b/i))return true;
  if(['pages','page_list','page_structure','page_content','website_structure','website_sections'].includes(id))return has(/\b(?:one|single)[ -]page\b.*\b(?:include|sections|same page)\b|\bpages\s*:\s*[^.]+(?:,| and )[^.]+|\binclude\b[^.]+(?:sections|pages)\b/i);
  if(['content','content_ownership','content_readiness','website_materials'].includes(id))return has(/\b(?:client|we|i|tutor|business|owner)\s+(?:will\s+)?(?:supply|supplies|provide|provides|have|has)\s+(?:all(?: the)?(?: final)?|the final|final)?\s*(?=[^.]*\b(?:copy|text|written content|descriptions)\b)(?=[^.]*\b(?:images?|photos?|logo|branding)\b)[^.]+/i);
  if(['deadline','launch_timeline','launch_timing','timeline'].includes(id))return has(/\b(?:launch|live|deadline)\b[^.]*\b(?:within|by|on)\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|next|[A-Z][a-z]+)\b|\b(?:no strict deadline|flexible deadline)\b/i);
  if(['design','design_style','visual_style','design_preference'].includes(id))return has(/\b(?:white|blue|green|black|ivory|sage|red|purple|orange|teal|navy)\b[^.]*\b(?:design|style|palette|layout|theme)\b|\b(?:design|style|palette|theme)\b[^.]*\b(?:white|blue|green|black|ivory|sage|red|purple|orange|teal|navy)\b/i);
  if(['channel','order_method','ordering_method','booking_flow','booking_channel','enquiry_channel','contact_method'].includes(id))return has(/\b(?:visitors|customers|students)\b[^.]*\b(?:tap the phone|phone number to call|call (?:us|our)|WhatsApp|website form|online checkout|select [^.]*appointment [^.]*calendar|select [^.]*slot [^.]*calendar)\b/i);
  if(['details','order_fields','booking_fields','customer_fields','enquiry_fields','member_fields','registration_fields'].includes(id))return has(/\b(?:customers|students|members|visitors)\s+(?:must\s+|will\s+)?(?:provide|enter|submit|supply)\b[^.]*\bname\b[^.]*\b(?:email|phone|contact)\b|\b(?:fields|form)\s*:\s*[^.]*\bname\b[^.]*\b(?:email|phone|contact)\b/i);
  if(['confirmation','confirmation_rule','reservation_rule','booking_confirmation','order_confirmation'].includes(id))return Boolean(confirmationEffect(text))||has(/\bautomatically confirmed\b[^.]*\breserves?\b|\b(?:staff|tutor|admin)\b[^.]*\bapprove\b[^.]*\bbefore\b[^.]*\b(?:reserve|confirm)/i);
  if(['payment','payment_method','payment_flow','payment_processing'].includes(id))return Boolean(paymentEffect(text))||has(/\b(?:fees?|cost|price)\b[^.]*\bpaid in person\b|\bpaid in person\b/i);
  if(['availability','calendar_sync','availability_management','calendar_integration','availability_rules'].includes(id))return has(/\b(?:Google Calendar|Outlook Calendar|existing calendar)\b[^.]*\b(?:free times|availability|available slots|updates?|Monday|Tuesday|Wednesday|Thursday|Friday)\b|\b(?:availability|available times|free times)\b[^.]*\b(?:Google Calendar|Outlook Calendar)\b/i);
  if(['booking_duration','slot_duration','lesson_duration','session_time_options'].includes(id))return has(/\b\d+\s*[- ]?(?:minutes?|hours?|mins?)\b[^.]*\b(?:appointment|lesson|session|buffer)\b|\b(?:appointment|lesson|session)\b[^.]*\b\d+\s*[- ]?(?:minutes?|hours?|mins?)\b/i)&&has(/\b(?:\d+\s*[- ]?(?:minutes?|hours?|mins?)\s+buffer|no buffer|without a buffer)\b/i);
  if(['cancellation_policy','rescheduling','booking_changes','cancellation'].includes(id))return has(/\b(?:cancel|cancellation)\w*\b[^.]*\b(?:\d+\s*(?:hours?|days?)|no cancellations|contact(?:ing)? (?:the )?tutor|contact staff)\b/i);
  if(['authentication','login','user_accounts','student_accounts'].includes(id))return has(/\bno\s+(?:student\s+|user\s+|member\s+)?(?:accounts?|logins?|login)\b/i)||Boolean(loginEffect(text));
  if(['cms','content_management','website_updates','maintenance'].includes(id))return has(/\bno\s+(?:CMS|admin panel|content management system)\b|\b(?:developer|client|tutor)\b[^.]*\bupdates?\b[^.]*\b(?:manually|directly)\b/i);
  if(['portfolio_content','photo_gallery','gallery_structure'].includes(id))return has(/\bno\s+(?:separate\s+)?gallery\b|\bno\b[^.]*\bseparate gallery\b/i);
  if(id==='class_capacity')return has(/\b(?:capacity|limit|maximum|max)\b[^.]*\b\d+\s*(?:people|members|participants|places|spots|students)\b|\b\d+\s*(?:places|spots|participants|members)\s+(?:per|in each)\s+class\b/i);
  if(id==='class_booking_confirmation')return Boolean(confirmationEffect(text))||has(/\b(?:class|booking)\b[^.]*\bautomatically confirmed\b|\b(?:staff|admin)\b[^.]*\bapprove\b[^.]*\bbookings?\b/i);
  if(id==='waitlist_policy')return has(/\b(?:no waitlist|without a waitlist|automatically join the waitlist|waitlist.*first come|notify.*when a place (?:opens|becomes available))\b/i);
  if(id==='membership_plan_terms')return has(/\b(?:INR|Rs\.?|USD|GBP|EUR|₹|\$)\s*\d+/i)&&has(/\b(?:per month|monthly|annual|yearly|per year|days validity|valid for)\b/i)&&has(/\b(?:unlimited|\d+\s+classes|class credits)\b/i);
  if(id==='membership_renewal')return has(/\b(?:automatically renew|auto-renew|manual renewal|renew manually|does not renew|no automatic renewal)\b/i)&&has(/\b(?:expir|overdue|inactive)\w*\b/i);
  if(id==='membership_booking_eligibility')return has(/\b(?:members|membership plans?)\b[^.]*\b(?:included classes|class credits|unlimited classes|eligible advanced|book only|eligible to book)\b/i);
  if(id==='class_schedule_management')return has(/\b(?:staff|admins?|trainers?)\b[^.]*\b(?:create|add|edit|cancel|reschedule)\b[^.]*\bclass\w*\b[^.]*\b(?:recurring|weekly|one-off|individual)\b/i);
  if(id==='attendance_workflow')return has(/\b(?:staff|trainers?|admins?)\b[^.]*\b(?:mark attendees|mark attendance|check in|check-in)\b[^.]*\b(?:manually|QR|code|present|absent)\b/i);
  if(id==='notification_events')return has(/\b(?:email|SMS|notifications?)\b[^.]*\b(?:booking confirmation|confirmed booking)\b[^.]*\b(?:cancel|reminder|reschedule|renewal)\w*\b/i);
  if(id==='revenue_reporting')return has(/\b(?:daily|weekly|monthly|date range)\b[^.]*\b(?:revenue|sales|payments?)\b[^.]*\b(?:CSV|export|breakdown)\b|\b(?:revenue|sales)\b[^.]*\b(?:daily|weekly|monthly|date range)\b[^.]*\b(?:CSV|export|breakdown)\b/i);
  if(id==='migration_access')return has(/\b(?:existing members|imported members|migrated accounts)\b[^.]*\b(?:invite|set.*password|reset.*password|claim.*account)\b/i);
  return false;
}

function positiveProjectDescription(description){
  return description.split(/(?<=[.!?])\s+|\n+/).map(sentence=>/^\s*(?:no|without)\b/i.test(sentence)?(sentence.split(/\b(?:but|however)\b/i)[1]||''):sentence).join(' ');
}

function needsBookingWorkflow(scope,answers){
  const booking=/\b(?:book|booking|appointments?|reservations?|slots?|tutor|tutoring|lesson)\b/i;
  if(!includesPositiveChoice(scope,booking))return false;
  const byPhone=/\b(?:call|phone|telephone)\b[^.!?]{0,65}\b(?:book|schedule|reserve)\b|\b(?:book|schedule|reserve)\w*\b[^.!?]{0,35}\b(?:by|over the|via) phone\b/i;
  if(!byPhone.test(scope))return true;
  const onlineBooking=/\b(?:online (?:booking|calendar)|book online|booking (?:form|calendar|system)|available slots|website booking)\b/i;
  return includesPositiveChoice(scope,onlineBooking)||onlineBooking.test(answers.channel||'');
}

// The fallback asks only questions supported by the project's stated purpose, even without Gemini.
export function localPlan(description,answers={}) {
  if(vagueDescription(description))return validateQuestionPlan([businessQuestion,purposeQuestion]);
  const scope=positiveProjectDescription(description);
  const bakery=/\b(?:bakery|cake|cakes|baked goods)\b/i.test(description);
  const booking=needsBookingWorkflow(scope,answers);
  const ordering=includesPositiveChoice(scope,/\b(?:order|orders|ordering|sell|purchase|checkout|e-commerce|ecommerce|products?|cakes?)\b/i)||(!booking&&includesPositiveChoice(scope,/\b(?:shop|store)\b/i));
  const enquiry=/\b(?:enquir|inquir|quote|lead|request)\w*\b|\bcontact (?:form|request)\b/i.test(scope);
  const design=/\b(?:modern|design|style|beautiful|portfolio|branding|visual)\b/i.test(description);
  const deadline=/\b(?:ASAP|urgent|soon|deadline|launch|date|week|month)\b/i.test(description);
  const base=questions(bakery,answers.channel);
  const pick=id=>({...base.find(q=>q.id===id),dependsOn:id==='details'?['channel']:[]});
  const plan=[];
  const membership=/\b(?:member(?:s|ships?)?|member-only|annual dues|club portal)\b/i.test(description)&&/\b(?:register|registration|dues|approve|portal|accounts?|login|membership plans?)\b/i.test(description);
  if(membership){
    plan.push(...membershipQuestions(description));
    if(deadline) plan.push(pick('deadline'));
    const basePlan=plan.filter(q=>!descriptionCoversQuestion(description,q));
    return validateQuestionPlan(mergeQuestionPlans(basePlan,dependentQuestions(description,answers,basePlan)),{allowEmpty:true});
  }
  if(ordering||booking||enquiry){
    const channel=pick('channel');
    if(!ordering){channel.label=booking?'Booking channel':'Enquiry channel';channel.question=booking?'How should visitors request an appointment or reservation?':'How should visitors contact you or make an enquiry?';channel.choices=booking?[choice('Website booking form','Collect a requested time for staff to review.'),choice('Online calendar','Customers select from available times.'),choice('WhatsApp','Manage booking conversations manually.')]:[choice('Website form','Collect enquiries and send them for review.'),choice('WhatsApp','Open a direct conversation.'),choice('Email link','Visitors contact the business by email.')];}
    plan.push(channel,pick('details'));
    if(ordering||booking)plan.push(pick('confirmation'),pick('payment'));
    if(booking)plan.push({id:'availability',label:'Availability',question:'Who manages the available appointment times?',context:'Decide how the website knows when a time is available.',choices:[choice('Staff update available times','Staff need a way to maintain the schedule.'),choice('Use an existing calendar','The developer needs to agree on a calendar connection.'),choice('Publish a static schedule','Changes to the schedule require an update.')],dependsOn:['channel']});
    if(ordering&&/\b(?:delivery|deliver|shipping|pickup|collection)\b/i.test(description))plan.push({id:'fulfilment',label:'Order fulfilment',question:'How should customers receive their order?',context:'Delivery and collection require different information.',choices:[choice('Pickup only','Customers arrange collection at the business.'),choice('Delivery only','Agree on delivery coverage and charges.'),choice('Pickup or delivery','Both options need to be supported.')],dependsOn:[]});
  } else {
    if(/\b(?:visitors?|customers?)\b.*\b(?:call|phone|view|read|browse)\b|\bshowcase\b/i.test(description))plan.push({id:'page_content',label:'Website content',question:'What information should be displayed to visitors?',context:'Confirm the information needed to support the stated goal.',choices:[choice('Services, business information and contact details','A straightforward informational site.'),choice('Services, examples of work and contact details','Include supporting portfolio or gallery content.')],dependsOn:[]});
    else plan.push({id:'visitor_goal',label:'Visitor goal',question:'What is the most important thing a visitor should be able to do?',context:'The primary goal determines what the developer needs to build.',choices:[choice('Learn about the business','Focus on clear information and navigation.'),choice('View a portfolio or services','Present examples or service details.'),choice('Contact us','Provide an easy way to get in touch.')],dependsOn:[]});
  }
  if(/\b(?:portfolio|galler(?:y|ies)|photograph(?:er|y))\b/i.test(scope))plan.push({id:'portfolio_content',label:'Portfolio content',question:'What should visitors see in each portfolio gallery?',context:'Decide how the work should be presented and organized.',choices:[choice('Images organized into categories','Visitors browse by project or category.'),choice('Images, descriptions and case studies','Each project needs supporting content.')],dependsOn:[]});
  if(!/\b(?:single|one)[ -]page\b|\b(?:multi|multiple)[ -]page\b/i.test(description))plan.push(pick('pages'));
  plan.push(pick('content'));
  if(design)plan.push(pick('design'));
  if(deadline)plan.push(pick('deadline'));
  return validateQuestionPlan(plan.filter(q=>!descriptionCoversQuestion(description,q)),{allowEmpty:true});
}

export function mergeQuestionPlans(existing,incoming) {
  const result=[...existing];
  const normalized=value=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  for(const question of incoming) {
    if(result.some(item=>item.id===question.id||normalized(item.label)===normalized(question.label)||normalized(item.question)===normalized(question.question)))continue;
    if(result.length<50)result.push(question);
  }
  return result;
}

const answerFor=(answers,ids)=>ids.map(id=>answers[id]).find(isConfirmedAnswer)||'';
const fulfilmentIds=['fulfilment','fulfillment','order_fulfilment','order_fulfillment','delivery_method','shipping_method','fulfillment_method','fulfilment_method','delivery_options','delivery_or_pickup','fulfillment_options','fulfilment_options'];
const channelIds=['channel','order_method','ordering_method','booking_channel','booking_flow','enquiry_channel','purchase_flow'];
const paymentIds=['payment','payment_method','payment_flow','payment_processing'];
const pageIds=['pages','page_structure','website_structure'];
function pickupOnly(answers){return /\b(?:pickup|pick-up|collection)\s+only\b|\b(?:no|without)\s+(?:shipping|delivery)\b|\bonly\s+(?:pickup|collection)\b/i.test(answerFor(answers,fulfilmentIds));}
function deliveryTopic(q){return !fulfilmentIds.includes(q.id)&&(/^(?:delivery|shipping)_(?:area|coverage|fee|fees|charges|pricing|cost|rates|address|addresses|zones|radius|tracking|schedule|details|requirements|time|times|fee_details)$/.test(q.id)||/^(?:delivery|shipping)\s+(?:coverage|area|charges|fees?|cost|rates|address|radius|zones|tracking|schedule|requirements)/i.test(q.label));}
function paymentIntegrationTopic(q){return /\b(?:payment|checkout)\s+(?:gateway|provider|processor|integration)\b/i.test(`${q.label} ${q.question}`)||/^(?:payment_gateway|payment_provider|payment_processor|payment_integration|gateway|checkout_provider|online_payment_setup)$/.test(q.id);}
function pageListTopic(q){return q.id==='page_list'||/\bwhich (?:separate )?pages (?:should|will|do)\b/i.test(q.question);}
export function questionIsObsolete(q,answers){
  if(pickupOnly(answers)&&deliveryTopic(q))return true;
  if(isOfflinePayment(answerFor(answers,paymentIds))&&paymentIntegrationTopic(q))return true;
  if(/\b(?:one|single)[ -]page\b/i.test(answerFor(answers,pageIds))&&pageListTopic(q))return true;
  if(/\b(?:phone|calls?|email)\s+only\b|\bonly\s+(?:phone(?: calls?)?|calls?|email)\b|\bno\s+(?:online booking|booking form|website form|calendar integration)\b/i.test(answerFor(answers,channelIds))&&['details','booking_fields','order_fields','customer_fields','calendar_sync','calendar_integration','availability','availability_management','booking_confirmation','confirmation','confirmation_rule'].includes(q.id))return true;
  return false;
}

function answerNeedsRevisit(q,answers){
  const reply=answers[q.id];
  if(!isConfirmedAnswer(reply)||fulfilmentIds.includes(q.id))return false;
  const related=paymentIds.includes(q.id)||channelIds.includes(q.id)||['details','order_fields','customer_fields','order_notifications'].includes(q.id)||/\b(?:payment|customer details|order details|order fields|customer fields|ordering channel)\b/i.test(q.label);
  if(!related)return false;
  if(pickupOnly(answers)&&includesPositiveChoice(reply,/\b(?:delivery|shipping|deliveries)\b/i))return true;
  const deliveryOnly=/\b(?:delivery|shipping)\s+only\b|\b(?:no|without)\s+(?:pickup|collection)\b/i.test(answerFor(answers,fulfilmentIds));
  return deliveryOnly&&includesPositiveChoice(reply,/\b(?:pickup|pick-up|collection)\b/i);
}

function questionDependencies(q,plan){
  const ids=new Set(q.dependsOn||[]);
  const add=matches=>{for(const item of plan)if(item.id!==q.id&&matches(item))ids.add(item.id)};
  // Collection or delivery is a separate business rule from how an order is submitted.
  if(fulfilmentIds.includes(q.id))for(const channelId of channelIds)ids.delete(channelId);
  if(deliveryTopic(q))add(item=>fulfilmentIds.includes(item.id));
  if(paymentIntegrationTopic(q))add(item=>paymentIds.includes(item.id));
  if(pageListTopic(q))add(item=>pageIds.includes(item.id));
  if(['details','order_fields','booking_fields','customer_fields','enquiry_fields','availability','calendar_sync','calendar_integration'].includes(q.id))add(item=>channelIds.includes(item.id));
  if(q.id==='migration_access')add(item=>['member_import','member_data_import','data_import','data_migration','migration','migration_strategy'].includes(item.id));
  return [...ids];
}

export function affectedQuestionIds(plan,changedIds){
  const roots=new Set(changedIds), affected=new Set(roots);
  let added=true;
  while(added){
    added=false;
    for(const q of plan)if(!affected.has(q.id)&&questionDependencies(q,plan).some(id=>affected.has(id))){affected.add(q.id);added=true;}
  }
  return [...affected].filter(id=>!roots.has(id));
}

// Keep independent decisions, and make the revised scope the basis of the next planner round.
export function reviseQuestionPlan(answers,plan,changedIds){
  const affected=new Set(affectedQuestionIds(plan,changedIds));
  const obsolete=plan.filter(q=>questionIsObsolete(q,answers)||answerNeedsRevisit(q,answers)).map(q=>q.id);
  for(const id of [...obsolete,...affectedQuestionIds(plan,obsolete)])affected.add(id);
  for(const id of changedIds)affected.delete(id);
  const removed=plan.filter(q=>affected.has(q.id));
  return {plan:plan.filter(q=>!affected.has(q.id)),answers:Object.fromEntries(Object.entries(answers).filter(([id])=>!affected.has(id))),removed};
}

function groupClassBooking(description){
  return includesPositiveChoice(description,/\b(?:book|booking|reservations?)\b/i)&&/\b(?:group classes|fitness classes|class schedules?|class capacity|trainers?|limited places)\b/i.test(description)&&/\bclasses?\b/i.test(description);
}

// These checks run independently, so combining memberships, bookings and payments
// cannot accidentally hide one workflow behind another.
function requestedFeatureQuestions(description,answers,add){
  const scope=positiveProjectDescription(description);
  const has=pattern=>includesPositiveChoice(scope,pattern);
  const group=groupClassBooking(scope);
  const plans=has(/\b(?:membership plans?|subscriptions?|membership packages?|class passes?)\b/i);
  const latestPayment=answerFor(answers,paymentIds);
  const paid=!isOfflinePayment(latestPayment)&&(requiresOnlinePayment(latestPayment)||has(/\b(?:online payments?|pay online|online checkout|payment gateway|card payments?)\b/i));
  const accounts=has(/\b(?:accounts?|memberships?|members?)\b/i);
  const question=(id,label,prompt,context,options,dependsOn=[])=>({id,label,question:prompt,context,choices:options.map(([answer,tradeoff])=>choice(answer,tradeoff)),dependsOn});
  if(group){
    add(question('class_booking_confirmation','Class booking confirmation','When does a customer’s class booking become confirmed?','Decide when a place is reserved, including bookings that require payment.',[['Confirm immediately after validating eligibility or successful payment','Reserve a place automatically and prevent double booking.'],['Staff approve requests before confirming','Requests remain pending until staff confirm available places.']]),['booking_confirmation','reservation_rule'],/\b(?:booking|reservation)\s+confirmation\b|\b(?:automatic|manual)\b.*\b(?:booking|reserve)\b|\b(?:when|how)\b.*\bbooking\b.*\b(?:confirm|reserve)\w*\b/i);
    add(question('class_capacity','Class capacity','How should staff set the maximum number of places in a class?','Capacity must be enforced for each scheduled session, including simultaneous bookings.',[['Staff set capacity for each scheduled class','Allow a configurable capacity and stop accepting bookings when full.'],['Use one standard capacity for all classes','Confirm the exact limit using Other.']]),['capacity_management','class_size','class_capacity_rules'],/\b(?:how many|maximum number|maximum places|maximum participants|class size|capacity per|set capacity|capacity limit|number of places)\b/i);
    if(isChoice(answers.class_capacity,'Use one standard capacity for all classes'))add(question('class_capacity_limit','Standard capacity limit','What is the exact maximum number of bookings allowed for each class?','The fixed class limit determines when the booking page becomes full.',[['Admins configure the standard limit','Provide a capacity setting in administration.'],['Limit every class to 12 customers','Apply a standard twelve-person booking limit.']],['class_capacity']));
    add(question('waitlist_policy','Full classes','What should happen when a class reaches capacity?','The developer must know whether to reject additional bookings or manage a waiting list.',[['Show the class as full and stop new bookings','Customers can choose another available session.'],['Offer a waiting list','Define the rule for offering a place when someone cancels.']]),['waitlist','full_class_handling','capacity_overflow','booking_capacity_rules'],/\b(?:waitlists?|waiting list|class (?:is|reaches) full|when.*class.*full|reach(?:es)? (?:maximum )?capacity)\b/i);
    add(question('class_schedule_management','Class schedule management','How will staff create and update class schedules and trainer assignments?','Clarify recurring classes, one-off sessions and exceptions.',[['Staff create recurring classes and edit individual sessions','Include trainer assignment, time, capacity and cancellation controls.'],['Staff enter each session manually','Simpler scheduling without recurring series.']]),['schedule_management','class_schedule','trainer_schedule'],/\b(?:manage|create|update|edit)\b.*\b(?:class schedule|scheduled sessions|trainer assignment)\b/i);
    add(question('cancellation_policy','Cancellation and rescheduling','What is the cancellation and rescheduling cutoff for customers?','Clarify the time limit, how places are released and whether staff handle exceptions.',[['Customers manage changes until 24 hours before class','Release the place and allow another eligible booking.'],['Staff handle all cancellations and changes','Record cancellation requests and approve changes manually.']]),['booking_changes','rescheduling','cancellation'],/\b(?:cancel|reschedul)\w*\b.*\b(?:policy|cutoff|deadline|allow|when|how)\b|\b(?:policy|cutoff|when|how)\b.*\b(?:cancel|reschedul)\w*\b/i);
    if(isChoice(answers.waitlist_policy,'Offer a waiting list'))add(question('waitlist_offer','Waiting list offer rules','How should the next waiting customer receive and accept a freed place?','Specify priority and any time limit on accepting the offer.',[['Offer by signup order and hold for 30 minutes','Notify the next customer, then offer the place to the next person if it expires.'],['Staff manually offer places','Staff manage the queue and confirm replacement bookings.']],['waitlist_policy']));
  }
  if(plans){
    add(question('membership_plan_terms','Membership plan terms','What plan prices, validity periods and included class allowances should the site support?','A plan needs a price, duration and entitlement rule before purchases can be implemented.',[['Admins configure each plan’s price, duration and class allowance','Allow multiple membership plans with editable terms.'],['Fixed plans supplied before development','Enter the actual plan prices, terms and allowances using Other.']]),['membership_plans','plan_pricing','membership_pricing','plan_configuration'],/\b(?:plan|membership)\b.*\b(?:price|pricing|allowance|credits|duration|validity)\b/i);
    add(question('membership_renewal','Membership renewal and expiry','How should membership renewals and expired plans work?','Decide whether renewals are automatic, and what access an expired membership receives.',[['Customers renew manually; expired plans lose booking benefits','Keep the account and history while blocking member-only entitlements.'],['Automatically renew until cancelled','Subscription billing and failed-renewal handling are required.']]),['renewal_rules','membership_expiry','subscription_renewal'],/\b(?:renew|renewal|expiry|expire)\w*\b.*\b(?:membership|plan|subscription)\b|\b(?:membership|plan|subscription)\b.*\b(?:renew|renewal|expiry|expire)\w*\b/i);
    if(isChoice(answers.membership_plan_terms,'Fixed plans supplied before development'))add(question('membership_plan_configuration','Fixed membership plans','What are the exact plan names, prices, validity and class allowances?','Enter the plan table using Other, or let staff configure plans.',[['Admins configure plans and prices','Include controls for plan pricing, duration and included classes.']],['membership_plan_terms']));
    if(group)add(question('membership_booking_eligibility','Membership and class access','How does a membership plan affect who can book a class?','Clarify included class credits, nonmember purchases and eligibility.',[['Members use included class credits; others buy a single class','Validate remaining credits before confirming eligible bookings.'],['Members get unlimited eligible classes; others purchase single classes','Check active membership and class eligibility at booking time.'],['All classes are bought separately; membership provides a discount','Calculate the agreed discount for valid memberships.']],['membership_plan_terms']),['booking_entitlements','membership_benefits','class_eligibility'],/\b(?:membership|members|plan)\b.*\b(?:credits|entitlements|eligibility|class access|included classes)\b/i);
    if(!paid&&!latestPayment)add(question('payment','Membership and class payment','How should customers purchase membership plans and any paid classes?','Choose the payment method and whether purchase happens on the website.',[['Pay online','Include payment integration and payment status handling.'],['Pay in person','Staff record payment before activating paid membership benefits.']],['membership_plan_terms']),['payment_method','payment_flow','payment_processing'],/\b(?:how.*(?:pay|payment)|payment method|purchase.*membership)\b/i);
  }
  if(paid){
    if(!/\b(?:Stripe|Razorpay|PayPal|Square|PayU|Cashfree)\b/i.test(description))add(question('payment_provider','Online payment provider','Which payment service should the website use?','The developer needs a provider that supports the required payment types and region.',[['Use an existing payment-provider account','Provide the chosen service and access during implementation.'],['Developer proposes a suitable provider for approval','Include provider setup and integration in the scope.']]),['payment_gateway','gateway','payment_integration'],/\b(?:payment|checkout)\s+(?:provider|gateway|processor)\b/i);
    if(isChoice(answers.payment_provider,'Use an existing payment-provider account'))add(question('existing_payment_provider','Existing payment account','Which payment provider is already configured for the business?','Confirm the provider name and availability of an integration account.',[['Stripe','Use the business’s Stripe account.'],['Razorpay','Use the business’s Razorpay account.'],['PayPal','Use the business’s PayPal account.']],['payment_provider']));
    if((group||plans)&&!/\b(?:failed|pending|unsuccessful) payments?\b[^.]*\b(?:retry|release|expire|cancel|not activate)\b/i.test(description))add(question('payment_failure','Payment failure handling','What should happen if an online payment fails or stays pending?','Unsuccessful payments must have an explicit impact on booking places and membership activation.',[['Activate only after successful payment; release unsuccessful bookings','Keep unpaid orders inactive and permit the customer to retry.'],['Staff review pending payments manually','Track pending status and require staff confirmation before activation.']]),['failed_payment','payment_status','payment_failure_rule'],/\b(?:failed|pending|unsuccessful)\b.*\bpayment\b|\bpayment\b.*\b(?:fail|pending)\w*\b/i);
    if(group&&!/\b(?:refund|non-refundable)\b[^.]*\b(?:within|after|before|no|full|partial|automatically|manual)\b/i.test(description))add(question('refund_policy','Paid booking refunds','What happens to a payment when a customer cancels a paid class?','Clarify refunds or credits and whether staff approve them.',[['Refund eligible cancellations; staff approve refunds','Track payment and refund status for approved cancellations.'],['Return a class credit for eligible cancellations','Restore the entitlement according to the agreed cutoff.'],['No refunds for cancelled classes','Make the no-refund rule clear before purchase.']],['cancellation_policy']),['refunds','cancellation_refund'],/\brefund\w*\b/i);
  }
  if(has(/\b(?:attendance|check-ins?|check in)\b/i))add(question('attendance_workflow','Attendance tracking','How will staff or trainers record attendance for each scheduled class?','Decide how check-in and no-show records are collected.',[['Staff or trainer manually marks present, absent or no-show','Record attendance against the scheduled booking.'],['Customers check in using a code or QR scan','Add a check-in mechanism and verification.']]),['attendance','check_in','attendance_management'],/\b(?:attendance|check-in)\b.*\b(?:record|mark|track|manage|how)\b/i);
  if(has(/\b(?:email notifications?|send emails?|notify|notifications?|reminders?)\b/i))add(question('notification_events','Notification triggers','Which events should trigger customer and staff notifications?','Clarify the messages beyond any confirmation already requested.',[['Booking confirmation, changes, cancellations and reminders','Send messages at each booking event and before class.'],['Booking events and membership renewal or expiry notices','Include membership lifecycle emails and booking updates.'],['Only booking confirmation and cancellation emails','Keep notifications limited to the essential events.']]),['notifications','email_notifications','notification_rules','reminder_policy'],/\b(?:notification|email|reminder)\w*\b.*\b(?:when|trigger|events|which|send)\b|\b(?:when|trigger|which)\b.*\b(?:notification|email|reminder)\w*\b/i);
  if(has(/\b(?:revenue reports?|sales reports?|financial reports?|analytics dashboard)\b/i))add(question('revenue_reporting','Revenue report requirements','What revenue information and exports should the admin be able to view?','Clarify the reporting breakdown and date filters.',[['Revenue by date range, payment status and purchase type, with CSV export','Show class and membership revenue separately and record refunds.'],['Summary totals with date filters only','Provide a simpler dashboard without detailed export.']]),['reports','revenue_reports','reporting','analytics'],/\b(?:revenue|sales|financial)\b.*\b(?:reports?|dashboard|export|metrics)\b/i);
  if(accounts&&has(/\b(?:existing|current)\b/i)&&has(/\b(?:spreadsheet|CSV|member records)\b/i)&&!/\b(?:no import|without migration)\b/i.test(description))add(question('migration_access','Existing account activation','How should existing spreadsheet members gain access to their accounts?','Imported records need a safe way for members to claim or activate access.',[['Import records and email each member a secure account activation link','Preserve membership records without importing passwords.'],['Staff import records and manually invite members','Staff control invitations and activation.']],['member_import']),['member_activation','account_migration','import_existing_accounts'],/\b(?:import|migration|existing members)\b.*\b(?:activate|activation|accounts?|invite)\b/i);
}

export function dependentQuestions(description,answers,plan) {
  const relevant=[];
  const goal=[answers.visitor_goal,answers.project_goal,answers.visitor_goal_clarify,answers.channel_clarify].filter(isConfirmedAnswer).join(' ');
  const projectContext=`${positiveProjectDescription(description)} ${goal}`;
  const booking=needsBookingWorkflow(projectContext,answers);
  const ordering=includesPositiveChoice(projectContext,/\b(?:order|orders|ordering|sell|purchase|checkout|e-commerce|ecommerce|cakes?)\b/i)||(!booking&&includesPositiveChoice(projectContext,/\b(?:shop|store)\b/i));
  const tutoring=/\b(?:tutor|tutoring|lesson|lessons|students)\b/i.test(projectContext);
  const enquiry=/\b(?:enquir|inquir|quote|lead)\w*\b/i.test(projectContext);
  const membership=/\b(?:member(?:s|ships?)?|member-only|annual dues|club portal)\b/i.test(description)&&/\b(?:register|registration|dues|approve|portal|accounts?|login|membership plans?)\b/i.test(description);
  const group=groupClassBooking(projectContext);
  const bakery=/\b(?:bakery|cake|cakes)\b/i.test(description);
  const base=questions(bakery,answers.channel);
  const find=id=>({...base.find(q=>q.id===id),dependsOn:id==='details'?['channel']:[]});
  const covered=(ids,pattern)=>[...plan,...relevant].some(q=>ids.includes(q.id)||(pattern&&pattern.test(`${q.label} ${q.question}`)));
  const add=(q,ids=[],pattern)=>{if(!questionIsObsolete(q,answers)&&!descriptionCoversQuestion(description,q)&&!covered([q.id,...ids],pattern))relevant.push(q)};
  if(vagueDescription(description)){
    add(businessQuestion,['business_type','business_description','industry','business_context'],/\b(?:what (?:does|type of|kind of|is your) (?:your )?business|nature of (?:your|the) business|business (?:type|activity|industry))\b/i);
    add(purposeQuestion,['project_goal','website_goal','primary_purpose','website_purpose'],/\b(?:main goal|main purpose|primary goal|primary purpose|visitor goal|most important thing.*visitor)\b/i);
    if(goal){
      add(find('pages'),['page_list','page_structure'],/\b(?:website structure|page count|which pages|how many pages|website.*sections)\b/i);
      add(find('content'),['content_ownership','content_readiness','website_materials'],/\b(?:who.*provide.*(?:content|text|images)|content ownership|content readiness)\b/i);
    }
  }
  if(membership){
    for(const q of membershipQuestions(description)){
      const equivalents={member_fields:['registration_fields','signup_fields','member_data'],member_access:['user_roles','access_control','role_permissions','member_permissions'],approval_workflow:group?['member_approval','membership_approval','account_activation']:['member_approval','confirmation'],membership_dues:['dues_rules','renewal','annual_fee','membership_fees'],payment:['payment_method'],member_import:['data_import','member_data_import','data_migration','member_records','migration','migration_strategy'],event_management:['events','event_features','rsvp']};
      const patterns={member_fields:/\b(?:fields|information|details)\b.*\b(?:register|registration|sign up|membership)\b|\b(?:register|registration|sign up)\b.*\b(?:fields|information|details)\b/i,member_access:/\b(?:roles|permissions|access control|who can access|what can members|who may access)\b/i,approval_workflow:/\b(?:approve|approval|review)\b.*\b(?:member|register|registration)\b|\b(?:member|registration)\b.*\b(?:approve|approval|review)\b/i,membership_dues:/\b(?:dues|fee)\b.*\b(?:renew|renewal|amount|expire|cycle|date)\b|\b(?:renew|renewal|amount|expire)\b.*\b(?:dues|membership|fee)\b/i,payment:/\b(?:collect|payment|bank transfer|card)\b.*\b(?:dues|membership|payment)\b/i,member_import:/\b(?:handle importing|which (?:existing )?(?:members|records)|what (?:member|membership) (?:records|data)|import (?:existing|active|historical)|migrate (?:active|existing)|member data import(?! format))\b/i,event_management:/\b(?:RSVP|publish.*events|event.*calendar|event management)\b/i};
      add(q,equivalents[q.id]||[],patterns[q.id]);
    }
    if(isConfirmedAnswer(answers.membership_dues)&&/\b(?:fixed annual dues|annual dues from)\b/i.test(answers.membership_dues)&&!/[0-9]/.test(answers.membership_dues))add({id:'dues_configuration',label:'Dues amount and renewal date',question:'What exact dues amount and renewal schedule should the system use?',context:'You can supply the amount and renewal date in your own words or have admins configure them.',choices:[choice('Admins configure dues and renewal settings','Provide admin controls for the amount, renewal date and expiry behavior.')],dependsOn:['membership_dues']},['dues_amount','renewal_details'],/\b(?:exact|configure|settings)\b.*\b(?:dues|renewal)\b/i);
  }
  if(!group&&((!membership&&(ordering||booking||enquiry))||(membership&&booking))){
    if(ordering&&!covered(['channel','order_method','ordering_method','purchase_flow'],/\b(?:order method|ordering channel|how (?:should|will|can) (?:customers|visitors) (?:order|place))\b/i))add(find('channel'));
    if((ordering||booking||enquiry)&&!covered(['details','order_fields','booking_fields','customer_fields','enquiry_fields'],/\b(?:details|information|fields)\b.*\b(?:order|customer|student|booking|enquir|visitor)\w*\b|\b(?:order|customer|student|booking|enquir|visitor)\w*\b.*\b(?:details|information|fields)\b/i)) {
      const details=find('details');if(booking){details.label='Booking details';details.question=tutoring?'What information should students provide when requesting a lesson?':'What information should customers provide when requesting an appointment?';details.context='Decide which fields are required before a booking can be processed.';details.choices=tutoring?[choice('Student name, email and preferred time','Collect essential booking information.'),choice('Name, contact details, subject and learning goals','Collect context to prepare the lesson.')]:[choice('Name, contact details and preferred time','Collect essential booking information.'),choice('Name, contact details, service and preferred time','Capture the selected service and appointment details.')]};add(details);
    }
    if(ordering||booking){
      if(!covered(['confirmation','confirmation_rule','reservation_rule','booking_confirmation','order_confirmation'],/\b(?:confirm|confirmation|reserve|reservation|double book|double-book)\w*\b.*\b(?:manual|automatic|staff|first|instant|two|who|when)\b|\b(?:manual|automatic|staff|first|instant|two)\b.*\b(?:confirm|confirmation|reserve|reservation|booking)\w*\b/i))add(find('confirmation'));
      if(!covered(['payment','payment_method','payment_flow'],/\b(?:payment method|how.*pay|collect payments?|pay.*booking|pay.*order)\b/i))add(find('payment'));
    }
    if(booking){
      if(!covered(['calendar_sync','availability','availability_management','calendar_integration','availability_rules'],/\b(?:calendar.*sync|availability|schedule.*manage|available.*times)\b/i)){
        add({id:'availability',label:'Availability',question:tutoring?'How will the website know which lesson times are available?':'How will the website know which appointment times are available?',context:'The developer needs the source of available times and blocked periods.',choices:[choice('Use an existing calendar','Agree on calendar connection and update behavior.'),choice('Staff manage available slots','Provide a way for staff to update availability.')],dependsOn:['channel']});
      }
      add({id:'booking_duration',label:'Session duration',question:'How long is each session and is a buffer needed between bookings?',context:'Slot duration affects the booking calendar and double-booking prevention.',choices:[choice('Fixed-length sessions',tutoring?'Specify the standard lesson duration.':'Specify the standard appointment duration.'),choice('Multiple session lengths','The booking flow must support different durations.')],dependsOn:[]},['slot_duration','lesson_duration'],/\b(?:duration|length|buffer|how long)\b/i);
      add({id:'cancellation_policy',label:'Booking changes',question:tutoring?'How should students cancel or reschedule a booking?':'How should customers cancel or reschedule a booking?',context:'The developer needs to know what happens after a booking is created.',choices:[choice(tutoring?'Students manage changes themselves':'Customers manage changes themselves','Agree on the cancellation deadline and available replacement slots.'),choice('Staff handle changes manually','Staff review requests and update the booking.')],dependsOn:[]},['rescheduling','booking_changes','cancellation'],/\b(?:cancel|reschedul|booking changes)\w*\b/i);
      if(isChoice(answers.booking_duration,'Fixed-length sessions')||isChoice(answers.booking_duration,'Multiple session lengths'))add({id:'session_time_options',label:'Exact session times',question:'Which session durations and buffers should the booking calendar use?',context:'Enter your exact timings, or confirm that staff can configure them.',choices:[choice('Staff configure durations and buffers','Build the calendar with editable session lengths and buffer settings.'),choice('60-minute sessions without a buffer','Publish one fixed standard session length.')],dependsOn:['booking_duration']});
    }
    if(ordering&&!pickupOnly(answers)&&(includesPositiveChoice(answerFor(answers,fulfilmentIds),/\b(?:delivery|shipping)\b/i)||includesPositiveChoice(description,/\b(?:deliver|delivery|shipping)\b/i))){
      add({id:'delivery_area',label:'Delivery coverage',question:'Which locations can customers order delivery to?',context:'Delivery coverage determines address validation and availability.',choices:[choice('Defined local area','Specify covered neighborhoods or a delivery radius.'),choice('All addresses in the city','Agree on city boundaries and any restrictions.')],dependsOn:[]},['delivery_coverage','shipping_area'],/\b(?:delivery|shipping)\b.*\b(?:area|radius|locations|coverage)\b|\b(?:area|radius|locations|coverage)\b.*\b(?:delivery|shipping)\b/i);
      add({id:'delivery_fee',label:'Delivery charges',question:'How should delivery charges be calculated?',context:'The delivery price affects the order total displayed to customers.',choices:[choice('Flat delivery charge','Confirm the fixed charge with the developer.'),choice('Charge depends on location or order size','Define how the charge is calculated.'),choice('Free delivery','The website does not collect a delivery charge.')],dependsOn:['delivery_area']},['shipping_fee','delivery_pricing','shipping_cost'],/\b(?:delivery|shipping)\b.*\b(?:fee|charges|cost|price)\b|\b(?:fee|charges|cost|price)\b.*\b(?:delivery|shipping)\b/i);
      if(isChoice(answers.delivery_fee,'Flat delivery charge')||isChoice(answers.delivery_fee,'Charge depends on location or order size'))add({id:'delivery_fee_details',label:'Delivery fee amount or rules',question:'What is the exact delivery charge or the rule used to calculate it?',context:'Enter a known fee or formula, or confirm that staff should configure these rates.',choices:[choice('Staff configure delivery rates','The developer must include controls for the agreed delivery fee rules.')],dependsOn:['delivery_fee']});
    }
  }
  if(/\b(?:ASAP|as soon as possible|urgent|soon|quickly)\b/i.test(description)&&/\b(?:launch|live|deadline|ASAP|website)\b/i.test(description))add({...find('deadline'),clarity:'unclear'},['launch_timeline','launch_timeframe','launch_timing','timeline'],/\b(?:launch|go.live|deadline)\b.*\b(?:timing|timeframe|date|deadline|when|timeline)\b|\bwhen\b.*\b(?:launch|live)\b/i);
  requestedFeatureQuestions(description,answers,add);
  if(isChoice(answers.pages,'Multi-page website')) {
    const portfolio=/\b(?:portfolio|galler(?:y|ies)|photograph(?:er|y))\b/i.test(description);
    relevant.push({id:'page_list',label:'Website sections',question:'Which pages should be included in the website?',context:'A clear page list lets the developer estimate the actual layout and content work.',choices:portfolio?[choice('Home, portfolio, about, and contact','Keep the focus on the work and enquiries.'),choice('Home, separate galleries, services, about, and contact','Organize the portfolio into its major categories.')]:[choice('Home, about, services, and contact','A standard informational website structure.'),choice('Home and a dedicated page for each major service or feature','More content and navigation are needed.')],dependsOn:['pages']});
  }
  return mergeQuestionPlans(plan,[...relevant,...uncertaintyQuestions(answers,plan)]).slice(plan.length);
}

function membershipQuestions(description) {
  const manualApproval=/\b(?:admins?|staff|committee)\b.{0,35}\bapprove\b|\bmanual\s+(?:member(?:ship)?\s+)?approval\b/i.test(description);
  const classStudio=groupClassBooking(description);
  const plans=/\b(?:membership plans?|subscriptions?|membership packages?|class passes?)\b/i.test(description);
  const result=[
    {id:'member_fields',label:'Member registration',question:'What information is required when a member registers?',context:'The developer needs to know the registration fields.',choices:[choice('Name, email and contact number','Collect essential contact information.'),choice('Contact details and membership information','Include relevant membership details.')],dependsOn:[]},
    {id:'member_access',label:'Member and admin access',question:classStudio?'Which actions should customers, trainers, staff and administrators each be able to perform?':'What should members be able to access and what actions should admins control?',context:'Clarify the permissions for public visitors, members and administrators.',choices:classStudio?[choice('Customers see their own account; trainers see assigned classes; staff manage bookings; admins manage all','Separate permissions for customer, trainer, staff and admin actions.'),choice('Customers see their own accounts; trainers and staff share operational access; admins manage reports and users','Define shared staff permissions with restricted administrator controls.')]:[choice('Members view their own membership and events; admins manage members','Keep member data private and admin actions restricted.'),choice('Members also access shared club resources; admins manage visibility','Support member-only content with permission rules.')],dependsOn:[]},
    {id:'approval_workflow',label:'Membership approval',question:'What should happen after someone registers?',context:'Determine when the person receives active membership access.',choices:manualApproval?[choice('Admins review and approve each registration','Keep registrations pending until the admin approves.'),choice('Admins approve after verifying payment','The workflow must record payment verification before approving access.')]:[choice('Admins review and approve registration','The site must keep new registrations pending until approved.'),choice('Activate membership automatically after verification','Agree on the verification rule before granting access.')],dependsOn:['member_fields']}
  ];
  if(!plans&&/\b(?:dues?|fees?|pay|payments?|paid)\b/i.test(description))result.push({id:'membership_dues',label:'Dues and renewals',question:'How are membership dues calculated and when does membership renew?',context:'Define the amount, renewal date, and what happens when membership expires.',choices:[choice('Fixed annual dues on a common renewal date','Confirm the amount, renewal date and expiry behavior.'),choice('Annual dues from the date each member joins','Confirm the amount and individual renewal rules.')],dependsOn:[]},{id:'payment',label:'Dues payment',question:'How should the club collect and verify dues?',context:'The chosen method determines whether payment integration or manual verification is required.',choices:[choice('Pay online','Integrate payment and record its status.'),choice('Manual bank transfer or offline verification','Admins need to record and confirm payment.')],dependsOn:[]});
  if(/\b(?:existing|current|import|migrate|spreadsheet)\b/i.test(description))result.push({id:'member_import',label:'Existing member records',question:'Which existing member records should be imported?',context:'Clarify the migration scope before development.',choices:[choice('Active members and essential contact information','Import only the records needed to continue current memberships.'),choice('Active members and historical membership records','Agree on the source data and migration fields.')],dependsOn:['member_fields']});
  if(/\bevents?\b/i.test(description))result.push({id:'event_management',label:'Club events',question:'What should members be able to do with published events?',context:'Event interaction changes the scope of the member portal.',choices:[choice('View event details and calendar','Publish information without registration.'),choice('View events and RSVP','Track attendance and member responses.')],dependsOn:['member_access']});
  return result;
}

export function applyAdaptiveDecision(answers,plan,id,value) {
  const changed=answers[id]!==value;
  const next=applyDecision(answers,id,value);
  if(changed)for(const affected of affectedQuestionIds(plan,[id]))delete next[affected];
  return next;
}

export function requestObservations(description) {
  const observations = [];
  const matches = [
    [/\b(?:order|orders|ordering|book|booking|reserve|request)\b/i, 'Ordering or booking flow needs clarification.'],
    [/\b(?:modern|beautiful|professional|clean|simple)\b/i, 'Design preference needs a specific example or choice.'],
    [/\b(?:ASAP|urgent|soon|quickly)\b/i, 'Launch timing needs an agreed deadline.'],
    [/\b(?:pay|payment|checkout|pickup)\b/i, 'Payment method needs explicit confirmation.']
  ];
  for (const [pattern, question] of matches) {
    const match = description.match(pattern);
    if (match&&includesPositiveChoice(description,pattern)) observations.push({phrase:match[0], question});
  }
  if (!/\b(?:photos?|images?|copy|content|menu|prices?)\b/i.test(description)) observations.push({phrase:null, question:'Who supplies the website content?'});
  return observations;
}
