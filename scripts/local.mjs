import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Readable} from 'node:stream';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

execFileSync(process.execPath,['scripts/build.mjs']);
export const worker=(await import('../dist/server/index.js')).default;
export function environment(filename='aurelle.sqlite',uploadDir='uploads') {
  const sqlite=new DatabaseSync(filename);
  sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
  sqlite.exec('CREATE TABLE IF NOT EXISTS local_migrations (id TEXT PRIMARY KEY)');
  if(!sqlite.prepare('SELECT id FROM local_migrations WHERE id=?').get('0000_store')) {
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      sqlite.exec(readFileSync('drizzle/0000_store.sql','utf8'));
      sqlite.prepare('INSERT INTO local_migrations VALUES (?)').run('0000_store');
      sqlite.exec('COMMIT');
    } catch(error) {sqlite.exec('ROLLBACK');throw error;}
  }
  const first=(sql,args)=>sqlite.prepare(sql).get(...args) || null;
  function statement(sql,args) {
    return {
      first:async()=>first(sql,args),
      all:async()=>({results:sqlite.prepare(sql).all(...args)}),
      run:async()=>({meta:sqlite.prepare(sql).run(...args)}),
      execute:()=>({results:sqlite.prepare(sql).all(...args)})
    };
  }
  const DB={
    prepare:sql=>({bind:(...args)=>statement(sql,args)}),
    batch:async batches=>{
      sqlite.exec('BEGIN IMMEDIATE');
      try {const result=batches.map(s=>s.execute());sqlite.exec('COMMIT');return result;}
      catch(error) {sqlite.exec('ROLLBACK');throw error;}
    }
  };
  const BUCKET={
    put:async(key,bytes,{httpMetadata})=>{
      mkdirSync(uploadDir,{recursive:true});
      writeFileSync(uploadDir+'/'+key,bytes);
      writeFileSync(uploadDir+'/'+key+'.type',httpMetadata.contentType);
    },
    get:async key=>existsSync(uploadDir+'/'+key+'.type')?{
      body:readFileSync(uploadDir+'/'+key),
      httpMetadata:{contentType:readFileSync(uploadDir+'/'+key+'.type','utf8')}
    }:null
  };
  return {...process.env,DB,BUCKET};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const env=environment(process.env.DATABASE_PATH,process.env.UPLOAD_PATH);
  const option=name=>process.argv.includes(name)?process.argv[process.argv.indexOf(name)+1]:undefined;
  const port=Number(option('--port') || process.env.PORT || 3000);
  const host=option('--host') || process.env.HOST || '0.0.0.0';
  createServer(async(incoming,outgoing)=>{
    try {
      const protocol=process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : 'http://'+incoming.headers.host;
      const method=incoming.method;
      const request=new Request(new URL(incoming.url,protocol),{method,headers:incoming.headers,
        ...(['GET','HEAD'].includes(method)?{}:{body:Readable.toWeb(incoming),duplex:'half'})});
      const response=await worker.fetch(request,env);
      outgoing.writeHead(response.status,Object.fromEntries(response.headers));
      if(response.body && method!=='HEAD') Readable.fromWeb(response.body).pipe(outgoing);
      else outgoing.end();
    } catch(error) {
      console.error(error);
      if(!outgoing.headersSent) outgoing.writeHead(500);
      outgoing.end('The request could not be completed.');
    }
  }).listen(port,host,()=>console.log('Aurelle is available at http://'+host+':'+port));
}
