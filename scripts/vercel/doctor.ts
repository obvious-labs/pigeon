import { readFileSync } from 'node:fs';
import { expectedSettings } from './expected-settings';
import { vercelConfig } from './config';

/**
 * Read-only drift check, runnable by any agent:
 * 1. vercel.json matches scripts/vercel/config.ts (the manifest is a build product).
 * 2. The live Vercel project matches scripts/vercel/expected-settings.ts.
 *
 * Needs VERCEL_TOKEN (or VERCEL_API_TOKEN) in the environment for the live
 * check; without it, only the manifest check runs and the doctor says so.
 */

const problems: string[] = [];

// 1. Manifest drift.
const manifest = JSON.parse(readFileSync('vercel.json', 'utf8'));
for (const [key, value] of Object.entries(vercelConfig)) {
  if (JSON.stringify(manifest[key]) !== JSON.stringify(value)) {
    problems.push(
      `vercel.json is out of date with scripts/vercel/config.ts at "${key}" — run pnpm vercel:sync`,
    );
  }
}

// 2. Live project drift.
const token = process.env.VERCEL_TOKEN ?? process.env.VERCEL_API_TOKEN;
if (!token) {
  process.stdout.write(
    'vercel.json matches scripts/vercel/config.ts. Live-project check skipped: no VERCEL_TOKEN in the environment.\n' +
      expectedSettings.manual.map((m) => `manual: ${m}`).join('\n') +
      '\n',
  );
  process.exit(0);
}

const teamId = process.env.VERCEL_TEAM_ID;
const headers = { Authorization: `Bearer ${token}` };
const teamQuery = teamId ? `teamId=${teamId}` : '';

const projectsRes = await fetch(`https://api.vercel.com/v9/projects?${teamQuery}`, { headers });
if (!projectsRes.ok) {
  process.stderr.write(`vercel:doctor could not list projects: HTTP ${projectsRes.status}\n`);
  process.exit(1);
}
const projects = (await projectsRes.json()) as { projects: Array<{ name: string; id: string }> };
const project = projects.projects.find((p) => p.name === 'pigeon');
if (!project) {
  problems.push(
    'No Vercel project named "pigeon" exists yet — create it or point the doctor at the right name',
  );
}

if (project) {
  const projectRes = await fetch(`https://api.vercel.com/v9/projects/${project.id}?${teamQuery}`, {
    headers,
  });
  if (!projectRes.ok) {
    process.stderr.write(`vercel:doctor could not read the project: HTTP ${projectRes.status}\n`);
    process.exit(1);
  }
  const detail = (await projectRes.json()) as {
    gitProviderOptions?: Record<string, unknown>;
    commandForIgnoringBuildStep?: string | null;
  };
  for (const [key, expected] of Object.entries(expectedSettings.git)) {
    const actual =
      key === 'commandForIgnoringBuildStep'
        ? detail.commandForIgnoringBuildStep
        : detail.gitProviderOptions?.[key];
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      problems.push(
        `Project setting ${key} is ${JSON.stringify(actual)} on the live project, expected ${JSON.stringify(expected)}`,
      );
    }
  }

  const envRes = await fetch(`https://api.vercel.com/v9/projects/${project.id}/env?${teamQuery}`, {
    headers,
  });
  if (!envRes.ok) {
    process.stderr.write(`vercel:doctor could not read env vars: HTTP ${envRes.status}\n`);
    process.exit(1);
  }
  const envs = (await envRes.json()) as { envs: Array<{ key: string; target: string[] }> };
  for (const expected of expectedSettings.envVars) {
    const found = envs.envs.find((e) => e.key === expected.name);
    if (!found) {
      problems.push(`Environment variable ${expected.name} is missing from the live project`);
      continue;
    }
    for (const target of expected.targets) {
      if (!found.target.includes(target)) {
        problems.push(`Environment variable ${expected.name} is not enabled for ${target}`);
      }
    }
  }
}

if (problems.length > 0) {
  process.stderr.write(
    `vercel:doctor found drift:\n${problems.map((p) => `  - ${p}`).join('\n')}\n`,
  );
  process.exit(1);
}
process.stdout.write(
  'vercel:doctor: no drift. Manifest matches scripts/vercel/config.ts; live project matches expected-settings.\n',
);
