// Assemble in a temporary directory so tests never overwrite local edits.
import { mkdtempSync, cpSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const scratch = mkdtempSync(join(tmpdir(),'weekend-room-'));
try {
  for (const part of ['scripts', 'src', 'worker']) cpSync(part,join(scratch,part),{recursive:true});
  execFileSync(process.execPath,['scripts/assemble.mjs'],{cwd:scratch,stdio:'inherit'});
  for (const [built, checked] of [['worker/index.js','worker/index.js'],['dist/weekend.html','周末有约_多人房间.html']]) {
    if (!readFileSync(join(scratch,built)).equals(readFileSync(checked))) {
      throw new Error(checked+' 和源码不一致。请运行 npm run assemble 并同步单文件 HTML。');
    }
  }
  console.log('网页和 Worker 均可从源码逐字节重建。');
} finally {
  rmSync(scratch,{recursive:true,force:true});
}
