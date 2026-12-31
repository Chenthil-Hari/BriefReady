import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, rm, rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {EXAMPLE, questions, applyDecision, conflictFor, resolveConflict, validateBrief, requestObservations,localPlan,mergeQuestionPlans,applyAdaptiveDecision,validateQuestionPlan,dependentQuestions,isConfirmedAnswer,normalizePlannerQuestions,filterRepeatedClarifications,unresolvedConflict,reviseQuestionPlan,questionIsObsolete,missingBusinessDetails,requirementsChecklist} from '../decisions.js';
import {briefSections, buildReport, reportPreview} from '../report.js';
import {validateSuggestions, requestAlternatives, suggestionFailure, SuggestionServiceError,requestPlan,validatePlanningResponse} from '../suggestions.js';
import {createBriefPdf} from '../pdf.js';
import {demoProjects,createDemoProject,approveDemoProject,getDemoProject,deleteDemoProject,resetDemoProjects} from '../demo.js';

const bakery = {
  pages:'One-page website', channel:'WhatsApp', details:'Cake name and size',
  confirmation:'Staff confirm availability', payment:'Pay at pickup',
  content:'Client supplies content', deadline:null, design:null
};

test('opening descriptions never commit decisions', () => {
  for (const description of ['Do not pay at pickup.', 'Maybe we will pay at pickup later.', 'Customers can pay at pickup.', EXAMPLE]) {
    const brief = validateBrief(description, {});
    assert.equal(Object.values(brief.answers).filter(Boolean).length, 0);
  }
  assert.equal(questions().length, 8);
  assert.equal(questions(false).length, 8);
  assert.ok(requestObservations(EXAMPLE).some(entry => entry.phrase === 'ASAP'));
  assert.ok(requestObservations(EXAMPLE).some(entry => entry.phrase === null));
});

test('both payment-conflict choices preserve client control', () => {
  const current = {...bakery};
  const conflict = conflictFor(current, 'channel', 'Online checkout');
  assert.ok(conflict);
  assert.deepEqual(resolveConflict(current, conflict, false), current);
  const changed = resolveConflict(current, conflict, true);
  assert.equal(changed.channel, 'Online checkout');
  assert.equal(changed.payment, 'Pay online');
  assert.equal(changed.details, undefined);
  assert.equal(changed.content, current.content);
  const reverse = conflictFor(changed, 'payment', 'Pay at pickup');
  const reversed = resolveConflict(changed, reverse, true);
  assert.equal(reversed.channel, undefined);
  assert.equal(reversed.payment, 'Pay at pickup');
  assert.ok(conflictFor({payment:'No payment required'},'channel','online checkout'));
  assert.ok(conflictFor({payment:'Pay at pickup'},'channel','Direct online checkout with payment integration'));
  assert.ok(conflictFor({payment:'Pay at pickup'},'channel','Direct online store with instant payment'));
  assert.ok(conflictFor({payment:'Pay at pickup'},'channel','Full e-commerce cart with online payment'));
  assert.ok(conflictFor({payment:'Pay at pickup'},'channel','Catalog with online payment'));
  assert.ok(conflictFor({channel:'Catalog with online payment'},'payment','Pay at pickup'));
  assert.ok(conflictFor({channel:'Online checkout'},'payment','No online payment'));
  assert.equal(conflictFor({payment:'Pay at pickup'},'channel','Catalog with optional online payment'),null);
  assert.equal(conflictFor({payment:'Pay at pickup'},'channel','Form without a payment gateway'),null);
  assert.equal(conflictFor({channel:'Online checkout'},'payment','Pay at pickup or pay online'),null);
  assert.ok(conflictFor({payment:'Cash on delivery'},'channel','Online checkout'));
  assert.ok(conflictFor({payment:'Pay at pickup'},'channel','Online checkout, not requiring registration'));
  assert.ok(conflictFor({channel:'E-commerce checkout for set menu items'},'payment','Payment on collection'));
  assert.equal(conflictFor({payment:'Pay at pickup'},'channel','No online checkout'),null);
  assert.equal(conflictFor({channel:'Online checkout'},'payment','Do not pay at pickup'),null);
  assert.equal(conflictFor({payment:'Pay at pickup'},'channel','Website form without online checkout'),null);
});

test('dependent edits reopen only customer details and preserve unrelated decisions', () => {
  const changed = applyDecision(bakery, 'channel', 'Website form');
  assert.equal(changed.details, undefined);
  assert.equal(changed.content, bakery.content);
  assert.equal(changed.deadline, bakery.deadline);
  assert.deepEqual(applyDecision(bakery, 'channel', 'WhatsApp'), bakery);
  assert.equal(applyDecision(bakery, 'design', null).design, null);
  assert.notEqual(questions(true, 'Website form')[2].question, questions(true,'WhatsApp')[2].question);
  assert.match(questions(true,'WhatsApp order buttons')[2].question,/WhatsApp message/);
  assert.match(questions(true,'Full e-commerce cart with online payment')[2].question,/checkout collect/);
});

test('explicit automatic reservation conflicts with manual confirmation and can resolve both affected decisions', () => {
  const choice='Direct checkout form with instant pickup slot reservation';
  const conflict=conflictFor(bakery,'channel',choice);
  assert.equal(conflict.previousId,'confirmation');
  assert.equal(conflict.replacement,'First request reserves it');
  assert.equal(resolveConflict(bakery,conflict,false),bakery);
  const changed=resolveConflict(bakery,conflict,true);
  assert.equal(changed.channel,choice);
  assert.equal(changed.confirmation,'First request reserves it');
  assert.equal(changed.payment,'Pay at pickup');
  assert.throws(()=>validateBrief(EXAMPLE,{...bakery,channel:choice}),/conflicting/);
  const double=conflictFor(bakery,'channel','Online checkout with automatic reservation');
  assert.equal(double.previousId,'payment');
  assert.equal(double.additional[0].previousId,'confirmation');
  const resolved=resolveConflict(bakery,double,true);
  assert.equal(resolved.payment,'Pay online');
  assert.equal(resolved.confirmation,'First request reserves it');
  assert.doesNotThrow(()=>validateBrief(EXAMPLE,resolved));
  const reverse=conflictFor(resolved,'confirmation','Staff confirm availability');
  const reversed=resolveConflict(resolved,reverse,true);
  assert.equal(reversed.channel,undefined);
  assert.equal(reversed.details,undefined);
});

