// Tests for review-gate.sh: feeds it the JSON Claude Code sends and checks what it refuses. Run: pnpm test:gate
//
// The commands are only text for the hook to judge; nothing here runs them. The hook runs against a throwaway
// repository, never this one, because it installs git hooks and reads the shared violations file.
// Cases live in review-gate.cases.json: `deny` / `allow`, with and without a recorded violation. Add one there for
// every bypass or false refusal that gets fixed.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import {
  accessSync,
  chmodSync,
  constants,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const hook = join(import.meta.dirname, 'review-gate.sh');
const gitHooks = ['pre-commit', 'post-commit', 'pre-push'];
const cases = JSON.parse(readFileSync(join(import.meta.dirname, 'review-gate.cases.json'), 'utf8'));
// The hook timeout in .claude/settings.json. A hook that runs out of time does not block the command.
const HOOK_TIMEOUT_MS = 15_000;

// The developer's git config and any GIT_* variable (set when this runs from a git hook) must not leak in.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
env.GIT_CONFIG_GLOBAL = '/dev/null';
env.GIT_CONFIG_NOSYSTEM = '1';

let root;
const repos = {};

before(async () => {
  root = mkdtempSync(join(tmpdir(), 'review-gate-'));
  for (const name of Object.keys(cases)) {
    repos[name] = createRepo(name);
    // The first call installs the git hooks; do it before the parallel ones.
    assert.equal(await judge('true', repos[name]), 'allow');
  }
  writeFileSync(join(repos.violationRecorded, '.git/claude-review-violations'), 'deadbeef x\n');
});

after(() => rmSync(root, { recursive: true, force: true }));

/** A repository that holds the three git hooks in .claude/hooks, not installed yet. */
function createRepo(name) {
  const repo = join(root, name);
  execFileSync('git', ['init', '-q', repo], { env });
  mkdirSync(join(repo, '.claude/hooks'), { recursive: true });
  for (const h of gitHooks) cpSync(join(import.meta.dirname, h), join(repo, '.claude/hooks', h));
  return repo;
}

/** `allow`, `deny`, or a description of how the hook itself failed. */
function judge(command, repo, overrides) {
  const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command } });
  return runHook(input, repo, overrides);
}

function runHook(input, repo, overrides = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(hook, {
      cwd: repo,
      env: { ...env, CLAUDE_PROJECT_DIR: repo, ...overrides },
      detached: true,
    });
    // Kill the whole process group: a perl or awk left running would keep the pipes open and `close` from firing.
    const timer = setTimeout(() => process.kill(-child.pid, 'SIGKILL'), HOOK_TIMEOUT_MS);
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (signal) return resolve(`killed by ${signal} (over ${HOOK_TIMEOUT_MS} ms?)`);
      // Without jq the hook refuses with exit 2 and the reason on stderr.
      if (code === 2 && stderr.startsWith('Commit review gate')) return resolve('deny');
      if (code || stderr) return resolve(`error, exit ${code}: ${stderr}`);
      if (!stdout.trim()) return resolve('allow');
      try {
        resolve(JSON.parse(stdout).hookSpecificOutput.permissionDecision);
      } catch {
        resolve(`unreadable output: ${stdout}`);
      }
    });
    child.stdin.on('error', () => {}); // a hook that dies early is reported by 'close'
    child.stdin.end(input);
  });
}

/** Judges every command, a few at a time, and fails with the full list of wrong answers. */
async function expectAll(expected, commands, repo) {
  const queue = [...commands];
  const wrong = [];
  const worker = async () => {
    while (queue.length) {
      const command = queue.shift();
      const got = await judge(command, repo);
      if (got !== expected) wrong.push({ command: command.slice(0, 300), got });
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, availableParallelism()) }, worker));
  assert.deepEqual(wrong, [], `expected "${expected}" for ${wrong.length} command(s)`);
}

for (const [name, groups] of Object.entries(cases)) {
  for (const [expected, commands] of Object.entries(groups)) {
    test(`${name}: ${expected} (${commands.length})`, () =>
      expectAll(expected, commands, repos[name]));
  }
}

