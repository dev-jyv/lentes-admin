# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Admin panel (internal SPA, no SSR) for a contact-lens store. Angular 22, zoneless, Tailwind v4, Vitest, pnpm. UI text and docs are in Spanish. Decisions live in `docs/ADMIN.md` (phases A1–A5, status); general spec in `docs/SPEC.md`. Sibling repos `lentes-api` and `lentes-web` are separate (not a monorepo).

## Commands

- `pnpm start --port 4301` — dev server (uses `environment.development.ts`)
- `pnpm build` / `pnpm test` (Vitest via `ng test`)
- `pnpm run deploy` — `ng build` + `wrangler deploy` to the `lentes-admin` Worker (static assets, `wrangler.jsonc`); production values in `environment.ts`. Not `pnpm deploy` (a pnpm builtin). Merging to `main` deploys automatically (`.github/workflows/deploy.yml`, secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`); run it by hand only to redeploy
- Single test: `pnpm test --include src/app/core/money.spec.ts`
- `pnpm test:gate` — tests of the commit review gate's command check; run it after editing `.claude/hooks/review-gate.sh`, and add a case to `review-gate.cases.json` for every bypass or false refusal you fix
- `pnpm api:gen` — regenerate API clients with orval; `pnpm api:sync` — first copies `../lentes-api/api/openapi.yaml` into `openapi/openapi.yaml`

## Architecture

- **Generated API client** (`orval.config.ts`, `clean: true`, so never hand-edit): `src/app/api/generated` from `openapi/openapi.yaml` (copy of `lentes-api`'s contract, the source of truth; `pnpm api:sync`). The API has no tags, so every operation lives on `DefaultService`.
- **`core/api.interceptor.ts`**: generated URLs are relative (`/v1/...`). Interceptor prefixes `environment.apiUrl`, adds the Bearer, and sends credentials only on `/v1/auth/*` (refresh-token cookie).
- **Auth** (`core/auth.service.ts`, `core/guards.ts`): no Supabase here; login/refresh/logout go through the API's `/v1/auth/*` (it talks to Supabase). Access token in memory only; refresh token is an httpOnly API cookie, restored lazily in `whenReady()` (not the constructor: the interceptor injects the service). Admin only if the session's `role === 'admin'` (from `app_metadata`, never `user_metadata`). Guard is UX only; API enforces 403.
- **Routing**: all feature routes lazy-load default-exported components under `features/<area>/`, nested in `layout/shell` behind `adminGuard` (`app.routes.ts`).
- **Texts (`core/i18n.ts`, `src/i18n/es-MX.json`)**: all static UI text lives in the JSON and is read through i18next, the same library as `lentes-web`. In templates use the pipe `{{ 'key' | t: { value } }}` (import `TPipe`); in TypeScript use `t('key')`.
- **`core/`** holds pure helpers with specs: `money.ts` (money is integer cents; UI captures pesos, convert here, never floats), `problem.ts` (RFC 9457 `problem+json` errors to messages), `order-flow.ts` (allowed order status transitions), `stock.ts`, `slug.ts`, etc.

## Commit Review Gate

Every commit first goes through two reviews of the staged diff:
1. Run `/code-review high`.
2. Run the `security-audit` skill as a focused review of that diff, not the full audit workflow.

Fix the real findings, re-stage, and report both results.

After both reviews, record the reviewed tree, run from the repo or worktree:

`git write-tree > "$(git rev-parse --absolute-git-dir)/claude-review-ok"`

Four hooks enforce the gate. The three git hooks act only when `CLAUDECODE=1`: commits and pushes from your own terminal are not affected. Every command run inside a Claude Code session inherits that variable, including `! git commit` typed into the prompt, so those go through the gate.
- **`.claude/hooks/pre-commit`** (git hook) hashes exactly what is being committed, including `-a`, pathspecs and `--only`.
  - It refuses the commit unless that hash matches the marker, so any change after the review blocks it again.
  - Concluding a conflicted merge or cherry-pick with `git commit` also goes through it.
- **`.claude/hooks/post-commit`** (git hook) consumes the marker after a reviewed commit.
  - git runs it even with `--no-verify`. A commit that skipped pre-commit is recorded, with its branch, in `claude-review-violations` in the common git dir (`.git/`), so removing a worktree does not erase the record.
  - The one exemption is a plain rebase replaying a commit of the branch's own history as is (same patch-id, and the source is not itself recorded). A `git cherry-pick` is recorded, because its source may never have gone through pre-commit. To move reviewed commits onto a new base, such as `origin/main` after a PR was merged, use `git rebase --onto origin/main <old-base>` instead.
- **`.claude/hooks/pre-push`** (git hook) refuses any push from this repository while a violation is recorded, from any worktree. It does not try to tell whether the push sends that commit, because a rebase or `git am` can carry its content under a new sha.
  - To clear one: run both reviews on that commit (`git show <sha>`), fix the findings in a new commit, and remove that commit's line from the file. The file is shared by every worktree, so leave other lines alone.
- **`.claude/hooks/review-gate.sh`** (PreToolUse Bash hook, registered in `.claude/settings.json`) keeps the git hooks installed and executable in the shared `.git/hooks`, which covers every worktree.
  - An installed hook is replaced only by a higher `gate-version`, so bump it when you edit a hook.
  - It refuses `push --no-verify`, which would skip pre-push, at any time and in any repository, including `lentes-api`: push without it. It accepts `--no-verify` only with commit, merge, rebase (without an exec), am, cherry-pick, revert or pull, and in read-only log, show, diff or grep (without `-O`), so a git alias cannot carry it. A command run through a variable is refused with it only if it could be a push (`$G push`, `$G $P`, `$P --no-verify`, or any when the command mentions a push). Any other unquoted `--no-verify` in a command that pushes is refused too, even one that only mentions it; quoted text given to a command that does not run it, such as `echo` or `gh`, is not.
  - While a violation is recorded, it refuses every push, in any repository, because pre-push acts only when `CLAUDECODE=1`. It recognizes push, `subtree push`, `send-pack` and `http-push`, not a push hidden behind a git alias. A variable or substitution as the command (`$PM push`) or as the git subcommand counts as a push.
  - It refuses defining a git alias or shell function that holds `--no-verify`.
  - It refuses commits while `core.hooksPath` is set anywhere, because git would ignore `.git/hooks`.
  - It refuses setting `core.hooksPath`, git config includes, `GIT_CONFIG_*` overrides, `GIT_CONFIG_GLOBAL` / `GIT_CONFIG_SYSTEM` / `HOME` / `XDG_CONFIG_HOME` around a commit or push, clearing or unexporting `CLAUDECODE`, and `commit-tree` / `update-ref` / `fast-import` / `replay` / `send-pack` / `http-push`, including inside aliases.
  - The `--no-verify` check reads every simple command that runs git anywhere in the text, including inside `sh -c`, `$(...)` and heredocs fed to a shell. It leaves out commit message values and a heredoc given to `git ... -F` in the same command. Quoted text passed to other commands, such as a `gh pr` body, is not checked, except `$(...)` or backticks inside double quotes, which the shell runs, text that `echo`, `printf` or `cat` pipes into a shell or xargs, and scripts given to `find -exec sh -c`. The other checks look only at simple commands that run git, with commit messages and heredoc bodies removed. Message values that hold `$(...)` or backticks are kept. Write commit messages that mention these words with `git commit -F - <<'EOF'`.

Limits:
- A clean merge, pull, `git am` or `git rebase --apply` runs no gate hook, and neither does a conflict resolved during them. Review what it brings in before running it.
- `git stash` writes commits without hooks, so pointing a branch at one (`git branch x 'stash@{0}^2'`) is not recorded. Do not build branches from stash commits.
- A clean rebase replays reviewed commits and records nothing. With `--rebase-merges`, each recreated merge is recorded.
- A `reword` during an interactive rebase is stopped by pre-commit, because the replayed tree carries no marker. Its content is unchanged and was already reviewed, so write the marker, then run `git rebase --continue`.
- A rebase that squashes or fixes up commits creates new combinations and is recorded. Review the result and clear the entry before pushing.
- A revert, including a range revert, writes new content and is recorded. Review it and clear the entry before pushing.
- An interactive rebase that drops or reorders commits replays each one as is, so nothing is recorded, although the result is a combination nobody reviewed. Review it before pushing.
- The `--no-verify` check does not follow indirection: a quoted variable value run later (`C="..."; eval "$C"`), or a `git -c` value or environment variable that git runs (`core.editor`, `diff.external`, `GIT_EDITOR`, `GIT_SEQUENCE_EDITOR` that adds exec lines, `GIT_EXTERNAL_DIFF`), is not read. Neither is a push hidden in a script file, or, while a violation is recorded, a push without the flag in text printed into a shell (`echo "git push" | sh`) or behind a wrapper the hook does not list (`npx dotenv -- git push`). Do not hide git commands that way.
- The gate keeps a cooperative agent honest. It cannot stop deliberate evasion, such as editing these hooks.

Never write the marker without running both reviews.

## Browser Support

The target is **Baseline Widely Available**. This matches Angular's default and the default of the Modern Web Guidance plugin (`modern-web-guidance@claude-plugins-official`, enabled in `.claude/settings.json`). Prefer native platform features from its guides over legacy patterns or new dependencies. Features that are not yet Widely Available need the fallback the guide recommends.

## Code Style and Angular Rules

You are an expert in TypeScript, Angular, and scalable web application development. You write functional, maintainable, performant, and accessible code following Angular and TypeScript best practices.

## TypeScript Best Practices

- Use strict type checking
- Prefer type inference when the type is obvious
- Avoid the `any` type; use `unknown` when type is uncertain

## Angular Best Practices

- Always use standalone components over NgModules
- Must NOT set `standalone: true` inside Angular decorators. It's the default in Angular v20+.
- Do NOT set `changeDetection: ChangeDetectionStrategy.OnPush` explicitly. `OnPush` is the default in Angular v22+.
- Use signals for state management
- Implement lazy loading for feature routes
- Do NOT use the `@HostBinding` and `@HostListener` decorators. Put host bindings inside the `host` object of the `@Component` or `@Directive` decorator instead
- Use `NgOptimizedImage` for all static images.
  - `NgOptimizedImage` does not work for inline base64 images.

## Accessibility Requirements

- It MUST pass all AXE checks.
- It MUST follow all WCAG AA minimums, including focus management, color contrast, and ARIA attributes.

### Components

- Keep components small and focused on a single responsibility
- Use `input()` and `output()` functions instead of decorators
- Use `model()` for two-way bound properties with `[(prop)]` syntax instead of pairing `input()` with `output()`
- Use `computed()` for derived state
- Use `linkedSignal()` for state derived from multiple reactive sources that must stay synchronized
- Prefer inline templates for small components
- Prefer Signal Forms (`@angular/forms/signals`) for new forms. They are stable in Angular v22+ and provide signal-based state, type-safe field access, and schema-based validation
- When not using Signal Forms, prefer Reactive forms instead of Template-driven ones
- Do NOT use `ngClass`, use `class` bindings instead
- Do NOT use `ngStyle`, use `style` bindings instead
- Do NOT import `CommonModule`, import only the directives and pipes the template uses, such as `AsyncPipe` or `DatePipe`
- When using external templates/styles, use paths relative to the component TS file.

## State Management

- Use signals for local component state
- Use `computed()` for derived state
- Keep state transformations pure and predictable
- Do NOT use `mutate` on signals, use `update` or `set` instead

## Templates

- Keep templates simple and avoid complex logic
- Use native control flow (`@if`, `@for`, `@switch`) instead of `*ngIf`, `*ngFor`, `*ngSwitch`
- Use the async pipe to handle observables
- Do not assume globals like (`new Date()`) are available.

## Services

- Design services around a single responsibility
- Use the `providedIn: 'root'` option for singleton services
- Prefer the `@Service` decorator over `@Injectable({providedIn: 'root'})` for new singleton services (Angular v22+)
- Use the `inject()` function instead of constructor injection