test('contradictions across adaptive question IDs must be resolved before approval', async () => {
  const scenarios=[
    ['order_method','Online checkout with mandatory card payment','payment_method','Cash at pickup only','Pay online'],
    ['booking_flow','Instant automatic booking with reserved times','booking_confirmation','Staff manually approve each request before the slot is reserved','Automatic booking confirmation'],
    ['member_access','Only approved members may view events after logging in','authentication','No login or accounts for anyone','Approved members must log in']
  ];
  for(const [firstId,first,secondId,second,resolution] of scenarios){
    const plan=[firstId,secondId].map(id=>({id,label:id,question:`Choose ${id}`,context:'',choices:[{answer:'Other',tradeoff:'Describe the requirement'}],dependsOn:[]}));
    const answers={[firstId]:first,[secondId]:second};
    const conflict=conflictFor({[firstId]:first},secondId,second);
    assert.ok(conflict,`${firstId} and ${secondId} conflict`);
    assert.equal(conflict.previousId,firstId);
    assert.ok(conflictFor({[secondId]:second},firstId,first));
    assert.throws(()=>validateBrief('Test project',answers,plan,true),/conflicting requirements/);
    assert.deepEqual(resolveConflict({[firstId]:first},conflict,false),{[firstId]:first});
    const changed=resolveConflict({[firstId]:first},conflict,true);
    assert.equal(changed[firstId],undefined);
    assert.equal(changed[secondId],second);
    assert.equal(unresolvedConflict(changed),null);
    const checked=await requestPlan({description:'Test project',phase:'refine',answers,questions:plan},{key:'test',model:'test',fetcher:async()=>{throw Error('The conflicting requirements must be addressed before Gemini is called');}});
    assert.equal(checked.complete,false);
    assert.equal(checked.questions[0].id,'resolve_requirement_conflict');
    const consistent={[firstId]:first,[secondId]:resolution};
    assert.equal(unresolvedConflict(consistent),null);
  }
  assert.equal(conflictFor({confirmation:'Staff confirm availability'},'notification','Automatic confirmation email after staff approval'),null);
  assert.equal(conflictFor({payment_method:'Cash at pickup only'},'order_method','Catalogue without online checkout'),null);
});

test('custom replies remain verbatim and open questions are excluded from confirmed work', () => {
  const brief = validateBrief(EXAMPLE, bakery);
  assert.equal(brief.answers.details, 'Cake name and size');
  assert.equal(brief.answers.design, null);
  assert.equal(briefSections(brief.description, brief.answers).confirmed.length, 6);
  assert.deepEqual(briefSections(brief.description, brief.answers).open.map(item => item.id), ['deadline','design']);
  const custom = validateBrief(EXAMPLE, {...bakery, details:'Cake name, size and a special message'});
  assert.equal(custom.answers.details,'Cake name, size and a special message');
  assert.throws(() => validateBrief('', bakery), /Invalid brief/);
  assert.throws(() => validateBrief(EXAMPLE, {...bakery, payment:12}), /Invalid decision/);
  assert.throws(() => validateBrief(EXAMPLE, {...bakery, channel:'Online checkout'}), /conflicting/);
});

test('approved report includes source replies, scenario checks, and six decisions', () => {
  const sections = briefSections(EXAMPLE, bakery);
  assert.ok(sections.tests.some(value => /last cake/.test(value) && /does not reserve/.test(value)));
  assert.ok(sections.tests.some(value => /large chocolate cake/.test(value)));
  assert.equal(sections.confirmed.some(item=>item.answer==='Online checkout'), false);
  const report = buildReport(EXAMPLE, bakery);
  for (const term of ['Client summary','Developer checklist','Source reply: Cake name and size','Acceptance checks','6 of 8','Launch deadline','Design preference']) assert.ok(report.includes(term));
  assert.ok(reportPreview(EXAMPLE,bakery).includes('Client summary'));
  assert.ok(buildReport('<script>bad</script>', {details:'<img>'}).includes('&lt;script&gt;'));
  assert.equal(briefSections('A tutoring website', {confirmation:'Staff confirm availability'}).tests[0].includes('same item or slot'),true);
  assert.equal(briefSections(EXAMPLE, {}).tests.length,0);
});

test('PDF export creates valid page and cross-reference objects with agreed text', () => {
  const bytes=createBriefPdf(EXAMPLE,bakery);
  const pdf=Buffer.from(bytes).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.includes('6 of 8 decisions answered'));
  assert.ok(pdf.includes('Developer checklist'));
  assert.ok(pdf.includes('Source reply: Cake name and size'));
  const start=Number(pdf.match(/startxref\n(\d+)\n%%EOF/)[1]);
  assert.equal(pdf.slice(start,start+4),'xref');
  const xref=pdf.slice(start).match(/xref\n0 (\d+)\n([\s\S]*?)trailer/);
  const entries=xref[2].trimEnd().split('\n');
  assert.equal(entries.length,Number(xref[1]));
  entries.slice(1).forEach((entry,index)=>{
    const offset=Number(entry.slice(0,10));
    assert.ok(pdf.slice(offset).startsWith(`${index+1} 0 obj`));
  });
  const longPdf=Buffer.from(createBriefPdf('Website for long custom replies',{details:'custom '.repeat(130),design:'A '.repeat(400)})).toString('latin1');
  assert.ok(Number(longPdf.match(/\/Type \/Pages \/Count (\d+)/)[1])>1);
});

test('AI suggestions are validated and failures or timeout remain recoverable', async () => {
  const valid = {choices:[{answer:'SMS enquiry',tradeoff:'Staff review the request manually.'}]};
  assert.deepEqual(validateSuggestions(valid),valid.choices);
  assert.equal(validateSuggestions({choices:[valid.choices[0],{...valid.choices[0],answer:' sms enquiry '}]}).length,1);
  assert.match(suggestionFailure(new SuggestionServiceError(503)).message,/busy/);
  assert.match(suggestionFailure(new SuggestionServiceError(429)).message,/request limit/);
  assert.equal(suggestionFailure({name:'TimeoutError'}).status,504);
  for (const invalid of [{choices:[]},{choices:[null]},{choices:[{answer:'a',tradeoff:''}]},{choices:Array(5).fill(valid.choices[0])}]) assert.throws(()=>validateSuggestions(invalid));
  const result = await requestAlternatives({description:EXAMPLE,answers:{},question:'How should customers order?'},{key:'test',model:'test',fetcher:async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(valid)}]}}]})})});
  assert.deepEqual(result,valid.choices);
  await assert.rejects(requestAlternatives({}, {key:'test',model:'test',fetcher:async()=>({ok:false})}), /unavailable/);
  await assert.rejects(requestAlternatives({}, {key:'test',model:'test',fetcher:async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:'invalid JSON'}]}}]})})}));
  await assert.rejects(requestAlternatives({}, {key:'test',model:'test',timeout:5,fetcher:async(_url,{signal})=>{await delay(100,undefined,{signal});}}));
});

