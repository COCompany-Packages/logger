import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const explicitArg = args.find((a) => a.startsWith('--type='))?.split('=')[1] ?? 'auto';
const githubOutput = process.env.GITHUB_OUTPUT;

function run(cmd, allowFail = false, timeout = 15000) {
  try {
    return execSync(cmd, { cwd: ROOT, encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (err) {
    if (allowFail) return '';
    throw err;
  }
}

function parseSemver(version) {
  const match = String(version).trim().match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) throw new Error(`Invalid SemVer version: "${version}"`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

function bumpSemver(version, bumpType) {
  const [major, minor, patch] = parseSemver(version);
  if (bumpType === 'major') return `${major + 1}.0.0`;
  if (bumpType === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

function detectBumpFromCommits() {
  const lastTag = run('git describe --tags --abbrev=0 --match "v[0-9]*"', true);
  const range = lastTag ? `${lastTag}..HEAD` : 'HEAD';
  const rawLog = run(`git log ${range} --format=%B---COMMIT_END---`, true);
  if (!rawLog) return 'patch';

  const messages = rawLog
    .split('---COMMIT_END---')
    .map((m) => m.trim())
    .filter(Boolean);

  let level = 'patch';
  for (const msg of messages) {
    if (/BREAKING CHANGE:/i.test(msg) || /^[a-z]+(\([^)]+\))?!:/m.test(msg)) {
      return 'major';
    }
    if (/^feat(\([^)]+\))?:/m.test(msg)) {
      level = 'minor';
    }
  }
  return level;
}

const pkgPath = resolve(ROOT, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const localVersion = pkg.version;

// Query npm registry for the latest published version (returns empty string if unpublished or offline)
const offline = args.includes('--offline');
const registryFlag = process.env.NPM_REGISTRY_URL ? ` --registry "${process.env.NPM_REGISTRY_URL}"` : '';
const publishedVersion = offline
  ? ''
  : run(`npm view "${pkg.name}" version${registryFlag} --fetch-retries=0 --fetch-timeout=4000`, true, 6000);

let nextVersion;
let bumpType = explicitArg;

if (!publishedVersion && explicitArg === 'auto') {
  // First-ever publish: use the current package.json version (e.g., 1.0.0)
  nextVersion = localVersion;
  bumpType = 'initial';
} else {
  const baseVersion =
    publishedVersion && compareSemver(publishedVersion, localVersion) > 0
      ? publishedVersion
      : localVersion;

  if (bumpType === 'auto') {
    bumpType = detectBumpFromCommits();
  }
  if (!['major', 'minor', 'patch'].includes(bumpType)) {
    throw new Error(`Unsupported bump type "${bumpType}". Expected auto | patch | minor | major.`);
  }
  nextVersion = bumpSemver(baseVersion, bumpType);
}

if (!dryRun && nextVersion !== localVersion) {
  pkg.version = nextVersion;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  const lockPath = resolve(ROOT, 'package-lock.json');
  if (existsSync(lockPath)) {
    const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
    lock.version = nextVersion;
    if (lock.packages && lock.packages['']) {
      lock.packages[''].version = nextVersion;
    }
    writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
  }
}

if (githubOutput) {
  const lines = [
    `previous_version=${localVersion}`,
    `published_version=${publishedVersion || 'none'}`,
    `version=${nextVersion}`,
    `tag=v${nextVersion}`,
    `bump_type=${bumpType}`,
  ].join('\n');
  writeFileSync(githubOutput, `${lines}\n`, { flag: 'a' });
}

console.log(
  JSON.stringify({
    package: pkg.name,
    previousVersion: localVersion,
    publishedVersion: publishedVersion || null,
    nextVersion,
    tag: `v${nextVersion}`,
    bumpType,
    dryRun,
  }),
);
