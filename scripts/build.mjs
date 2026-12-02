import fs from 'node:fs';
const files = {};
const types = {html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',webp:'image/webp',mp4:'video/mp4',svg:'image/svg+xml',ico:'image/x-icon'};
for (const file of fs.readdirSync('public',{recursive:true})) {
  const type = types[file.split('.').at(-1)];
  if (type) files['/'+file.replaceAll('\\','/')] = [type,fs.readFileSync('public/'+file).toString('base64')];
}
fs.mkdirSync('dist/server',{recursive:true});
fs.mkdirSync('dist/.openai',{recursive:true});
const catalog = fs.readFileSync('worker/catalog.js','utf8').replaceAll('export const','const');
const worker = fs.readFileSync('worker/index.js','utf8').replace(/^import .*\n/, '');
fs.writeFileSync('dist/server/index.js','const ASSETS = '+JSON.stringify(files)+';\n'+catalog+'\n'+worker);
if (fs.existsSync('.openai/hosting.json')) fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
fs.cpSync('drizzle','dist/.openai/drizzle',{recursive:true});