test('ten scripted cases keep unconfirmed requirements open across different projects', () => {
  const cases=[
    [EXAMPLE,bakery,6],
    ['A tutor needs a booking website.',{channel:'Website form',confirmation:'Staff confirm availability'},2],
    ['A florist needs a shop.',{channel:'Online checkout',payment:'Pay online',details:'Name and contact details'},3],
    ['A consultant needs an enquiry site.',{pages:'One-page website',payment:'No payment required'},2],
    ['A portfolio needs a custom visual style.',{design:'Follow the supplied mood board'},1],
    ['I need a site ASAP.',{deadline:null},0],
    ['Customers should not pay at pickup.',{},0],
    ['A cafe wants WhatsApp ordering.',{channel:'Catalogue with WhatsApp ordering',details:'Product name and quantity'},2],
    ['Request a quote on the website.',{channel:'Custom enquiry form',details:'Project budget and preferred time',content:'Shared responsibility'},3],
    ['Create an online storefront.',{channel:'Full e-commerce cart with online payment',payment:'Pay online',confirmation:'First request reserves it',deadline:'Within 1 month'},4]
  ];
  for(const [description,replies,expected] of cases){
    const brief=validateBrief(description,replies);
    const {confirmed,open}=briefSections(brief.description,brief.answers);
    assert.equal(confirmed.length,expected,description);
    assert.equal(open.length,8-expected,description);
    assert.deepEqual(confirmed.map(item=>item.answer).sort(),Object.values(replies).filter(Boolean).sort(),description);
  }
});

test('adaptive plans ask different questions for different projects and persist the discovered count', () => {
  const portfolio=localPlan('A photographer wants a portfolio gallery to showcase work.');
  const booking=localPlan('A tutor needs a website where students can book appointment slots.');
  assert.ok(portfolio.some(q=>q.id==='portfolio_content'));
  assert.ok(!portfolio.some(q=>q.id==='payment'));
  assert.ok(booking.some(q=>q.id==='availability'));
  assert.notEqual(portfolio.length,booking.length);
  const replies={[portfolio[0].id]:portfolio[0].choices[0].answer};
  const brief=validateBrief('A photographer wants a portfolio gallery.',replies,portfolio,true);
  assert.equal(brief.questions.length,portfolio.length);
  assert.equal(brief.assessmentComplete,true);
  const sections=briefSections(brief.description,brief.answers,brief.questions);
  assert.equal(sections.confirmed.length,1);
  assert.equal(sections.open.length,portfolio.length-1);
  const pdf=Buffer.from(createBriefPdf(brief.description,brief.answers,brief.questions,true)).toString('latin1');
  assert.ok(pdf.includes(`1 of ${portfolio.length} decisions answered`));
  assert.equal(mergeQuestionPlans(portfolio,portfolio).length,portfolio.length);
  const previous={channel:'Website form',details:'Name and contact details',availability:'Staff update available times',content:'Client supplies content'};
  const edited=applyAdaptiveDecision(previous,booking,'channel','WhatsApp');
  assert.equal(edited.details,undefined);
  assert.equal(edited.availability,undefined);
  assert.equal(edited.content,previous.content);
  assert.ok(dependentQuestions('A tutor needs a booking website.',previous,[booking[0]]).length>0);
});

test('AI planning validates tailored question structure and complete responses', async () => {
  const question={id:'gallery_layout',label:'Gallery layout',question:'How should photography galleries be organized?',context:'Choose how visitors browse work.',choices:[{answer:'By event type',tradeoff:'Makes categories easier to browse.'}],dependsOn:[]};
  const response={complete:false,questions:[question]};
  const parsed=await requestPlan({description:'Photography portfolio',phase:'initial',answers:{},questions:[]},{key:'test',model:'test',fetcher:async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(response)}]}}]})})});
  assert.deepEqual(parsed,response);
  assert.deepEqual(validatePlanningResponse({complete:true,questions:[]}),{complete:true,questions:[]});
  assert.throws(()=>validateQuestionPlan([{...question,id:'constructor'}]));
  assert.throws(()=>validateQuestionPlan([question,question]));
  assert.throws(()=>validatePlanningResponse({complete:false,questions:[]}));
});

test('material gaps from four real planning scenarios are checked even if the AI declares completion', () => {
  const q=(id,label,question)=>({id,label,question,context:'',choices:[{answer:'Example',tradeoff:'Example'}],dependsOn:[]});
  const bakeryDescription='I run a neighborhood bakery. Customers see cake flavors, customize size, order online and choose pickup or delivery.';
  const bakeryPlan=normalizePlannerQuestions([
    q('delivery_area','Delivery area','What geographic area will your bakery delivery service cover?'),
    q('payment','Payment','How should customers pay for their custom cake orders online?'),
    q('deadline','Deadline','What is your target launch date?'),
    q('channel','Order notifications','How would you like to receive new cake orders after customers submit them?')
  ]);
  assert.ok(bakeryPlan.some(item=>item.id==='order_notifications'));
  const bakeryGaps=dependentQuestions(bakeryDescription,{},bakeryPlan).map(item=>item.id);
  for(const id of ['channel','details','confirmation','delivery_fee'])assert.ok(bakeryGaps.includes(id),id);
  assert.ok(!bakeryGaps.includes('payment'));
  assert.ok(!bakeryGaps.includes('delivery_area'));
  const tutoringDescription='I offer one-on-one tutoring. Students reserve lesson slots and receive confirmation. I use Google Calendar and must avoid double bookings.';
  const tutorPlan=normalizePlannerQuestions([
    q('calendar_sync','Calendar sync','How strictly must the system sync with your existing Google Calendar?'),
    q('booking_duration','Session duration','What are the standard lengths for your tutoring sessions?'),
    q('payment','Booking payment','Do you need to collect payments from students at the time of booking?'),
    q('channel','Booking page','Where will students go to reserve their lesson slots?'),
    q('cancellation_policy','Changes','How should cancellations and rescheduling be handled?')
  ]);
  const tutorGaps=dependentQuestions(tutoringDescription,{},tutorPlan).map(item=>item.id);
  assert.ok(tutorGaps.includes('confirmation'));
  assert.ok(tutorGaps.includes('details'));
  assert.ok(!tutorGaps.includes('availability'));
  assert.ok(!tutorGaps.includes('booking_duration'));
  const memberDescription='Sports club: members register, pay annual dues; admins approve memberships and publish events. Existing member records.';
  const memberPlan=[q('member_import','Member import','How should existing member records be imported?'),q('payment','Payment method','How should dues payments be collected?'),q('approval_workflow','Approval','How should admins approve member registrations?'),q('event_management','Event management','What features are needed for published events?')];
  const memberGaps=dependentQuestions(memberDescription,{},memberPlan).map(item=>item.id);
  for(const id of ['member_fields','member_access','membership_dues'])assert.ok(memberGaps.includes(id),id);
  assert.ok(!memberGaps.includes('member_import'));
  const simple='A one-page site for an electrician. Visitors call our number; no forms, no online payments, and no logins.';
  assert.equal(dependentQuestions(simple,{},[q('page_content','Content','What sections should be included?')]).length,0);
  assert.ok(localPlan(simple).every(item=>!['payment','channel','confirmation','member_access'].includes(item.id)));
});

