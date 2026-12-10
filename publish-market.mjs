import { execFileSync, spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = import.meta.dirname;
const project = join(root, 'AI炒股');
const snapshot = 'AI炒股/data/snapshot.json';
const remote = 'git@github.com:14126071/Mars-Creative-Observatory.git';
const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' };

async function publish() {
  const checkout = await mkdtemp(join(tmpdir(), 'market-publish-'));
  try {
    execFileSync('git', ['clone', '--quiet', '--depth=1', '--branch', 'main', remote, checkout], {
      env, timeout: 60_000,
    });
    execFileSync(process.execPath, ['scripts/ledger.mjs', 'publish-snapshot'], {
      cwd: project, stdio: 'inherit',
    });
    await copyFile(join(root, snapshot), join(checkout, snapshot));
    const git = (...args) => execFileSync('git', args, {
      cwd: checkout, env, encoding: 'utf8', timeout: 60_000,
    }).trim();

    if (!git('status', '--porcelain', '--', snapshot)) {
      console.log('远端 main 已包含当前账本，跳过重复发布。');
      return true;
    }

    git('add', '--', snapshot);
    git('commit', '-m', 'chore: update market ledger snapshot');
    const commit = git('rev-parse', '--short', 'HEAD');
    const push = spawnSync('git', ['push', 'origin', 'HEAD:refs/heads/main'], {
      cwd: checkout, env, encoding: 'utf8', timeout: 60_000,
    });
    if (push.status === 0) {
      console.log('公开账本已推送到 main：' + commit);
      return true;
    }
    const error = push.stderr || push.error?.message || 'git push 失败';
    if (/\[(?:remote )?rejected\].*(?:fetch first|non-fast-forward)/.test(error)) {
      console.log('远端已更新，将从最新 main 重新发布。');
      return false;
    }
    throw new Error(error.trim());
  } finally {
    await rm(checkout, { recursive: true, force: true });
  }
}

for (let attempt = 0; attempt < 3; attempt++) {
  if (await publish()) process.exit(0);
}
throw new Error('远端 main 连续更新，本次未推送。可以重跑 npm run publish:market。');
