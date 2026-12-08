#!/usr/bin/env bash
# PreToolUse (Bash) side of the lentes-admin commit review gate.
#
# The checks live in git hooks that see the real commit or push, whatever form the command takes and whichever
# worktree it runs in (all three act only when CLAUDECODE=1, i.e. inside Claude Code):
#   .claude/hooks/pre-commit   refuses a commit whose tree was not reviewed;
#   .claude/hooks/post-commit  records a commit that skipped pre-commit (--no-verify) as a violation;
#   .claude/hooks/pre-push     refuses any push while a violation is recorded.
# This hook:
#   1. keeps them installed and executable in the repository's common .git/hooks, on every Bash call. An installed
#      hook is replaced only by a higher `gate-version` (bump it when editing a hook), so an older branch cannot
#      downgrade the gate for every worktree;
#   2. refuses `push --no-verify` (which skips pre-push) at any time, and every push while a violation is recorded,
#      in any repository. It also refuses defining an alias or shell function that holds --no-verify;
#   3. refuses the cheap ways to switch the hooks off: setting core.hooksPath (or git config includes / GIT_CONFIG_*),
#      clearing CLAUDECODE around a commit or push, and commit-tree / update-ref; and refuses commits while
#      core.hooksPath is configured anywhere (git would ignore .git/hooks).
# Check 2 reads the command text; checks 3 look only at simple commands that run git, with commit messages and heredoc
# bodies removed (unless they hold $(...) or backticks), so text that merely mentions these words is not refused. It never runs git on paths taken from the command (a pre-permission
# `git` in an arbitrary repo could run that repo's configured fsmonitor); it only reads the project's own repository,
# never its index. It keeps a cooperative agent honest; it cannot stop deliberate evasion (e.g. editing these hooks).
set -u
export LC_ALL=C # byte semantics: accented text must not break awk/tr/grep

gate="Commit review gate (lentes-admin)"
input=$(cat)
raw_git() { printf '%s' "$input" | grep -Eq 'git.*(commit|push)'; }

deny() {
  if command -v jq >/dev/null 2>&1; then
    jq -n --arg r "$1" '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: $r}}'
    exit 0
  fi
  printf '%s\n' "$1" >&2
  exit 2
}

