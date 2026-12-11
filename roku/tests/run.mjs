import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
// Protocol tests do not load XML or SceneGraph, which the interpreter cannot emulate.
const root=mkdtempSync(join(tmpdir(),'volleyball-roku-test-'));
try{
 const result=spawnSync(process.execPath,[fileURLToPath(new URL('../node_modules/brs/bin/cli.js',import.meta.url)),
  '--root',root,fileURLToPath(new URL('../source/Protocol.brs',import.meta.url)),fileURLToPath(new URL('protocol.brs',import.meta.url))],{encoding:'utf8'});
 process.stdout.write(result.stdout??'');
 if(result.status!==0)process.stderr.write(result.stderr??'');
 assert.equal(result.status,0,'BrightScript interpreter must exit successfully');
 assert.ok(result.stdout.includes('PASS: Roku feed validation'),'Tests must reach their completion marker');
 assert.ok(!result.stdout.includes('FAIL:'),'BrightScript STOP must fail CI even if the interpreter exits zero');
}finally{rmSync(root,{recursive:true,force:true})}
