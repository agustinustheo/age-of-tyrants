// The name of a build, for error reports: age-of-tyrants@1.2.0+abc1234
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** GIT_COMMIT gives the commit where there is no Git, like in a container. */
export function releaseName(): string {
  const { version } = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  ) as { version: string };
  const commit = (process.env.GIT_COMMIT || headCommit()).trim().slice(0, 7);
  return `age-of-tyrants@${version}${commit ? `+${commit}` : ''}`;
}

function headCommit(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return '';
  }
}