test('uncertain custom replies stay open and retain their evidence in both brief and PDF', () => {
  assert.equal(isConfirmedAnswer('Maybe pay at pickup'),false);
  assert.equal(isConfirmedAnswer('No strict deadline'),true);
  assert.equal(conflictFor({payment:'Maybe pay at pickup'},'channel','Online checkout'),null);
  const plan=localPlan('A photographer wants a portfolio gallery.');
  const revised=validateBrief('A photographer wants a portfolio gallery.',{[plan[0].id]:"I'm not sure yet"},plan,true,'local');
  const sections=briefSections(revised.description,revised.answers,revised.questions);
  assert.equal(sections.confirmed.length,0);
  assert.equal(sections.open[0].reply,"I'm not sure yet");
  assert.equal(revised.assessmentMode,'local');
  assert.ok(buildReport(revised.description,revised.answers,revised.questions,true,'local').includes('Client reply (undecided)'));
  assert.ok(Buffer.from(createBriefPdf(revised.description,revised.answers,revised.questions,true,'local')).toString('latin1').includes('Local clarity checks completed'));
});

test('vague requests establish purpose and ask one targeted follow-up for incomplete replies', () => {
  const description='I need a nice website for my business.';
  const plan=localPlan(description);
  assert.deepEqual(plan.map(q=>q.id),['business_activity','visitor_goal']);
  const answers={business_activity:null,visitor_goal:'I want people to find me and maybe order things'};
  assert.equal(isConfirmedAnswer(answers.visitor_goal),false);
  assert.equal(isConfirmedAnswer('Some'),false);
  assert.equal(isConfirmedAnswer('We have some'),false);
  const more=dependentQuestions(description,answers,plan);
  assert.ok(more.some(q=>q.id==='business_activity_clarify'));
  assert.ok(more.some(q=>q.id==='visitor_goal_clarify'));
  assert.ok(!more.some(q=>q.id==='payment'));
  const expanded=mergeQuestionPlans(plan,more);
  const stillUnsure={...answers,business_activity_clarify:null,visitor_goal_clarify:null};
  assert.deepEqual(dependentQuestions(description,stillUnsure,expanded),[]);
  assert.equal(briefSections(description,stillUnsure,expanded).confirmed.length,0);
  const resolved={...answers,visitor_goal_clarify:'Learn about our business and contact us'};
  const next=dependentQuestions(description,resolved,expanded);
  assert.ok(next.some(q=>q.id==='pages'));
  assert.ok(next.some(q=>q.id==='content'));
  const materialPlan=mergeQuestionPlans(expanded,next);
  const materials=dependentQuestions(description,{...resolved,content:'Some'},materialPlan);
  assert.ok(materials.some(q=>q.id==='content_clarify'));
  const repeat={id:'content_materials',label:'Content materials',question:'Which materials can you provide right now?'};
  const useful={id:'design',label:'Design style',question:'Which visual style fits your business?'};
  assert.deepEqual(filterRepeatedClarifications([repeat,useful],{...resolved,content:'Some',content_clarify:null},mergeQuestionPlans(materialPlan,materials)),[useful]);
});

test('fully specified website descriptions require zero repeated questions and can be approved', async () => {
  const electrician='Build a one-page informational website for a residential electrician serving Chennai. Visitors should read about repairs and emergency service, view three supplied photos, and tap the phone number to call. Include hero, services, service area, photos and contact sections on the same page. No forms, bookings, online payments, user accounts or separate gallery. We supply final logo, photos and written copy. Use a clean white and muted forest-green design. Launch within four weeks. No CMS or admin panel.';
  const tutor='Create a tutoring website for one mathematics tutor. Pages: Home, biography, subjects and prices, booking, contact. Students select a 60-minute appointment from Google Calendar free times, Monday to Friday 4–8 PM IST, with a 15-minute buffer. Each booking is automatically confirmed and reserves the slot immediately; no double booking. Students provide name, email, grade, subject and preferred session. Fees are INR 800 per lesson, paid in person, no online payments. Students may cancel online up to 24 hours before; later cancellations require contacting tutor by email. No student accounts. Tutor supplies all copy, images and logo. Use a clean blue-and-white design. Launch within six weeks.';
  for(const description of [electrician,tutor]){
    assert.deepEqual(localPlan(description),[]);
    assert.deepEqual(dependentQuestions(description,{},[]),[]);
    const brief=validateBrief(description,{},[],true,'ai');
    assert.deepEqual(brief.questions,[]);
    const sections=briefSections(description,{},[]);
    assert.equal(sections.total,0);
    assert.ok(sections.sourceRequirements.length>1);
    assert.ok(sections.tests.some(check=>check.includes('Launch within')));
    assert.ok(buildReport(description,{},[],true,'ai').includes('No additional clarification questions were required'));
    assert.ok(Buffer.from(createBriefPdf(description,{},[],true,'ai')).toString('latin1').includes('No additional clarification questions were required'));
    assert.throws(()=>validateBrief(description,{},[],false));
  }
  const partial=tutor.replace('Students may cancel online up to 24 hours before; later cancellations require contacting tutor by email. ','');
  assert.deepEqual(dependentQuestions(partial,{},[]).map(q=>q.id),['cancellation_policy']);
  const repeated={id:'payment',label:'Payment method',question:'When and how should students pay?',context:'Clarify payment',choices:[{answer:'In person',tradeoff:'No gateway'}],dependsOn:[]};
  const missing={...repeated,id:'cancellation_policy',label:'Cancellation rule',question:'How can students cancel?'};
  const parsed=await requestPlan({description:partial,phase:'initial',answers:{},questions:[]},{key:'test',model:'test',fetcher:async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({complete:false,questions:[repeated,missing]})}]}}]})})});
  assert.deepEqual(parsed.questions.map(q=>q.id),['cancellation_policy']);
});

