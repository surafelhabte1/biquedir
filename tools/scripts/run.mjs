async function runDev(target) {
  if (target === 'all' || target === 'both') {
    const pnpmCmd = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
    const api = spawn(pnpmCmd, ['--filter', '@biquedir/api', 'dev'], { cwd: root, stdio: 'inherit', shell: true });
    let web;
    const kill = () => {
      try { api.kill(); } catch {}
      try { web?.kill(); } catch {}
    };
    process.on('SIGINT', () => { kill(); process.exit(0); });
    process.on('SIGTERM', () => { kill(); process.exit(0); });
    process.on('exit', kill);
    try {
      await waitForApi(api, `${process.env.API_ORIGIN}/api/auth/get-session`);
    } catch (error) {
      kill();
      throw error;
    }
    web = spawn(pnpmCmd, ['--filter', '@biquedir/web', 'dev'], { cwd: root, stdio: 'inherit', shell: true });
    await new Promise(() => {});
    return;
  }
  const packages = { api: '@biquedir/api', web: '@biquedir/web', mobile: 'mobile' };
  if (!packages[target]) throw Error('Expected api, web, or mobile');
  if (target === 'web') runWeb('dev');
  else pnpm(['--filter', packages[target], 'dev']);
}
import { spawnSync, spawn } from 'node:child_process';
import { readFileSync, existsSync, openSync, readSync, closeSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../../', import.meta.url));
const webRequire = createRequire(resolve(root, 'apps/web/package.json'));
const mode = process.argv[2];
if (existsSync(resolve(root, '.env'))) process.loadEnvFile(resolve(root, '.env'));
process.env.API_PORT ||= '3002';
process.env.WEB_PORT ||= '4002';
process.env.API_ORIGIN ||= `http://localhost:${process.env.API_PORT}`;
process.env.WEB_ORIGIN ||= `http://localhost:${process.env.WEB_PORT}`;
function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, {cwd: root, env: process.env, stdio: 'inherit', windowsHide: true, ...options});
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`${cmd} ${args.join(' ')} failed (${result.status})`);
  return result.stdout?.toString().trim();
}
function pnpm(args, options) {
  if (process.env.npm_execpath) {
    const executable = process.env.npm_execpath;
    if (executable.endsWith('/pnpm-native') || executable.endsWith('\\pnpm-native.exe') || isElfExecutable(executable)) {
      return run(executable, args, options);
    }
    return run(process.execPath, [executable, ...args], options);
  }
  return run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', args, {...options, shell: process.platform === 'win32'});
}
function isElfExecutable(path) {
  const fd = openSync(path, 'r');
  try {
    const header = Buffer.alloc(4);
    return readSync(fd, header, 0, header.length, 0) === header.length
      && header[0] === 0x7f && header[1] === 0x45 && header[2] === 0x4c && header[3] === 0x46;
  } finally {
    closeSync(fd);
  }
}
const ts = (dir, file) => pnpm(['--dir', dir, 'exec', 'tsx', file]);
function assertDisposable() {
  for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
    const url = new URL(process.env[key] ?? '');
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname !== '/biquedir_handover') throw Error('Database tests require a local disposable database named biquedir_handover.');
  }
  if (new URL(process.env.DATABASE_URL).username !== 'biquedir_app') throw Error('Restricted runtime role required.');
  if (!/^biquedir-handover-[a-f0-9]+$/.test(process.env.BIQUEDIR_TEST_CONTAINER ?? '')) throw Error('Use the isolated verify:disposable runner.');
}
function sql(text, vars = []) {
  assertDisposable();
  return run('docker', ['exec', '-i', process.env.BIQUEDIR_TEST_CONTAINER, 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'biquedir', '-d', 'biquedir_handover', ...vars], {input: text, stdio: ['pipe','inherit','inherit']});
}
function runWeb(mode) {
  const args=[webRequire.resolve('next/dist/bin/next'),mode];
  // Dev uses Turbopack (faster compiles); set BIQUEDIR_WEB_BUNDLER=webpack to go back. Production builds stay on webpack.
  if(mode==='dev') args.push(process.env.BIQUEDIR_WEB_BUNDLER==='webpack' ? '--webpack' : '--turbopack');
  if(mode==='build') args.push('--webpack');
  const env={...process.env};
  env.NODE_ENV=mode==='dev' ? 'development' : 'production';
  if(mode==='dev' || mode==='start') env.PORT=readPort('WEB_PORT');
  const result=spawnSync(process.execPath,args,{cwd:resolve(root,'apps/web'),env,stdio:'inherit',windowsHide:true});
  if(result.error) throw result.error;
  if(result.status!==0) throw Error(`Next.js ${mode} failed (${result.status}).`);
}
const sqlFile = (path, vars) => sql(readFileSync(resolve(root, path), 'utf8'), vars);
async function suite() {
  assertDisposable();
  const expected = '57cfd3271d7a340d8da1374ae0a72a47e2f0ed146006f0b25650d1938cf631c4';
  for (const path of ['packages/database/sql/baseline/schema.sql','packages/database/prisma/migrations/0001_initial_baseline/migration.sql']) {
    if (createHash('sha256').update(readFileSync(resolve(root,path))).digest('hex') !== expected) throw Error(`Frozen baseline changed: ${path}`);
  }
  pnpm(['--filter','@biquedir/database','prisma:deploy']);
  pnpm(['--filter','@biquedir/database','prisma:status']);
  sqlFile('infra/scripts/database/Provision-BiquedirAppRole.sql');
  sqlFile('packages/database/sql/verification/verify.sql');
  sqlFile('packages/database/sql/verification/verify-rls.sql');
  ts('packages/database','test/runtime-rls-verification.ts');
  for (const [label, setup, cleanup, test] of [
    ['tenant','setupsql','cleanupsql','tenant-context-verification.ts'],
    ['authorization','setup','cleanup','authorization-verification.ts']]) {
    try { sqlFile(`tools/scripts/fixtures/${label}-${setup}.sql`); ts('packages/database',`../auth/test/${test}`); }
    finally { sqlFile(`tools/scripts/fixtures/${label}-${cleanup}.sql`); }
  }
  ts('packages/database','../auth/test/better-auth-persistence-verification.ts');
  try {
    sqlFile('tools/scripts/fixtures/request-preclean.sql');
    const output = pnpm(['--dir','apps/api','exec','tsx','test/e2e/handover-auth-bootstrap.ts'], {stdio: ['ignore','pipe','inherit']});
    const id = output.match(/AUTH_USER_ID=([a-f0-9-]{36})/)?.[1];
    if (!id) throw Error('Missing Better Auth fixture identity');
    sqlFile('tools/scripts/fixtures/request-setup.sql',['-v',`auth_user_id=${id}`]);
    ts('apps/api','test/e2e/auth-boundary-verification.ts');
  } finally { sqlFile('tools/scripts/fixtures/request-cleanup.sql'); }
  ts('packages/database','test/pretenant-context-verification.ts');
  for (const file of ['workspace-resolution','selected-context','person','edir','equb-core','equb-participation','domain-coexistence']) ts('apps/api',`test/e2e/${file}-verification.ts`);
  await startup();
}
async function startup() {
  const children = [];
  const start = (dir, args, env = {}) => {
    const child = spawn(process.execPath,args,{cwd:resolve(root,dir),env:{...process.env,...env},stdio:'inherit',windowsHide:true});
    children.push(child); return child;
  };
  const wait = async (url, child) => {
    for (let i=0;i<120;i++) {
      if (child.exitCode !== null) throw Error('Startup process exited');
      try { const res=await fetch(url); if(res.ok) return res; } catch {}
      await new Promise(r=>setTimeout(r,500));
    }
    throw Error(`Startup timeout: ${url}`);
  };
  try {
    const api=start('apps/api',['--import','tsx','src/main.ts'],{API_PORT:'3210',API_ORIGIN:'http://localhost:3210',WEB_ORIGIN:'http://localhost:3211'});
    await wait('http://localhost:3210/api/auth/get-session',api);
    const web=start('apps/web',[webRequire.resolve('next/dist/bin/next'),'start','--port','3211'],{API_ORIGIN:'http://localhost:3210',WEB_ORIGIN:'http://localhost:3211',NODE_ENV:'production'});
    await wait('http://localhost:3211/login',web);
    console.log('[PASS] API auth endpoint and production frontend login startup');
  } finally {
    for(const child of children) if(child.exitCode===null) child.kill();
    await Promise.all(children.map(child => child.exitCode!==null ? Promise.resolve() : new Promise(r=>child.once('exit',r))));
  }
}
async function disposable() {
  const name='biquedir-handover-'+randomBytes(5).toString('hex');
  const password=randomBytes(24).toString('hex');
  const env={...process.env,POSTGRES_PASSWORD:password};
  run('docker',['run','--detach','--name',name,'--publish','127.0.0.1::5432','--env','POSTGRES_PASSWORD','--env','POSTGRES_USER=biquedir','--env','POSTGRES_DB=biquedir_handover','postgres:16'],{env});
  try {
    process.env.BIQUEDIR_TEST_CONTAINER=name;
    for(let i=0;i<90;i++) {
      const ready=spawnSync('docker',['exec',name,'pg_isready','-U','biquedir','-d','biquedir_handover'],{stdio:'ignore',windowsHide:true});
      if(ready.status===0) break;
      if(i===89) throw Error('Disposable PostgreSQL startup timeout');
      await new Promise(r=>setTimeout(r,500));
    }
    const port=run('docker',['port',name,'5432/tcp'],{stdio:['ignore','pipe','inherit']}).split(':').at(-1);
    process.env.DIRECT_URL=`postgresql://biquedir:${password}@127.0.0.1:${port}/biquedir_handover`;
    process.env.DATABASE_URL=`postgresql://biquedir_app:${password}@127.0.0.1:${port}/biquedir_handover`;
    process.env.BETTER_AUTH_SECRET=randomBytes(32).toString('hex');
    process.env.API_ORIGIN='http://localhost:3000';
    process.env.WEB_ORIGIN='http://localhost:3001';
    process.env.API_PORT='3000';
    process.env.NODE_ENV='development';
    sql(`CREATE ROLE biquedir_app LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;`);
    await suite();
  } finally {
    run('docker',['stop',name]);
    console.log(`Disposable container retained stopped for review: ${name}. Remove only after approval.`);
  }
}
try {
  if(mode==='disposable') await disposable();
  else if(mode==='integration') await suite();
  else if(mode==='startup') { assertDisposable(); await startup(); }
  else if(mode==='unit') {
    pnpm(['--filter','@biquedir/web','test']);
    run(process.execPath,['--experimental-strip-types','packages/validation/test/shared-validation-verification.mjs']);
    run(process.execPath,['--experimental-strip-types','packages/validation/test/tenant-settings-verification.mjs']);
  } else if(mode==='dev') {
    await runDev(process.argv[3] ?? 'all');
  } else if(mode==='start' || mode==='build') {
    const target=process.argv[3];
    if(target!=='web') throw Error(`Expected web target for ${mode}.`);
    runWeb(mode);
  } else throw Error(`Unknown command: ${mode}`);
} catch(error) { console.error(error); process.exitCode=1; }

function readPort(name) {
  const defaults={WEB_PORT:'4002'};
  const value=process.env[name]?.trim() || defaults[name];
  const port=Number(value);
  if(!value || !Number.isInteger(port) || port<1 || port>65535) {
    throw Error(`${name} must be an integer between 1 and 65535.`);
  }
  return String(port);
}

async function waitForApi(api, url) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (api.exitCode !== null) throw Error('The API exited before its authentication endpoint became ready.');
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_000) });
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw Error(`API startup timed out: ${url}`);
}
