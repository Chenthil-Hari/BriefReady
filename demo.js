import {EXAMPLE,validateBrief} from './decisions.js';
const key='briefready-judge-demo-v1';
const exampleAnswers={pages:'One-page website',channel:'WhatsApp',details:'Cake name and size',confirmation:'Staff confirm availability',payment:'Pay at pickup',content:'Client supplies content',deadline:null,design:null};
function seed(){return [{id:'sample-bakery',title:'Bakery website',client:'Sweet Crumbs Bakery',created:Date.now()-86400000,approved:Date.now()-3600000,version:1,brief:{description:EXAMPLE,answers:exampleAnswers}},{id:'sample-tutor',title:'Tutoring booking page',client:'Bright Learning',created:Date.now(),approved:null,version:0,brief:null}]}
export function demoProjects(){try{const saved=localStorage.getItem(key);if(saved){const projects=JSON.parse(saved);if(Array.isArray(projects)&&projects.every(project=>project&&typeof project.id==='string'&&typeof project.title==='string'&&typeof project.client==='string'&&Number.isInteger(project.version)))return projects}}catch{}const projects=seed();save(projects);return projects}
function save(projects){localStorage.setItem(key,JSON.stringify(projects))}
export function createDemoProject(title,client){if(!title.trim()||!client.trim())throw Error('Enter a project name and client name.');const project={id:crypto.randomUUID(),title,client,created:Date.now(),approved:null,version:0,brief:null};const projects=demoProjects();projects.unshift(project);save(projects);return project}
export function deleteDemoProject(id){
  const projects=demoProjects();
  if(!projects.some(project=>project.id===id))throw Error('This demo project is unavailable.');
  save(projects.filter(project=>project.id!==id));
}
export function getDemoProject(id){return demoProjects().find(project=>project.id===id)}
export function approveDemoProject(id,description,answers,version,questions,assessmentComplete,assessmentMode,businessDetails){const projects=demoProjects(),project=projects.find(p=>p.id===id);if(!project)throw Error('This demo project is unavailable.');if(project.version!==version)throw Error('A newer brief has been approved. Refresh to review it.');project.brief=validateBrief(description,answers,questions,assessmentComplete,assessmentMode,businessDetails);project.version++;project.approved=Date.now();save(projects);return project}

export function resetDemoProjects(){const projects=seed();save(projects);return projects}
