import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const bumpType = args.find((a) => a.startsWith('--bump-type='))?.split('=')[1] ?? 'release';
const versionArg = args.find((a) => a.startsWith('--version='))?.split('=')[1];
const sourceCi =
  process.env.GITHUB_ACTIONS === 'true'
    ? 'GitHub Actions'
    : process.env.GITLAB_CI === 'true'
      ? 'GitLab CI'
      : 'Local CLI';

function run(cmd, allowFail = false) {
  try {
    return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (err) {
    if (allowFail) return '';
    throw err;
  }
}

const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
const version = versionArg || pkg.version;
const tag = `v${version}`;
const npmUrl = `https://www.npmjs.com/package/${pkg.name}/v/${version}`;
const today = Temporal.Now.plainDateISO().toString();
const publishedAt = Temporal.Now.instant().toString();
const commitSha = run('git rev-parse --short HEAD', true) || 'local';

function collectCommits() {
  const lastTag = run('git describe --tags --abbrev=0 --match "v[0-9]*"', true);
  const range = lastTag ? `${lastTag}..HEAD` : 'HEAD';
  const raw = run(`git log ${range} --format=%h%x1f%s%x1f%b%x1e`, true);
  if (!raw) return [];

  const entries = raw
    .split('\x1e')
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const [hash = '', subject = '', body = ''] = chunk.split('\x1f');
      return { hash: hash.trim(), subject: subject.trim(), body: body.trim() };
    })
    .filter(
      (c) =>
        c.subject.length > 0 &&
        !c.subject.startsWith('chore(release):') &&
        !c.subject.includes('[skip ci]'),
    );

  return entries;
}

function categorize(commits) {
  const breaking = [];
  const features = [];
  const fixes = [];
  const other = [];

  for (const c of commits) {
    const line = `- ${c.subject} (\`${c.hash}\`)`;
    if (/BREAKING CHANGE:/i.test(c.body) || /^[a-z]+(\([^)]+\))?!:/.test(c.subject)) {
      breaking.push(line);
    } else if (/^feat(\([^)]+\))?:/.test(c.subject)) {
      features.push(line);
    } else if (/^fix(\([^)]+\))?:/.test(c.subject)) {
      fixes.push(line);
    } else {
      other.push(line);
    }
  }
  return { breaking, features, fixes, other };
}

function buildSectionEn(groups) {
  const lines = [
    `## [${tag}] - ${today}`,
    '',
    `- **npm package:** [\`${pkg.name}@${version}\`](${npmUrl})`,
    `- **Published at (UTC):** \`${publishedAt}\``,
    `- **Release type:** \`${bumpType}\` | **Pipeline:** ${sourceCi} | **Commit:** \`${commitSha}\``,
    '',
  ];
  if (groups.breaking.length > 0) {
    lines.push('### Breaking Changes', ...groups.breaking, '');
  }
  if (groups.features.length > 0) {
    lines.push('### Features', ...groups.features, '');
  }
  if (groups.fixes.length > 0) {
    lines.push('### Fixes', ...groups.fixes, '');
  }
  if (groups.other.length > 0) {
    lines.push('### Maintenance & Other Changes', ...groups.other, '');
  }
  if (
    groups.breaking.length === 0 &&
    groups.features.length === 0 &&
    groups.fixes.length === 0 &&
    groups.other.length === 0
  ) {
    lines.push('- Automated npm release.', '');
  }
  return lines.join('\n');
}

function buildSectionEs(groups) {
  const lines = [
    `## [${tag}] - ${today}`,
    '',
    `- **Paquete npm:** [\`${pkg.name}@${version}\`](${npmUrl})`,
    `- **Publicado en (UTC):** \`${publishedAt}\``,
    `- **Tipo de versión:** \`${bumpType}\` | **Pipeline:** ${sourceCi} | **Commit:** \`${commitSha}\``,
    '',
  ];
  if (groups.breaking.length > 0) {
    lines.push('### Cambios incompatibles (Breaking Changes)', ...groups.breaking, '');
  }
  if (groups.features.length > 0) {
    lines.push('### Nuevas funcionalidades', ...groups.features, '');
  }
  if (groups.fixes.length > 0) {
    lines.push('### Correcciones', ...groups.fixes, '');
  }
  if (groups.other.length > 0) {
    lines.push('### Mantenimiento y otros cambios', ...groups.other, '');
  }
  if (
    groups.breaking.length === 0 &&
    groups.features.length === 0 &&
    groups.fixes.length === 0 &&
    groups.other.length === 0
  ) {
    lines.push('- Publicación automática en npm.', '');
  }
  return lines.join('\n');
}

function prependRelease(filePath, header, section, marker) {
  const current = existsSync(filePath) ? readFileSync(filePath, 'utf8') : header;
  if (current.includes(`## [${tag}]`)) {
    return current;
  }
  const idx = current.indexOf(marker);
  if (idx === -1) {
    return `${current.trimEnd()}\n\n${section}\n`;
  }
  const insertAt = idx + marker.length;
  const before = current.slice(0, insertAt).trimEnd();
  const after = current.slice(insertAt).trimStart();
  return after ? `${before}\n\n${section}\n${after}` : `${before}\n\n${section}\n`;
}

const commits = collectCommits();
const groups = categorize(commits);
const sectionEn = buildSectionEn(groups);
const sectionEs = buildSectionEs(groups);

const headerEn = `# Changelog — \`${pkg.name}\`\n\n> **Language:** **English** | [Español](./CHANGELOG.es.md)\n\nAll automated npm releases and changes for \`${pkg.name}\` are recorded in this file.\n\n<!-- releases -->\n`;
const headerEs = `# Registro de Cambios — \`${pkg.name}\`\n\n> **Idioma:** [English](./CHANGELOG.md) | **Español**\n\nTodas las publicaciones automáticas en npm y cambios de \`${pkg.name}\` se registran en este archivo.\n\n<!-- releases -->\n`;

const updatedEn = prependRelease(resolve(ROOT, 'CHANGELOG.md'), headerEn, sectionEn, '<!-- releases -->');
const updatedEs = prependRelease(resolve(ROOT, 'CHANGELOG.es.md'), headerEs, sectionEs, '<!-- releases -->');

if (!dryRun) {
  writeFileSync(resolve(ROOT, 'CHANGELOG.md'), updatedEn, 'utf8');
  writeFileSync(resolve(ROOT, 'CHANGELOG.es.md'), updatedEs, 'utf8');
  writeFileSync(resolve(ROOT, '.release-notes.md'), `${sectionEn}\n`, 'utf8');
}

console.log(
  JSON.stringify({
    package: pkg.name,
    version,
    tag,
    commitCount: commits.length,
    publishedAt,
    dryRun,
  }),
);