test('revisions discard obsolete branches and reopen transitive dependencies while retaining unrelated answers', async () => {
  const description='A bakery needs a website for cake orders with delivery or pickup.';
  const initial=localPlan(description),plan=mergeQuestionPlans(initial,dependentQuestions(description,{},initial));
  const answers=Object.fromEntries(plan.map(q=>[q.id,q.choices[0].answer]));
  Object.assign(answers,{fulfilment:'Pickup or delivery',channel:'WhatsApp',delivery_area:'All addresses in the city',delivery_fee:'Flat delivery charge',pages:'Multi-page website'});
  const extra=dependentQuestions(description,answers,plan);
  const fullPlan=mergeQuestionPlans(plan,extra);
  for(const q of extra)answers[q.id]=q.choices[0].answer;
  const pickup=reviseQuestionPlan(applyAdaptiveDecision(answers,fullPlan,'fulfilment','Pickup only'),fullPlan,['fulfilment']);
  assert.ok(pickup.removed.some(q=>q.id==='delivery_area'));
  assert.ok(pickup.removed.some(q=>q.id==='delivery_fee'));
  assert.ok(pickup.removed.some(q=>q.id==='delivery_fee_details'));
  assert.equal(pickup.answers.delivery_area,undefined);
  assert.equal(pickup.answers.content,answers.content);
  assert.equal(pickup.answers.channel,'WhatsApp');
  assert.ok(dependentQuestions(description,pickup.answers,pickup.plan).every(q=>!q.id.startsWith('delivery_')));
  const previousDeliveryPayment={...answers,payment:'Pay in person on pickup or delivery. No online payments.'};
  const revisedPayment=reviseQuestionPlan(applyAdaptiveDecision(previousDeliveryPayment,fullPlan,'fulfilment','Pickup only'),fullPlan,['fulfilment']);
  assert.equal(revisedPayment.answers.payment,undefined);
  assert.ok(dependentQuestions(description,revisedPayment.answers,revisedPayment.plan).some(q=>q.id==='payment'));
  assert.throws(()=>validateBrief(description,{...previousDeliveryPayment,fulfilment:'Pickup only'},fullPlan,true,'ai'),/earlier scope/);
  const single=reviseQuestionPlan(applyAdaptiveDecision(answers,fullPlan,'pages','One-page website'),fullPlan,['pages']);
  assert.equal(single.plan.some(q=>q.id==='page_list'),false);
  assert.equal(single.answers.page_list,undefined);
  const form=reviseQuestionPlan(applyAdaptiveDecision(pickup.answers,pickup.plan,'channel','Website form'),pickup.plan,['channel']);
  assert.equal(form.answers.details,undefined);
  assert.equal(form.answers.fulfilment,'Pickup only');
  const next=dependentQuestions(description,form.answers,form.plan);
  assert.ok(next.some(q=>q.id==='details'&&!/WhatsApp message/i.test(q.question)));
  const stale=fullPlan.find(q=>q.id==='delivery_fee');
  assert.equal(questionIsObsolete(stale,pickup.answers),true);
  const useful={id:'pickup_window',label:'Pickup scheduling',question:'Which pickup hours are available?',context:'Define collection availability.',choices:[{answer:'Daily 9 to 5',tradeoff:'Fixed pickup hours'}],dependsOn:['fulfilment']};
  const model=await requestPlan({description,phase:'refine',answers:pickup.answers,questions:pickup.plan,revision:{decisionId:'fulfilment',previous:'Pickup or delivery',value:'Pickup only',invalidated:pickup.removed}},{key:'test',model:'test',fetcher:async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({complete:false,questions:[stale,useful]})}]}}]})})});
  assert.deepEqual(model.questions.map(q=>q.id),['pickup_window']);
  const brief=validateBrief(description,pickup.answers,pickup.plan,true,'ai');
  assert.equal(brief.answers.fulfilment,'Pickup only');
  assert.equal(brief.answers.delivery_fee,undefined);
  assert.ok(!briefSections(description,brief.answers,brief.questions).confirmed.some(q=>q.id.startsWith('delivery_')));
});

