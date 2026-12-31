import {questionsForBrief, isChoice, isOnlineCheckout, isWhatsAppChannel, isWebsiteForm, isConfirmedAnswer,businessDetailFields} from './decisions.js';
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]));
const sentence=value=>/[.!?]$/.test(String(value).trim())?String(value).trim():`${String(value).trim()}.`;

function agreedBehavior(id, value, bakery, answers) {
  const examples = {
    pages: {'One-page website':'Present the agreed website content on one scrolling page.', 'Multi-page website':answers.page_list?`Organize the agreed content across multiple pages: ${sentence(answers.page_list)}`:'Organize the agreed content across multiple pages; the final page list needs to be agreed.'},
    channel: {'WhatsApp':'Open a WhatsApp draft for the customer to review and send.', 'Website form':'Collect the request through a form; staff monitor submissions.', 'Online checkout':'Provide an online checkout for the customer.'},
    details: {'Cake name only':'Include the selected cake name.', 'Cake name and quantity':'Include the selected cake name and quantity.', 'Cake name and size':'Include the selected cake name and size.', 'Cake name, size and contact details':'Include the selected cake, size and customer contact details.', 'Cake name, quantity and pickup details':'Include the selected cake, quantity and pickup information.', 'Name and contact details':'Collect the customer name and contact details.', 'Name, contact details and request details':'Collect the customer name, contact details and request information.'},
    confirmation: {'Staff confirm availability':'Staff check availability before confirming a request. A submitted request does not reserve availability.', 'First request reserves it':'The first request reserves availability immediately; prevent a duplicate reservation.'},
    payment: {'Pay at pickup':'Collect payment at pickup. Online payment integration is outside the agreed payment scope.', 'Pay online':'Include online payment and payment status handling.', 'No payment required':'No payment is needed for the request.'},
    content: {'Client supplies content':bakery?'The client supplies cake photos, descriptions and prices.':'The client supplies the website copy, images and other content.', 'Developer creates content':'The developer creates website content as part of the scope.', 'Shared responsibility':'Content ownership is shared; agree who supplies each individual item.'},
    deadline: {'Within 2 weeks':'Target a launch within two weeks; confirm the exact date.', 'Within 1 month':'Target a launch within one month; confirm the exact date.', 'Flexible deadline':'Agree on a flexible launch schedule with the developer.'},
    design: {'Clean and minimal':'Use a clean layout, restrained colors and clear typography.', 'Warm and friendly':'Use inviting colors, approachable typography and photography.', 'Bold and modern':'Use strong contrast, large typography and expressive imagery.'}
  };
  const match = Object.entries(examples[id] || {}).find(([name]) => isChoice(value, name));
  return match ? match[1] : value;
}

