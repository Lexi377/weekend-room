import fs from 'node:fs';
const read=name=>fs.readFileSync('src/'+name,'utf8');
const combo=list=>list.map(read).join('\n');
const optional=name=>fs.existsSync('src/'+name)?[name]:[];
const common=['metro.js','shared.js'];
const page=read('shell.html').replace(/<template id="bund">[\s\S]*?<\/template>/,m=>optional('skyline.svg').length?'<template id="bund">'+read('skyline.svg')+'</template>':m).replace('</style>',()=>['polish.css','budget.css','studio.css'].map(read).join('')+'</style>').replace('/*CLIENT*/',()=>combo([...common,'subway.js',...optional('commute.js'),...optional('map.js'),...optional('discover.js'),'budget.js','advice.js','studio.js','client.js']));
const code=page.match(/<script>([\s\S]*)<\/script>/)[1];new Function(code);
fs.writeFileSync('worker/index.js',[combo([...common,...optional('live-engine.js'),'providers.js',...optional('photos.js'),'search.js','districts.js','meeting.js','refine.js',...optional('notes.js'),'service.js']),'const METRO_SOURCE='+JSON.stringify(read('metro.js'))+';','const PAGE='+JSON.stringify(page)+';'].join('\n'));
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/weekend.html',page);