test('complex fitness studio scope checks all independent feature interactions before the brief is complete',async()=>{
  const description='We run a small fitness studio and need a website for customers to browse classes, book available sessions, and buy membership plans. There are group classes with limited places and two trainers. Customers should create accounts, see their bookings, cancel or reschedule, and get confirmations. We need online payments for memberships and single classes, and a way for staff to manage memberships, class schedules, capacity and attendance. Admin should be able to add trainers and see revenue reports. We have an existing spreadsheet with members. Our public website needs Home, Classes, Trainers, Plans, About and Contact. Customers must only see their own account information. We want email notifications, mobile-friendly design, and we supply all written copy, logo and photos. Launch within eight weeks.';
  const plan=dependentQuestions(description,{},[]);
  const required=['member_fields','member_access','approval_workflow','member_import','class_booking_confirmation','class_capacity','waitlist_policy','class_schedule_management','cancellation_policy','membership_plan_terms','membership_renewal','membership_booking_eligibility','payment_provider','payment_failure','refund_policy','attendance_workflow','notification_events','revenue_reporting','migration_access'];
  for(const id of required)assert.ok(plan.some(q=>q.id===id),id);
  const imported={id:'member_data_import',label:'Member data import',question:'How would you like to handle importing existing members from your spreadsheet?',context:'Agree on migration',choices:[{answer:'Import active records',tradeoff:'Move the required records'}],dependsOn:[]};
  assert.ok(!dependentQuestions(description,{},[imported]).some(q=>q.id==='member_import'));
  const fullClass={...imported,id:'booking_capacity_rules',label:'Class Capacity and Waitlists',question:'How should the system handle classes that reach maximum capacity?'};
  const importFormat={...imported,id:'data_migration_format',label:'Member Data Import Format',question:'What format is the existing member spreadsheet in, and does it include active memberships?'};
  const remaining=dependentQuestions(description,{},[fullClass,importFormat]);
  assert.ok(remaining.some(q=>q.id==='class_capacity'));
  assert.ok(remaining.some(q=>q.id==='member_import'));
  assert.ok(!remaining.some(q=>q.id==='waitlist_policy'));
  const early=await requestPlan({description,phase:'initial',answers:{},questions:[]},{key:'test',model:'test',fetcher:async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({complete:true,questions:[]})}]}}]})})});
  assert.equal(early.complete,false);
  assert.ok(early.questions.length>0&&early.questions.length<=8);
  assert.throws(()=>validateBrief(description,{},[],true,'ai'),/still need clarification/);
  const answers=Object.fromEntries(plan.map(q=>[q.id,q.choices[0].answer]));
  Object.assign(answers,{member_fields:'Name, email, phone',member_access:'Customers see own account, trainers assigned classes, staff bookings and membership, admins users and reports',approval_workflow:'Admin approves registration after verifying email',member_import:'Import active members and their plan, credit balance and expiry',class_booking_confirmation:'Automatically confirm a booking when membership credit or single-class payment succeeds',class_capacity:'Staff configure capacity per class, default 12',waitlist_policy:'Show the class as full and stop new bookings',class_schedule_management:'Staff manage recurring weekly and one-off classes, trainer assignments and capacity',cancellation_policy:'Customers cancel or reschedule up to 24 hours before class',membership_plan_terms:'Monthly plan INR 2500 for 8 classes, single class INR 400; admin can edit',membership_renewal:'Members renew manually; expired plans lose class booking benefits',membership_booking_eligibility:'Active membership uses one credit per class; everyone else purchases single classes',payment_provider:'Razorpay',payment_failure:'Release places after 10 minutes; do not activate membership until successful payment',refund_policy:'Refund eligible single-class cancellations to original payment method with staff approval; restore membership credits',attendance_workflow:'Staff or assigned trainer manually marks attendance and no-shows',notification_events:'Booking confirmation, cancellation and rescheduling, reminder 24 hours before class, renewal reminder 7 days before expiry',revenue_reporting:'Date range, class and membership payments, status and refunds, CSV export',migration_access:'Import member records and email secure account activation links'});
  assert.equal(unresolvedConflict(answers),null);
  assert.deepEqual(dependentQuestions(description,answers,plan),[]);
  const brief=validateBrief(description,answers,plan,true,'ai');
  const sections=briefSections(description,brief.answers,brief.questions);
  assert.equal(sections.confirmed.length,required.length);
  assert.equal(sections.open.length,0);
  for(const pattern of [/final available class place/,/own account/,/membership plan/,/single class/,/attendance/,/revenue reports/,/spreadsheet/,/notification events/])assert.ok(sections.tests.some(check=>pattern.test(check)),String(pattern));
  assert.ok(sections.sourceRequirements.some(text=>text.includes('Home, Classes, Trainers, Plans')));
});

test('demo projects validate, persist revisions, reject stale approval, and reset sample data', () => {
  const backing=new Map();
  const previous=globalThis.localStorage;
  Object.defineProperty(globalThis,'localStorage',{value:{getItem:key=>backing.get(key)||null,setItem:(key,value)=>backing.set(key,value)},configurable:true});
  try {
    assert.equal(demoProjects().length,2);
    assert.throws(()=>createDemoProject(' ','Client'));
    const project=createDemoProject('Test site','Client');
    assert.equal(demoProjects().length,3);
    assert.equal(getDemoProject(project.id).brief,null);
    assert.throws(()=>approveDemoProject(project.id,EXAMPLE,{...bakery,channel:'Online checkout'},0),/conflicting/);
    const approved=approveDemoProject(project.id,EXAMPLE,bakery,0);
    assert.equal(approved.version,1);
    assert.throws(()=>approveDemoProject(project.id,EXAMPLE,bakery,0),/newer brief/);
    const revised=approveDemoProject(project.id,EXAMPLE,{...bakery,design:'Clean and minimal'},1);
    assert.equal(revised.version,2);
    assert.equal(getDemoProject(project.id).brief.answers.design,'Clean and minimal');
    deleteDemoProject(project.id);
    assert.equal(demoProjects().length,2);
    assert.equal(getDemoProject(project.id),undefined);
    assert.throws(()=>approveDemoProject(project.id,EXAMPLE,bakery,2),/unavailable/);
    assert.throws(()=>deleteDemoProject(project.id),/unavailable/);
    assert.equal(resetDemoProjects().length,2);
    assert.equal(getDemoProject(project.id),undefined);
    backing.set('briefready-judge-demo-v1','{"invalid":true}');
    assert.equal(demoProjects().length,2);
  } finally {
    if(previous===undefined)delete globalThis.localStorage;
    else Object.defineProperty(globalThis,'localStorage',{value:previous,configurable:true});
  }
});

async function launch(dbPath,args=['server.js']) {
  const child = spawn(process.execPath,args,{env:{...process.env,PORT:'0',GEMINI_API_KEY:'',DATABASE_URL:'',POSTGRES_URL:'',VERCEL:'',BRIEFREADY_DB_PATH:dbPath},stdio:['ignore','pipe','pipe']});
  const address = await new Promise((resolve,reject)=>{
    let output='';
    const timer=setTimeout(()=>{child.kill();reject(Error('Server did not start'))},5000);
    child.stdout.on('data',chunk=>{output+=chunk;const match=output.match(/http:\/\/localhost:(\d+)/);if(match){clearTimeout(timer);resolve(`http://localhost:${match[1]}`)}});
    child.once('error',error=>{clearTimeout(timer);reject(error)});
    child.once('exit',code=>{clearTimeout(timer);reject(Error(`Server stopped (${code})`))});
  });
  return {address,child};
}
async function stop(child) {if(child.exitCode===null){const exited=once(child,'exit');child.kill();await exited}}