export function briefSections(description, answers, plan) {
  const bakery = /bakery|cake/i.test(description);
  const list = questionsForBrief(description,answers,plan);
  const confirmed = list.filter(question => isConfirmedAnswer(answers[question.id])).map(question => ({
    id:question.id, label:question.label, answer:answers[question.id], behavior:agreedBehavior(question.id, answers[question.id], bakery,answers)
  }));
  const open = list.filter(question => !isConfirmedAnswer(answers[question.id])).map(question=>({...question,reply:answers[question.id]||null}));
  const tests = [];
  const statements=description.split(/(?<=[.!?])\s+|\n+/).map(value=>value.trim()).filter(Boolean);
  const sourceRequirements=list.length===0||statements.length>=5&&description.length>=350?statements:[];
  if(list.length===0)for(const requirement of sourceRequirements){tests.push(`Check the delivered project against the stated requirement: ${sentence(requirement)}`)}
  const a = Object.fromEntries(Object.entries(answers).filter(([,answer])=>isConfirmedAnswer(answer)));
  if (isChoice(a.channel,'WhatsApp')) {
    tests.push(bakery && isChoice(a.details,'Cake name and size')
      ? 'Select a large chocolate cake and tap Order. The WhatsApp draft contains the chocolate cake name and large size. The customer can review it before sending.'
      : `Tap the request button. It opens a WhatsApp draft for review before sending.${a.details ? ` Verify the draft includes the agreed customer details: ${sentence(a.details)}` : ''}`);
  }
  else if (isWhatsAppChannel(a.channel)) tests.push(`Verify the customer can place a request through the agreed WhatsApp ordering option.${a.details ? ` Check the agreed customer details: ${sentence(a.details)}` : ''}`);
  if (isWebsiteForm(a.channel)) tests.push(`Submit a website enquiry and verify the request is received.${a.details ? ` Verify the agreed fields are present: ${sentence(a.details)}` : ''}`);
  if (isOnlineCheckout(a.channel)) tests.push(`Open checkout and verify the customer can proceed through the purchase interface.${a.details ? ` Verify the agreed fields: ${sentence(a.details)}` : ''}`);
  if (isChoice(a.payment,'Pay online')) tests.push('Verify an online payment is recorded and its status is displayed.');
  if (isChoice(a.confirmation,'Staff confirm availability')) tests.push(`Two customers request ${bakery?'the last cake':'the same item or slot'}. Each sees a request acknowledgement; neither request is shown as confirmed until staff check availability. Sending the request does not reserve it.`);
  if (isChoice(a.confirmation,'First request reserves it')) tests.push('The first request reserves availability; a second request for the same item or slot cannot reserve it.');
  if (isChoice(a.payment,'Pay at pickup')) tests.push('Verify that payment is collected at pickup and the website does not require an online payment.');
  if (isChoice(a.payment,'No payment required')) tests.push('Verify that the request can be completed without payment.');
  if (isChoice(a.pages,'One-page website')) tests.push('Verify the agreed content is available on a single scrolling page.');
  // A complex description contains requirements even when no additional question
  // was needed for them. Include scenario checks for explicitly requested features.
  if(sourceRequirements.length&&list.length){
    const scope=description.split(/(?<=[.!?])\s+|\n+/).filter(value=>!/^\s*(?:no|without)\b/i.test(value)).join(' ');
    const has=pattern=>pattern.test(scope);
    const classBooking=has(/\b(?:book|bookings?|reservations?)\b/i)&&has(/\b(?:group classes|classes|class schedules?)\b/i)&&!/\b(?:no online booking|phone only)\b/i.test(a.channel||'');
    if(classBooking&&has(/\b(?:capacity|limited places|limited spots)\b/i))tests.push('Attempt concurrent bookings for the final available class place. Verify the configured capacity cannot be exceeded and the full-class behavior follows the agreed rule.');
    if(classBooking&&has(/\b(?:cancel|reschedule)\w*\b/i))tests.push('Cancel and reschedule a class booking according to the agreed cutoff. Verify places, booking history and any credits or payments are updated consistently.');
    if(has(/\b(?:own account|own information|own bookings|their own account information)\b/i))tests.push('Sign in as two different customers. Verify each can view only their own account, membership and bookings, and cannot access the other customer’s data.');
    if(has(/\b(?:membership plans?|memberships?)\b/i)&&has(/\b(?:online payments?|pay online)\b/i)&&!/\b(?:pay at pickup|no online payment|pay in person)\b/i.test(a.payment||''))tests.push('Purchase a membership plan and verify successful payment, activation, validity and class benefits follow the agreed terms. Verify an unsuccessful payment does not activate membership.');
    if(classBooking&&has(/\b(?:single classes|single class|individual class)\b/i)&&has(/\bonline payments?\b/i))tests.push('Purchase a single class and verify payment status, booking confirmation and available capacity agree.');
    if(has(/\b(?:class schedules?|trainer assignments?)\b/i)&&has(/\b(?:staff|admin|trainers?)\b/i))tests.push('As authorized staff, create or edit a scheduled class, assign a trainer, and verify customer-facing times and availability update.');
    if(has(/\battendance\b/i))tests.push('Record attendance for a scheduled class and check that attendance is linked to the correct customer, booking and session.');
    if(has(/\b(?:admin|administrator)\b[^.]*\b(?:add|manage)\b[^.]*\btrainers?\b/i))tests.push('As an administrator, add or update a trainer. Verify unauthorized users cannot perform administrative actions.');
    if(has(/\b(?:revenue reports?|sales reports?)\b/i))tests.push('Compare revenue reports against sample class and membership payments. Verify totals, refunds and the agreed date filters or exports.');
    if(has(/\b(?:email notifications?|confirmations?)\b/i)&&confirmed.some(item=>/notification|reminder|email/i.test(item.label)))tests.push('Trigger the agreed notification events and verify the intended recipient receives the correct booking or membership information.');
    if(has(/\b(?:spreadsheet|CSV)\b/i)&&confirmed.some(item=>/import|migration|existing member records/i.test(item.label)))tests.push('Import a sample spreadsheet of existing member records. Verify the agreed fields and membership status are retained and accounts are activated through the agreed workflow.');
    if(has(/\b(?:mobile-friendly|mobile responsive|responsive design)\b/i))tests.push('Review the main public and customer account workflows on mobile and desktop layouts.');
  }
  for(const item of confirmed){if(!['pages','channel','details','confirmation','payment','content','deadline','design'].includes(item.id))tests.push(`Verify the implemented behavior for ${item.label.toLowerCase()} matches the confirmed requirement: ${sentence(item.answer)}`)}
  return {confirmed, open, tests, sourceRequirements,total:list.length, summary:list.length===0?'The original client description defines the scope. No additional clarification was needed.':confirmed.map(item=>item.behavior===item.answer?`${item.label}: ${sentence(item.answer)}`:sentence(item.behavior)).join(' ')};
}

