import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('../',import.meta.url));
const run = (...args) => execFileSync(process.execPath,args,{cwd,stdio:'inherit'});
run('scripts/check-release.mjs');
run('scripts/test-area.mjs');
run('--test', ...readdirSync(new URL('../tests/',import.meta.url))
  .filter(name=>name.endsWith('.test.cjs')).sort().map(name=>'tests/'+name));
