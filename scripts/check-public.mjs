import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync} from 'node:fs';

// Check exactly the staged/tracked publication set. Never prints matching secrets.
const files=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
if(!files.length)throw Error('Stage the intended public files before scanning.');
const patterns=[
  /sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{24,}/,
  /sb_secret_[A-Za-z0-9_-]{16,}/,
  /sbp_[a-f0-9]{30,}/,
  /gh[pousr]_[A-Za-z0-9]{25,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/,
  /https:\/\/[a-z]{20}\.supabase\.co/,
];
const failed=[];
for(const f of files){
  if(lstatSync(f).isSymbolicLink() || /(^|\/)(?:reports|node_modules|dist|dist-islands|\.wrangler)\//.test(f)
    || /(^|\/)\.env(?:$|\.(?!example$))/.test(f)
    || /\.(?:gz|xlsx|pem|key)$/.test(f)) {failed.push([f,'excluded file']);continue;}
  const data=readFileSync(f);
  if(data.includes(0))continue;
  if(patterns.some(p=>p.test(data.toString('utf8'))))failed.push([f,'sensitive pattern']);
}
if(failed.length){console.error(failed);process.exitCode=1;}
else console.log(`Public file check passed: ${files.length} files. Pattern screening is not a complete security audit.`);