test('final business information only asks for missing details and appears in approved reports',()=>{
  const complete='Shop name: Sweet Crumbs Bakery. Contact number: +91 98765 43210. Email: hello@example.test. Address: 12 Main Road, Chennai. Instagram: @sweetcrumbs. Additional notes: Open 9 AM to 7 PM.';
  assert.deepEqual(missingBusinessDetails(complete),[]);
  assert.ok(!missingBusinessDetails('Build a one-page website for Spark Electrical, serving Chennai.').some(field=>field.id==='business_name'));
  const missing=missingBusinessDetails('I need a website for my bakery. Phone number: +91 98765 43210.').map(field=>field.id);
  assert.ok(missing.includes('business_name')&&missing.includes('email')&&missing.includes('notes'));
  assert.ok(!missing.includes('phone'));
  const details={business_name:'  Sweet Crumbs  ',phone:'+91 98765 43210',notes:'Open 9 AM to 7 PM',ignored:'ignore'};
  const brief=validateBrief(EXAMPLE,bakery,undefined,true,'ai',details);
  assert.deepEqual(brief.businessDetails,{business_name:'Sweet Crumbs',phone:'+91 98765 43210',notes:'Open 9 AM to 7 PM'});
  assert.ok(buildReport(EXAMPLE,bakery,undefined,true,'ai',brief.businessDetails).includes('Sweet Crumbs'));
  assert.ok(reportPreview(EXAMPLE,bakery,undefined,brief.businessDetails).includes('98765 43210'));
  assert.ok(Buffer.from(createBriefPdf(EXAMPLE,bakery,undefined,true,'ai',brief.businessDetails)).toString('latin1').includes('Sweet Crumbs'));
  assert.throws(()=>validateBrief(EXAMPLE,bakery,undefined,true,'ai',{phone:'1'.repeat(81)}),/invalid public contact number/i);
});

test('appointment clarification uses the actual business context and preserves supplied business names',()=>{
  const description='I need a website for my pet grooming shop Paws & Polish, for local dog owners. Show grooming services and prices and let customers book appointments online. Staff should manage bookings. We want a clean contemporary design. We want it live soon.';
  const plan=dependentQuestions(description,{},[]);
  assert.ok(!plan.some(q=>q.id==='channel'));
  assert.ok(plan.find(q=>q.id==='details').question.includes('appointment'));
  assert.ok(!JSON.stringify(plan).match(/students?|lessons?/i));
  assert.ok(plan.some(q=>q.id==='deadline'&&q.clarity==='unclear'));
  assert.ok(!missingBusinessDetails(description).some(field=>field.id==='business_name'));
  assert.ok(!dependentQuestions(description.replace('live soon','live within four weeks'),{},[]).some(q=>q.id==='deadline'));
  const tutoring=dependentQuestions('A tutoring website where students book lessons.',{},[]);
  assert.ok(tutoring.find(q=>q.id==='details').question.includes('students'));
});
 
test('requirement checklist distinguishes missing, unclear, and stated or confirmed requirements as replies change',()=>{
  const plan=localPlan(EXAMPLE);
  const initial=requirementsChecklist(EXAMPLE,plan,{});
  assert.ok(initial.missing.some(q=>q.id==='channel'));
  assert.ok(initial.unclear.some(q=>q.id==='design'));
  assert.ok(initial.unclear.some(q=>q.id==='deadline'));
  assert.ok(initial.confirmed.some(q=>q.source==='description'&&/order cakes/i.test(q.label)));
  const answered=requirementsChecklist(EXAMPLE,plan,{channel:'Website form',design:'Maybe something modern',deadline:null});
  assert.ok(!answered.missing.some(q=>q.id==='channel'));
  assert.ok(answered.confirmed.some(q=>q.id==='channel'&&q.detail==='Website form'));
  assert.ok(answered.unclear.some(q=>q.id==='design'));
  assert.ok(answered.unclear.some(q=>q.id==='deadline'&&q.detail==='Still undecided'));
  const edited=requirementsChecklist(EXAMPLE,plan,{channel:'WhatsApp',design:'Clean and minimal'},'channel');
  assert.ok(edited.unclear.some(q=>q.id==='channel'));
  assert.ok(edited.confirmed.some(q=>q.id==='design'));
  const complete=requirementsChecklist('One-page website for an electrician. Visitors should call our phone number. No forms or online payments.',[],{});
  assert.equal(complete.missing.length,0);
  assert.equal(complete.unclear.length,0);
  assert.ok(complete.confirmed.length>=2);
  const explicit=validateQuestionPlan([{...plan[0],clarity:'unclear'}]);
  assert.equal(explicit[0].clarity,'unclear');
  assert.equal(requirementsChecklist(EXAMPLE,explicit,{}).unclear.length,1);
});