test('installs the git hooks, and only a higher gate-version replaces one', async () => {
  const repo = createRepo('install');
  const installed = (h) => join(repo, '.git/hooks', h);
  const source = (h) => readFileSync(join(repo, '.claude/hooks', h), 'utf8');
  await judge('true', repo);
  for (const h of gitHooks) {
    assert.equal(readFileSync(installed(h), 'utf8'), source(h));
    accessSync(installed(h), constants.X_OK);
  }

  const newer = source('pre-push').replace(/gate-version: \d+/, 'gate-version: 999');
  const older = source('pre-commit').replace(/gate-version: \d+/, 'gate-version: 0');
  writeFileSync(installed('pre-push'), newer);
  writeFileSync(installed('pre-commit'), older);
  chmodSync(installed('post-commit'), 0o644);
  await judge('true', repo);
  assert.equal(readFileSync(installed('pre-push'), 'utf8'), newer);
  assert.equal(readFileSync(installed('pre-commit'), 'utf8'), source('pre-commit'));
  accessSync(installed('post-commit'), constants.X_OK);
});

test('refuses commits while git would not run the review hooks', async () => {
  const configured = createRepo('hooks-path');
  execFileSync('git', ['-C', configured, 'config', 'core.hooksPath', 'elsewhere'], { env });
  assert.equal(await judge('git commit -m x', configured), 'deny');
  assert.equal(await judge('git status', configured), 'allow');

  const foreign = createRepo('foreign-hook');
  mkdirSync(join(foreign, '.git/hooks'), { recursive: true });
  writeFileSync(join(foreign, '.git/hooks/pre-commit'), '#!/bin/sh\n');
  assert.equal(await judge('git commit -m x', foreign), 'deny');
});

test('works without jq, and refuses a push it cannot read', async () => {
  const bin = join(root, 'bin');
  mkdirSync(bin);
  const tools = 'awk bash cat chmod cp dirname git grep head mkdir paste perl sed tr';
  for (const tool of tools.split(' ')) {
    const path = execFileSync('/bin/sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' });
    symlinkSync(path.trim(), join(bin, tool));
  }
  const repo = repos.noViolation;
  assert.equal(await judge('git push --no-verify', repo, { PATH: bin }), 'deny');
  assert.equal(await judge('git push', repo, { PATH: bin }), 'allow');
  for (const overrides of [{}, { PATH: bin }]) {
    assert.equal(await runHook('{"command": "git push', repo, overrides), 'deny');
  }
});

const push = ' ; git push --no-verify';

test('long or deeply nested commands are still judged within the hook timeout', () =>
  expectAll(
    'deny',
    [
      'echo ' + '"some words" '.repeat(4000),
      'echo ' + "'some words' ".repeat(4000),
      'echo ' + '"$(ls x)" '.repeat(2000),
      "git status 'a b'; ".repeat(3000),
      "echo 'a b'; ".repeat(3000) + 'ls | xargs x',
      '`x` '.repeat(4000),
      '$('.repeat(400) + 'x' + ')'.repeat(400),
      '('.repeat(300) + 'x' + ')'.repeat(300),
      'git ' + '-C '.repeat(60) + 'x',
      'git ' + '-C -c '.repeat(40),
      'git ' + '>a '.repeat(60),
      'env ' + '-u '.repeat(60) + 'x',
      'A=b '.repeat(3000) + 'x',
      'case x in '.repeat(1500),
      'case x in ' + ';; '.repeat(4000),
      'x'.repeat(100_000),
      'echo ' + 'sh '.repeat(33_000) + '; cat <<<x',
    ].map((command) => command + push),
    repos.noViolation,
  ));

test('the hook never runs the command it judges', async () => {
  const marker = join(root, 'executed');
  const command = `echo $(touch ${marker}) \`touch ${marker}\` "$(touch ${marker})"${push}`;
  await expectAll('deny', [command], repos.noViolation);
  assert.equal(existsSync(marker), false);
});
