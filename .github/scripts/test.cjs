// Run the same complete Node test list on all runners.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const deps = process.env.OIRP_TEST_MODULES || path.resolve('.github/ci/node_modules');
const env = {...process.env, NODE_PATH:deps};
cp.execFileSync(process.execPath, ['-e', "require('jsdom')"], {env, stdio:'inherit'});
const files = ['tests','windows/Checks','browser'].flatMap(dir =>
  fs.readdirSync(dir).filter(file=>/\.test\.[cm]?js$/.test(file)).sort().map(file=>path.join(dir,file)));
if (!files.length) throw new Error('No regression suites were found.');
cp.execFileSync(process.execPath, ['--test','--test-concurrency=3',...files],
  {env,stdio:'inherit'});