test('HTTP end-to-end: pages, accounts, isolated projects, invitation, approval, versions and persistence', async () => {
  const folder = await mkdtemp(join(tmpdir(),'briefready-test-'));
  const dbPath = join(folder,'test.sqlite');
  let server = await launch(dbPath);
  const call = async(path,data,cookie) => {
    const response=await fetch(server.address+path,{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})});
    return {response,json:await response.json()};
  };
  try {
    for (const path of ['/','/client','/brief-review','/draft.js','/brief-review.js','/developer','/developer?demo=1','/app.js','/developer.js','/style.css','/hero.js','/motion.js','/report.js','/pdf.js']) assert.equal((await fetch(server.address+path)).status,200,path);
    for (const path of ['/.env','/briefready.sqlite','/projects.js','/suggestions.js']) assert.equal((await fetch(server.address+path)).status,404,path);
    assert.equal((await call('/status')).json.ai,false);
    assert.equal((await call('/suggest',{description:EXAMPLE,question:'Order?',answers:{}})).response.status,503);
    assert.equal((await call('/plan',{description:EXAMPLE,phase:'initial',answers:{},questions:[]})).response.status,503);
    assert.equal((await call('/api/projects')).response.status,401);
    assert.equal((await call('/api/register',{name:'A',email:'bad',password:'x'})).response.status,400);
    const auth=await call('/api/register',{name:'Developer One',email:'one@example.test',password:'demo-password-1'});
    assert.equal(auth.response.status,201);
    const cookie=auth.response.headers.get('set-cookie').split(';')[0];
    assert.equal((await call('/api/register',{name:'Developer One',email:'one@example.test',password:'demo-password-1'})).response.status,409);
    assert.equal((await call('/api/login',{email:'one@example.test',password:'wrong-password'})).response.status,401);
    const second=await call('/api/register',{name:'Developer Two',email:'two@example.test',password:'demo-password-2'});
    const secondCookie=second.response.headers.get('set-cookie').split(';')[0];
    assert.equal((await call('/api/projects',{title:' ',client:'Bakery'},cookie)).response.status,400);
    const created=await call('/api/projects',{title:'Bakery website',client:'Bakery'},cookie);
    assert.equal(created.response.status,201);
    const project=created.json;
    assert.equal((await call('/api/projects',undefined,secondCookie)).json.projects.length,0);
    assert.equal((await call(`/api/invite/${project.invite}`)).json.version,0);
    assert.equal((await fetch(`${server.address}/?invite=${project.invite}`)).status,200);
    const invitationPage=await fetch(`${server.address}/client?invite=${project.invite}`);
    assert.equal(invitationPage.status,200);
    assert.match(await invitationPage.text(),/Requirements checklist/);
    assert.equal((await call(`/api/invite/${'0'.repeat(64)}`)).response.status,404);
    const approvalPath=`/api/invite/${project.invite}/approve`;
    assert.equal((await call(approvalPath,{description:EXAMPLE,answers:{...bakery,channel:'Online checkout'},version:0})).response.status,400);
    const approved=await call(approvalPath,{description:EXAMPLE,answers:bakery,businessDetails:{business_name:'Synthetic Bakery',phone:'+91 98765 43210'},version:0});
    assert.equal(approved.response.status,200);
    assert.equal(approved.json.version,1);
    assert.equal(approved.json.brief.businessDetails.business_name,'Synthetic Bakery');
    assert.equal((await call('/api/projects',undefined,cookie)).json.projects[0].brief.businessDetails.phone,'+91 98765 43210');
    assert.equal(Object.values(approved.json.brief.answers).filter(Boolean).length,6);
    assert.equal((await call(approvalPath,{description:EXAMPLE,answers:bakery,version:0})).response.status,409);
    const revisions=await Promise.all([
      call(approvalPath,{description:EXAMPLE,answers:{...bakery,design:'Clean and minimal'},version:1}),
      call(approvalPath,{description:EXAMPLE,answers:{...bakery,design:'Warm and friendly'},version:1})
    ]);
    assert.deepEqual(revisions.map(result=>result.response.status).sort(),[200,409]);
    const latest=revisions.find(result=>result.response.status===200).json;
    assert.equal(latest.version,2);
    assert.equal((await call('/api/projects',undefined,cookie)).json.projects[0].brief.answers.design,latest.brief.answers.design);
    await stop(server.child);
    server=await launch(dbPath);
    const login=await call('/api/login',{email:'one@example.test',password:'demo-password-1'});
    assert.equal(login.response.status,200);
    const loginCookie=login.response.headers.get('set-cookie').split(';')[0];
    assert.equal((await call('/api/projects',undefined,loginCookie)).json.projects[0].version,2);
    const pending=(await call('/api/projects',{title:'Cancelled design',client:'Synthetic Client'},loginCookie)).json;
    const deletePath='/api/projects/'+pending.id+'/delete';
    assert.equal((await call(deletePath,{})).response.status,401);
    assert.equal((await call(deletePath,{},secondCookie)).response.status,404);
    assert.equal((await call('/api/invite/'+pending.invite)).response.status,200);
    assert.equal((await call(deletePath,{},loginCookie)).response.status,200);
    assert.equal((await call('/api/invite/'+pending.invite)).response.status,404);
    assert.equal((await call(deletePath,{},loginCookie)).response.status,404);
    assert.equal((await call('/api/projects',undefined,loginCookie)).json.projects.length,1);
    assert.equal((await call('/api/projects/'+project.id+'/delete',{},loginCookie)).response.status,200);
    assert.equal((await call(approvalPath,{description:EXAMPLE,answers:bakery,version:2})).response.status,404);
    assert.equal((await call('/api/projects',undefined,loginCookie)).json.projects.length,0);
    assert.equal((await call('/api/logout',{},loginCookie)).response.status,200);
    assert.equal((await call('/api/projects',undefined,loginCookie)).response.status,401);
  } finally {
    await stop(server.child);
    await rm(dbPath,{force:true});
    await rmdir(folder);
  }
});


test('Vercel API entry handles rewritten routes and parsed JSON bodies', async()=>{
  const folder=await mkdtemp(join(tmpdir(),'briefready-vercel-test-'));
  const dbPath=join(folder,'test.sqlite');
  const runner=`
    import http from 'node:http';
    import handler from './api/handler.js';
    http.createServer(async(req,res)=>{
      if(req.method==='POST'){
        let input='';
        for await(const chunk of req)input+=chunk;
        req.body=JSON.parse(input);
      }
      await handler(req,res);
    }).listen(0,'127.0.0.1',function(){console.log('http://localhost:'+this.address().port)});
  `;
  const server=await launch(dbPath,['--input-type=module','-e',runner]);
  const routed=async(path,data,cookie)=>{
    const response=await fetch(server.address+'/api/handler?__br_route='+encodeURIComponent(path),{
      method:data===undefined?'GET':'POST',
      headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},
      ...(data===undefined?{}:{body:JSON.stringify(data)})
    });
    return {response,data:await response.json()};
  };
  try{
    assert.equal((await routed('/status')).data.ai,false);
    assert.equal((await routed('/plan',{description:EXAMPLE,phase:'initial',answers:{},questions:[]})).response.status,503);
    assert.equal((await routed('/.env')).response.status,404);
    const registered=await routed('/api/register',{name:'Vercel QA',email:'vercel@example.test',password:'vercel-test-password'});
    assert.equal(registered.response.status,201);
    const cookie=registered.response.headers.get('set-cookie').split(';')[0];
    const created=await routed('/api/projects',{title:'Test booking',client:'Example client'},cookie);
    assert.equal(created.response.status,201);
    const project=created.data;
    assert.equal((await routed('/api/invite/'+project.invite)).data.title,'Test booking');
    assert.equal((await routed('/api/invite/'+project.invite+'/approve',{description:EXAMPLE,answers:bakery,version:0})).response.status,200);
    assert.equal((await routed('/api/projects',undefined,cookie)).data.projects[0].version,1);
    assert.equal((await routed('/api/projects/'+project.id+'/delete',{},cookie)).response.status,200);
    assert.equal((await routed('/api/invite/'+project.invite)).response.status,404);
  }finally{
    await stop(server.child);
    await rm(dbPath,{force:true});
    await rmdir(folder);
  }
});
