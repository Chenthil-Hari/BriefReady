import test from 'node:test';
import assert from 'node:assert/strict';
import {EXAMPLE,questions} from '../decisions.js';
import {createDraft,draftQuestionPlan,draftSectionLabels,formatDraft} from '../draft.js';

function review(source){
  return createDraft(source,draftQuestionPlan(source));
}

test('bakery draft quotes the source and distinguishes a requested outcome from its implementation',()=>{
  const draft=review(EXAMPLE);
  assert.equal(draft.original,EXAMPLE);
  assert.ok(draft.confirmed.some(item=>item.includes('order cakes')));
  assert.ok(!draft.confirmed.some(item=>/checkout|WhatsApp|ASAP/i.test(item)));
  for(const evidence of ['“modern”','“ASAP”','order cakes.']){
    assert.ok(draft.unclear.some(item=>item.includes(evidence)));
  }
  assert.ok(draft.missing.some(item=>item.includes('Content ownership')));
  assert.ok(draft.questions.some(item=>/order a cake/i.test(item)));
  assert.ok(draft.deliverables.some(item=>item.text.includes('order cakes')&&!item.done));
});

test('minimal and detailed requests get different questions and preserve explicit scope',()=>{
  const vague=review('I need a website for my business.');
  assert.deepEqual(vague.confirmed,['Website requested.']);
  assert.ok(vague.questions.length>0);
  assert.ok(!vague.questions.some(item=>/cake|checkout/i.test(item)));
  const source='I need a one-page website for my photography studio. We will supply all final copy and photos. Use a navy design. Launch by May 10.';
  const plan=draftQuestionPlan(source,questions(false),false);
  for(const id of ['pages','design','deadline'])assert.ok(!plan.some(item=>item.id===id),id);
  assert.ok(createDraft(source,plan).confirmed.includes('Launch by May 10.'));
});

test('tentative payment and contradictory instructions are excluded from the confirmed checklist',()=>{
  const tentative=review('Customers should book online and may pay at pickup.');
  assert.ok(tentative.confirmed.some(item=>item.includes('book online')));
  assert.ok(tentative.unclear.some(item=>item.includes('may pay at pickup')));
  assert.ok(tentative.questions.some(item=>/pay/i.test(item)));
  assert.ok(!tentative.deliverables.some(item=>/pay/i.test(item.text)));
  const conflict=review('Customers must pay online. Customers must pay at pickup.');
  assert.ok(conflict.unclear.some(item=>/conflicting/.test(item)));
  assert.ok(conflict.questions.some(item=>item.includes('pay online')&&item.includes('pay at pickup')));
  assert.deepEqual(conflict.confirmed,[]);
});

test('a click-to-call booking request does not add an online reservation system',()=>{
  const plan=draftQuestionPlan('We need a website for a portrait studio. Visitors call the studio to book. We will supply all final copy, images and logo. No forms or online checkout.');
  for(const id of ['availability','booking_duration','confirmation','details','payment','content'])assert.ok(!plan.some(question=>question.id===id),id);
  const online=draftQuestionPlan('Visitors can call the studio to book or use our online booking form.');
  assert.ok(online.some(question=>question.id==='availability'));
});

test('copy includes edited sections, checked deliverables and verbatim original lines',()=>{
  const draft=review(EXAMPLE+'\nInclude a contact page.');
  draft.confirmed=['Client edited this line.'];
  draft.deliverables=[{text:'Contact page',done:true},{text:'Cake menu',done:false}];
  const text=formatDraft(draft);
  for(const title of Object.values(draftSectionLabels))assert.ok(text.includes(title));
  for(const part of ['> '+EXAMPLE+'\n> Include a contact page.','Client edited this line.','- [x] Contact page','- [ ] Cake menu'])assert.ok(text.includes(part));
});