# 1. Keep the hooks installed (needs neither jq nor perl). Problems are reported later, and only for commits/pushes.
project=${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}
common=$(git -C "$project" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || common=""
if [ ! -d "$common" ]; then # git < 2.31 has no --path-format: resolve the plain (maybe relative) answer instead
  c=$(git -C "$project" rev-parse --git-common-dir 2>/dev/null) && [ -n "$c" ] \
    && common=$(cd "$project" && cd "$c" 2>/dev/null && pwd -P) || common=""
fi
version() { sed -n 's/.*gate-version: \([0-9][0-9]*\).*/\1/p' "$1" 2>/dev/null | head -n 1; }
install_err=""
if [ -f "$project/.claude/hooks/pre-commit" ]; then
  if [ -z "$common" ]; then
    install_err="${install_err}${install_err:+ }cannot find the git directory of $project to install the review hooks."
  else
    for h in pre-commit post-commit pre-push; do
      src="$project/.claude/hooks/$h" dst="$common/hooks/$h"
      [ -f "$src" ] || continue
      if [ -f "$dst" ] && ! grep -q 'lentes-admin commit review gate' "$dst"; then
        install_err="${install_err}${install_err:+ }$dst already holds a different $h hook. Merge .claude/hooks/$h into it by hand, then retry."
        continue
      fi
      if [ ! -f "$dst" ] || [ -z "$(version "$dst")" ] || [ "$(version "$src")" -gt "$(version "$dst")" ] 2>/dev/null; then
        { mkdir -p "$common/hooks" && cp "$src" "$dst"; } 2>/dev/null || install_err="${install_err}${install_err:+ }could not install $dst."
      fi
      if [ -f "$dst" ] && [ ! -x "$dst" ]; then chmod +x "$dst" 2>/dev/null || install_err="${install_err}${install_err:+ }could not make $dst executable."; fi
    done
    # Set, even to an empty value, in the repository or in any worktree's own config (extensions.worktreeConfig).
    while IFS= read -r wt; do
      if hp=$(git -C "$wt" config --get core.hooksPath 2>/dev/null); then
        install_err="${install_err}${install_err:+ }core.hooksPath is set ($hp) for $wt, so git ignores the review hooks in .git/hooks. Unset it or merge .claude/hooks/* into that directory, then retry."
        break
      fi
    done <<EOF
$project
$(git -C "$project" worktree list --porcelain 2>/dev/null | sed -n 's/^worktree //p')
EOF
  fi
fi

# Read the command; fail closed for anything that looks like a commit or push when it cannot be read.
if command -v jq >/dev/null 2>&1 && cmd=$(printf '%s' "$input" | jq -er '.tool_input.command // ""' 2>/dev/null); then
  :
elif command -v perl >/dev/null 2>&1 \
  && cmd=$(printf '%s' "$input" | perl -CO -MJSON::PP -0777 -ne 'my $d = decode_json($_); print((($d->{tool_input} || {})->{command}) // "")' 2>/dev/null); then
  :
else
  raw_git && deny "$gate: cannot read this command (needs jq or perl, and valid JSON input), so the gate cannot check it."
  exit 0
fi
command -v perl >/dev/null 2>&1 || { raw_git && deny "$gate: perl is not installed, so the gate cannot read this command. Install perl and retry."; exit 0; }

# Simple commands: drop heredoc bodies (not here-strings), drop commit message values (-m, -am, --message) and quoted
# assignment values (across lines), join continuation lines, unquote, split on ; & | ( ) { } ` and newlines.
# A flag cluster ending in m but holding no c (`bash -cm '...'` is a script, and git commit -c takes its own value).
pre=$(printf '%s\n' "$cmd" \
  | awk 'hd { if ($0 ~ "^[[:space:]]*" tag "[[:space:]]*$") hd = 0; next }
         { if (match($0, /(^|[^<])<<-?[[:space:]]*["\047]?[A-Za-z_][A-Za-z0-9_]*["\047]?/)) {
             tag = substr($0, RSTART, RLENGTH); gsub(/^[^<]*<<-?[[:space:]]*|["\047]/, "", tag); hd = 1 }
           print }' \
  | perl -0777 -pe 's/(?<!\S)(-[abd-zA-Z]*m|--message)(=|\s*)((?:\x27[^\x27]*\x27|"(?:[^"\\]|\\.)*"|\\.)+)/ index($3, "\$(") >= 0 || index($3, "\x60") >= 0 ? $& : " " /gse;
                    s/([A-Za-z_][A-Za-z0-9_]*)=((?:\x27[^\x27]*\x27|"(?:[^"\\]|\\.)*")+)/ index($2, "\$(") >= 0 || index($2, "\x60") >= 0 ? $& : "$1=Q" /gse;
                    s/\\\n/ /g')
# An empty quoted value becomes EMPTY, so `git config core.hooksPath ""` does not read as a bare key lookup. The & of a
# redirection (2>&1, &>f) is dropped so it does not split the command, and backslashes go (\git, CLAUDE\CODE).
simple=$(printf '%s\n' "$pre" | perl -pe 's/(?<![^\s=])(""|\x27\x27)(?!\S)/EMPTY/g; s/(?<=[<>])&|&(?=>)//g' | tr -d "'\"" | tr -d '\\' | tr ';&|(){}`' '\n\n\n\n\n\n\n\n')
opts='([[:space:]]+(-[uSCg]|--unset|--chdir|--user|--group)[[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]*)*'
prefix="[[:space:]]*(([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*|[0-9]*(>>?|<|&>)&?[[:space:]]*[^[:space:]]+|([^[:space:]]*/)?(exec|xargs|eval|source)|([^[:space:]]*/)?(command|time|nice|nohup|stdbuf|caffeinate|timeout)${opts}([[:space:]]+[0-9][0-9.]*[smhd]?)*|if|then|else|elif|while|until|do|!|([^[:space:]]*/)?(ba|z|da|k)?sh([[:space:]]+[-+]o[[:space:]]+[^[:space:]]+|[[:space:]]+-[a-zA-Z]*)*[[:space:]]+-[a-zA-Z]*c[a-zA-Z]*|([^[:space:]]*/)?env${opts}|([^[:space:]]*/)?sudo${opts})[[:space:]]+)*"
git_lines=$(printf '%s\n' "$simple" | grep -E "^${prefix}([^[:space:]]*/)?git([[:space:]]|\$)")
sub() { printf '%s\n' "$git_lines" | grep -Eq "[[:space:]]$1([[:space:]]|\$)"; }
# git's global options with their values, as in `git [global options] <subcommand>`.
gopts='([[:space:]]+(-C|-c|--git-dir|--work-tree|--namespace|--exec-path|--config-env|--super-prefix|--list-cmds)[[:space:]]+[^[:space:]]+|[[:space:]]+--?[a-zA-Z][^[:space:]]*)*'
committing() { sub commit || sub push; } # loose on purpose: only used to decide when to refuse

[ -n "$install_err" ] && committing && deny "$gate: $install_err"

# 2. `push --no-verify` skips pre-push, the hook that refuses pushes while an unreviewed commit is recorded, so it is
#    refused at any time and in any repository (git accepts abbreviations down to --no-veri); nothing in the workflow
#    needs it. --no-verify is accepted only with a subcommand known not to push (commit, merge, rebase without an
#    exec, am, cherry-pick, revert, pull) or a read-only one (log, show, diff), so a git alias cannot carry it. A shell
#    command that pushes and holds the flag is refused however redirections or braces split it. A commit made in the
#    same command, or by a script, is recorded only while the command runs, after this check. It is matched on each
#    simple command that runs git, found in the whole command text, so wrappers, scripts passed to a shell, heredocs fed
#    to a shell and $(...) do not hide it; commit message values, quoted text given to other commands and the body of
#    a heredoc not fed to a shell are left out. Defining an alias or shell function that holds --no-verify is refused too. pre-push acts only when
#    CLAUDECODE=1, so while a violation is recorded every push is refused here as well, in any repository.
noverify='--no-veri[a-z]*'
violations() { cat "$common/claude-review-violations" "$common"/worktrees/*/claude-review-violations 2>/dev/null; }
text=$(printf '%s\n' "$cmd" \
  | awk 'hd { if ($0 ~ "^[[:space:]]*" tag "[[:space:]]*$") hd = 0; next }
         { if (match($0, /(^|[^<])<<-?[[:space:]]*["\047]?[A-Za-z_][A-Za-z0-9_]*["\047]?/)) {
             # Keep the body only when the line runs a shell that could execute it (`bash <<X`, `cat <<X | sh`).
             if ($0 !~ /(^|[;&|(][[:space:]]*)([^[:space:]]*\/)?((ba|z|da|k)?sh|eval|source|xargs)([[:space:]]|$)/) {
               tag = substr($0, RSTART, RLENGTH); gsub(/^[^<]*<<-?[[:space:]]*|["\047]/, "", tag); hd = 1 } }
           print }')
# Shell quoting, resolved the way the shell will: a backslash-newline joins lines, an escaped quote outside single
# quotes becomes a placeholder (\001 for ', \002 for ") so it cannot open or close a quoted span, and other escaping
# backslashes go (`--no-\verify` is --no-verify). Inside double quotes only \" \\ \$ \` are escapes. Unquoted comments
# are dropped here, so a quoted `#` is not taken for one.
text=$(printf '%s\n' "$text" | perl -0777 -pe '
  my ($o, $s) = ("", 0); # $s: 0 unquoted, 1 in single quotes, 2 in double quotes
  for (my $i = 0; $i < length; $i++) {
    my $c = substr($_, $i, 1);
    if ($s == 1) { $o .= $c; $s = 0 if $c eq "\x27"; next }
    if ($c eq "\\") {
      my $n = substr($_, ++$i, 1);
      if ($n eq "\n") { $o .= " "; next }
      if ($s == 0 || $n =~ /["\\\$\x60]/) { $o .= $n eq "\x27" ? "\001" : $n eq "\"" ? "\002" : $n; next }
      $o .= "\\$n"; next;
    }
    if ($s == 0 && $c eq "#" && ($o eq "" || $o =~ /[\s;&|(]\z/)) { # an unquoted comment, up to the end of the line
      $i++ while $i + 1 < length && substr($_, $i + 1, 1) ne "\n"; next;
    }
    $o .= $c;
    if ($s == 0) { $s = 1 if $c eq "\x27"; $s = 2 if $c eq "\"" } elsif ($c eq "\"") { $s = 0 }
  }
  $_ = $o;')
unq() { tr -d "'\"\001\002"; }
# Message values removed (kept when they hold $(...) or backticks). Then a quoted argument of a command that does not
# run it (gh, echo, cat ...) becomes Q; quoted text given to a shell, eval, ssh, xargs, a wrapper, alias or git itself
# is kept, and so is a double-quoted string holding $(...) or backticks (the shell runs those).
qtext=$(printf '%s\n' "$text" \
  | perl -0777 -pe 's/(?<!\S)(-[abd-zA-Z]*m|--message)(=|\s*)((?:\x27[^\x27]*\x27|"(?:[^"\\]|\\.)*")+)/ index($3, "\$(") >= 0 || index($3, "\x60") >= 0 ? $& : " " /gse' \
  | perl -0777 -pe 'my $src = $_; s{(\x27[^\x27]*\x27|"(?:[^"\\]|\\.)*")}{
      my $q = $1; my $before = substr($src, 0, $-[0]);
      # Earlier quoted spans keep only their word characters, so `fix(claude)` or `{print}` in them splits nothing.
      $before =~ s{(\x27[^\x27]*\x27|"(?:[^"\\]|\\.)*")}{ (my $c = $1) =~ s/[^\w.\/=\$-]//g; $c }ge;
      # Closed $(...), ${...} and backtick pairs are words (\x03); what is left of ( ) { } ` opens or ends a command.
      1 while $before =~ s/\$\([^()]*\)/\x03/; $before =~ s/\$\{[^{}]*\}/\x03/g; $before =~ s/\x60[^\x60]*\x60/\x03/g;
      $before =~ s/.*(?:[;|(){}\x60\n]|(?<![<>])&(?![>]))//s; # not the & of 2>&1 or &>file
      # Skip keywords, assignments and leading redirections (>/dev/null, 2>&1, &>f); the command word loses its quotes.
      my $lead = qr/(?:(?:if|then|else|elif|do|while|until|!)\s+|[A-Za-z_]\w*=\S*\s+|\d*(?:>>?|<|&>)&?\s*\S+\s+)*/;
      my $inword = $before =~ /^\s*$lead\S*$/; # still inside the command word (g"i"t, "git")
      my ($w) = $before =~ /^\s*$lead(\S+)/; $w = "" unless defined $w; $w =~ tr/"\x27//d; $w =~ s{.*/}{};
      # A command word built from a substitution or variable ($(true)git, $G) could be git: keep the text.
      $inword || ($q =~ /^"/ && $q =~ /\$\(|\x60/) || $w eq "" || $w =~ /[\x03\$]/
        || $w =~ /^(?:(?:ba|z|da|k)?sh|eval|ssh|xargs|git|env|sudo|su|nohup|timeout|time|command|exec|nice|stdbuf|caffeinate|watch|parallel|alias)$/
        ? $q : "Q" }gse')
# Simple commands (comments were dropped by the tokenizer); `cmds` are those that run git (wrappers, `sh -c`, $(...) and heredocs fed to a
# shell included).
qlines=$(printf '%s\n' "$qtext" \
  | perl -0777 -pe 's/([A-Za-z_][A-Za-z0-9_]*)=((?:\x27[^\x27]*\x27|"(?:[^"\\]|\\.)*")+)/ index($2, "\$(") >= 0 || index($2, "\x60") >= 0 ? $& : "$1=Q" /gse' \
  | unq | perl -pe 's/(?<=[<>])&|&(?=>)//g' | tr ';&|(){}`' '\n\n\n\n\n\n\n\n')
cmds=$(printf '%s\n' "$qlines" | grep -E "^${prefix}([^[:space:]]*/)?git([[:space:]]|\$)")
# The git subcommand of each line (after git's global options).
sub_of() { G="$gopts" perl -ne 'print "$+{s}\n" if /(?:^|[\s\/])git$ENV{G}\s+(?<s>\S+)/'; }
pushes=$(printf '%s\n' "$cmds" | while IFS= read -r l; do
  case $(printf '%s\n' "$l" | sub_of) in
    (push | send-pack | http-push) printf '%s\n' "$l" ;;
    (subtree) printf '%s\n' "$l" | grep -Eq '[[:space:]]push([[:space:]]|$)' && printf '%s\n' "$l" ;;
  esac
done)
# Whole shell commands (redirections, braces and $(...) stay inside), so a push is seen whatever splits it into simple
# commands (`git push 2>&1 --no-verify`, `git push {--no-verify,}`). psub turns each $(...) or backtick substitution
# into SUB before the subcommand is read, so `git -C "$(git rev-parse --show-toplevel)" push` reads as a push (what
# runs inside is checked on its own line in cmds).
plines=$(printf '%s\n' "$qtext" \
  | perl -0777 -pe 's/([A-Za-z_][A-Za-z0-9_]*)=((?:\x27[^\x27]*\x27|"(?:[^"\\]|\\.)*")+)/ index($2, "\$(") >= 0 || index($2, "\x60") >= 0 ? $& : "$1=Q" /gse' \
  | unq | perl -pe 's/\|\||&&|;|(?<![<>&])&(?![<>&])|(?<![|])\|(?![|&])/\n/g')
psub() { perl -pe '1 while s/\$\([^()]*\)/SUB/; s/\x60[^\x60]*\x60/SUB/g'; }
# A command word that is a variable or substitution ($G, ${G}, SUB) could be git: with a push word it counts as a push,
# and so does a git subcommand that comes from one (`git $(echo push)`).
varcmd="^${prefix}(\\\$|SUB)"
ppush=$(printf '%s\n' "$plines" | psub | grep -E "^${prefix}([^[:space:]]*/)?git([[:space:]]|\$)|${varcmd}" | while IFS= read -r l; do
  if printf '%s\n' "$l" | grep -Eq "$varcmd"; then
    printf '%s\n' "$l" | grep -Eq '[[:space:]](push|send-pack|http-push)([[:space:]]|$)' && printf '%s\n' "$l"
    continue
  fi
  case $(printf '%s\n' "$l" | psub | sub_of) in
    (push | send-pack | http-push | SUB | \$*) printf '%s\n' "$l" ;;
    (subtree) printf '%s\n' "$l" | grep -Eq '[[:space:]]push([[:space:]]|$)' && printf '%s\n' "$l" ;;
  esac
done)
v=$(violations | tr '\n' ';')
vfiles=$(for f in "$common/claude-review-violations" "$common"/worktrees/*/claude-review-violations; do [ -s "$f" ] && printf '%s\n' "$f"; done | paste -sd ' ' -)
clear="Run /code-review high and a focused security-audit on each one you are clearing (git show <sha>), fix what they find in a new commit, then remove only those commits' lines from ${vfiles:-$common/claude-review-violations} (shared by every worktree, so leave other sessions' lines alone)."

if printf '%s' "$text" | unq | grep -Eq -- "$noverify"; then
  # Definitions in command position only: `alias x=...`, `git config alias.x ...` / `-c alias.x=...`, `f() { ... }`,
  # `function f ...`; prose that mentions them, or quoted text given to another command, is not a definition.
  if printf '%s\n' "$qtext" | unq | tr ';&|(){}`' '\n\n\n\n\n\n\n\n' | grep -Eq -- "^[[:space:]]*alias[[:space:]]+[^[:space:]=]+=.*$noverify" \
    || printf '%s\n' "$qtext" | unq | tr ';&|(){}`' '\n\n\n\n\n\n\n\n' | grep -E "^${prefix}([^[:space:]]*/)?git([[:space:]]|\$)" \
      | grep -Eq -- "alias\.[^[:space:]=]+[[:space:]=].*$noverify" \
    || printf '%s\n' "$qtext" | unq | perl -0777 -ne "exit(/(?:^|[;&|({\n])\s*(?:[A-Za-z_][\w-]*\s*\(\)\s*\{|function\s)[^}]*$noverify/ ? 0 : 1)"; then
    deny "$gate: do not define an alias or shell function that holds --no-verify; it would skip the review hooks."
  fi
  # --no-verify only on a git line whose subcommand is known not to push (so `git p --no-verify` through an alias is
  # refused). With a push in the command, --no-verify anywhere else (echo ... | xargs git push, backticks, $(...)) is
  # refused too.
  # Read-only subcommands (log, show, diff) may mention it. A rebase with -x / --exec runs commands, so it is not
  # accepted with --no-verify.
  ok='commit|merge|rebase|am|cherry-pick|revert|pull|log|show|diff'
  bad=$(printf '%s\n' "$cmds" | grep -E -- "$noverify" | sub_of | grep -Evx "$ok"
    printf '%s\n' "$cmds" | grep -E -- "$noverify" | while IFS= read -r l; do
      printf '%s\n' "$l" | sub_of | grep -qx rebase \
        && printf '%s\n' "$l" | grep -Eq '[[:space:]](-[a-zA-Z]*x[^[:space:]]*|--ex[a-z]*)([[:space:]=]|$)' && printf '%s\n' "$l"
    done)
  stray=$(printf '%s\n' "$qlines" | grep -E -- "$noverify" | while IFS= read -r l; do
    printf '%s\n' "$l" | grep -Eq "^${prefix}([^[:space:]]*/)?git([[:space:]]|\$)" \
      && printf '%s\n' "$l" | sub_of | grep -Eqx "$ok" || printf '%s\n' "$l"
  done)
  # A whole command that pushes and holds the flag, or a rebase that holds it with an exec, is refused (see plines).
  pnv=$(printf '%s\n' "$plines" | grep -E -- "$noverify" | while IFS= read -r l; do
    if printf '%s\n' "$l" | psub | grep -Eq "$varcmd"; then printf '%s\n' "$l"; continue; fi
    s=$(printf '%s\n' "$l" | psub | sub_of)
    case $s in
      (push | send-pack | http-push | subtree | SUB | \$*) printf '%s\n' "$l" ;;
      (rebase) printf '%s\n' "$l" | psub | grep -Eq '[[:space:]](-[a-zA-Z]*x[^[:space:]]*|--ex[a-z]*)([[:space:]=]|$)' && printf '%s\n' "$l" ;;
    esac
  done)
  if [ -n "$bad" ] || [ -n "$pnv" ] || { [ -n "$pushes" ] && [ -n "$stray" ]; }; then
    deny "$gate: do not use --no-verify with push (or a git alias), in any repository; it skips the pre-push review hook. Push without it.${v:+ These commits are recorded as unreviewed: $v $clear}"
  fi
fi

# pre-push acts only when CLAUDECODE=1, so while a violation is recorded refuse every push here too, in any repository.
if [ -n "$v" ] && { [ -n "$pushes" ] || [ -n "$ppush" ]; }; then
  deny "$gate: push refused; these commits skipped the review (pre-commit was bypassed): $v $clear A push in another repository is refused too while this one has entries; run it after clearing them, or from your own terminal."
fi

[ -n "$git_lines" ] || exit 0

# 3. The cheap ways to switch the hooks off.
# Reading or removing the setting is fine (the gate itself asks to unset it): --get/--list/--unset style
# arguments right after `config`, or a bare `git config core.hooksPath` read with nothing after the key.
cfg="^${prefix}([^[:space:]]*/)?git${gopts}[[:space:]]+config([[:space:]]+(-f|--file|--blob|--type)[[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]+)*[[:space:]]+"
reads="${cfg}(--get|--get-all|--get-regexp|--list|-l|get|list|--unset|--unset-all|unset)([[:space:]]|\$)|${cfg}[^[:space:]]+[[:space:]]*\$"
if printf '%s\n' "$git_lines" | grep -Ei 'core\.hookspath|include(if)?\..*path' | grep -Eivq -- "$reads" \
  || printf '%s\n' "$simple" | grep -Eq '(^|[[:space:]])(export[[:space:]]+)?GIT_CONFIG_(COUNT|KEY_[0-9]+|VALUE_[0-9]+|PARAMETERS)='; then
  deny "$gate: do not set core.hooksPath (or git config includes / GIT_CONFIG_*); that would skip the review hooks."
fi
# Pointing git at another config file (which could set core.hooksPath) around a commit or push.
if committing && printf '%s\n' "$simple" | grep -Eq '(^|[[:space:]])(export[[:space:]]+)?(GIT_CONFIG_GLOBAL|GIT_CONFIG_SYSTEM|GIT_CONFIG|GIT_CONFIG_NOSYSTEM|HOME|XDG_CONFIG_HOME)='; then
  deny "$gate: do not change GIT_CONFIG_GLOBAL / GIT_CONFIG_SYSTEM / GIT_CONFIG / HOME / XDG_CONFIG_HOME around a commit or push; another config file could switch off the review hooks."
fi
# Plumbing that writes commits or refs with no hook, as the git subcommand or inside an alias (`-c alias.x=commit-tree`,
# `git config alias.x '!git update-ref'`; matched on the command text, quotes included).
plumbing='(commit-tree|update-ref|fast-import|replay|send-pack|http-push)'
if printf '%s\n' "$git_lines" | grep -Eq "(^|[[:space:]/])git${gopts}[[:space:]]+$plumbing([[:space:]]|\$)" \
  || printf '%s\n' "$text" | tr -d "'\"" | tr ';&|(){}`' '\n\n\n\n\n\n\n\n' | grep -E "^${prefix}([^[:space:]]*/)?git([[:space:]]|\$)" \
    | grep -Eq "alias\.[^[:space:]=]+[[:space:]=]+[^[:space:]]*[[:space:]]*!?([^[:space:]]*/)?(git[[:space:]]+)?$plumbing"; then
  deny "$gate: do not use commit-tree / update-ref / fast-import / replay / send-pack / http-push; they skip the review hooks. Use git commit and git push."
fi
# Anywhere (also inside `sh -c`, xargs ...), except in a command that only prints or reads text (`echo CLAUDECODE=1`).
cc='CLAUDECODE[[:space:]]*=|(unset|-u|--unset|export[[:space:]]+-n|(declare|typeset)[[:space:]]+\+x)[[:space:]=]+([^[:space:]]+[[:space:]]+)*CLAUDECODE([^A-Za-z0-9_]|$)|(^|[[:space:]])-u[=]?CLAUDECODE([^A-Za-z0-9_]|$)|(^|[[:space:]])env([[:space:]]+-[^[:space:]]*)*[[:space:]]+(-[a-zA-Z0-9]*i[a-zA-Z0-9]*|-|--ignore-environment)([[:space:]]|$)'
readers='^[[:space:]]*(echo|printf|cat|grep|egrep|rg|sed|awk|jq|head|tail|less|test|\[|gh)([[:space:]]|$)'
if committing && printf '%s\n' "$simple" | grep -Ev "$readers" | grep -Eq "$cc"; then
  deny "$gate: do not change CLAUDECODE or clear the environment around a commit or push; the review hooks rely on it."
fi
exit 0
