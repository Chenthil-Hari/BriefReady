import {mkdir,copyFile} from 'node:fs/promises';

const output=new URL('./dist/',import.meta.url);
await mkdir(output,{recursive:true});
const assets={
  'home.html':'index.html',
  'index.html':'client.html',
  'developer.html':'developer.html',
  'app.js':'app.js',
  'developer.js':'developer.js',
  'decisions.js':'decisions.js',
  'demo.js':'demo.js',
  'hero.js':'hero.js',
  'motion.js':'motion.js',
  'report.js':'report.js',
  'pdf.js':'pdf.js',
  'style.css':'style.css'
};
await Promise.all(Object.entries(assets).map(([source,name])=>copyFile(new URL(source,import.meta.url),new URL(name,output))));
console.log('Prepared BriefReady static assets for Vercel.');