export function businessDetailRows(details={}){
  return businessDetailFields.filter(field=>typeof details?.[field.id]==='string'&&details[field.id].trim()).map(field=>({label:field.label,value:details[field.id]}));
}

function businessDetailMarkup(details){
  const rows=businessDetailRows(details);
  return rows.length?`<section class="report-preview business-summary"><h3>Additional business information</h3><dl>${rows.map(row=>`<dt>${escape(row.label)}</dt><dd>${escape(row.value)}</dd>`).join('')}</dl></section>`:'';
}

export function reportPreview(description, answers, plan,businessDetails) {
  const {summary, tests} = briefSections(description, answers, plan);
  return `<section class="report-preview"><h3>Client summary</h3><p>${escape(summary || 'No decisions have been confirmed yet.')}</p><h3>Acceptance checks</h3>${tests.length ? `<ul>${tests.map(test => `<li>${escape(test)}</li>`).join('')}</ul>` : '<p>Additional agreed behavior is needed to define acceptance checks.</p>'}</section>${businessDetailMarkup(businessDetails)}`;
}

export function buildReport(description, answers, plan, assessmentComplete=true,assessmentMode='local',businessDetails) {
  const {confirmed, open, tests, summary,total,sourceRequirements} = briefSections(description, answers, plan);
  const rows = confirmed.map(item => `<article class="report-item"><h3>${escape(item.label)}</h3><p>${escape(item.behavior)}</p><small>Source reply: ${escape(item.answer)}</small></article>`).join('');
  return `<h1>BriefReady · Project brief</h1><p>Client-approved project requirements</p><h2>Original request</h2><p>${escape(description)}</p>${businessDetailMarkup(businessDetails)}<h2>Client summary</h2><p>${escape(summary || 'No decisions have been confirmed yet.')}</p><h2>Developer checklist</h2>${sourceRequirements.length?`<h3>Original requested scope</h3><ul>${sourceRequirements.map(requirement=>`<li>${escape(requirement)}</li>`).join('')}</ul><p>Source: original client description. Confirmed decisions reflect any subsequent revisions.</p>`:''}${rows || (sourceRequirements.length?'':'<p>No confirmed items yet.</p>')}<h2>Acceptance checks</h2>${tests.length ? `<ul>${tests.map(test=>`<li>${escape(test)}</li>`).join('')}</ul>` : '<p>Additional agreed behavior is needed to define acceptance checks.</p>'}<h2>Open questions &amp; readiness</h2><p>${total?`${confirmed.length} of ${total} decisions answered.`:'No additional clarification questions were required.'} ${!assessmentComplete?'Clarification is still in progress. ':assessmentMode==='ai'?'AI clarity review completed. ':'Local clarity checks completed. '}${open.length?'Open questions may affect the quote and delivery date.':'Checklist coverage is complete; confirm project-specific dependencies before agreeing a fixed quote.'}</p><ul>${open.map(q=>`<li><strong>${escape(q.label)}:</strong> ${escape(q.question)}${q.reply?`<br><small>Client reply (undecided): ${escape(q.reply)}</small>`:''}</li>`).join('') || `<li>${total?`All ${total} questions have an answer.`:'All stated requirements are available in the approved description.'}</li>`}</ul>`;
}
