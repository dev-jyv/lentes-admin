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
opts='([[:space:]]+(-[a-zA-Z0-9]*[uSCgsknaofe]|--unset|--chdir|--user|--group)[[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]*)*'
xopts='([[:space:]]+-[a-zA-Z0-9]*[IJnPLdsERa][[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]*)*'
prefix="[[:space:]]*(([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*|[0-9]*(>>?|<|&>)&?[[:space:]]*[^[:space:]]+|([^[:space:]]*/)?(eval|source|coproc|builtin|trap)|([^[:space:]]*/)?xargs${xopts}|([^[:space:]]*/)?(exec|command|time|nice|nohup|stdbuf|caffeinate|timeout|doas|setsid|watch|parallel|arch)${opts}([[:space:]]+[0-9][0-9.]*[smhd]?)*|if|then|else|elif|while|until|do|!|([^[:space:]]*/)?(ba|z|da|k)?sh([[:space:]]+[-+]o[[:space:]]+[^[:space:]]+|[[:space:]]+-[a-zA-Z]*)*[[:space:]]+-[a-zA-Z]*c[a-zA-Z]*|([^[:space:]]*/)?env${opts}|([^[:space:]]*/)?sudo${opts})[[:space:]]+)*"
git_lines=$(printf '%s\n' "$simple" | grep -E "^${prefix}([^[:space:]]*/)?git([[:space:]]|\$)")
sub() { printf '%s\n' "$git_lines" | grep -Eq "[[:space:]]$1([[:space:]]|\$)"; }
# git's global options with their values, as in `git [global options] <subcommand>`.
gopts='([[:space:]]+(-C|-c|--git-dir|--work-tree|--namespace|--exec-path|--config-env|--super-prefix|--list-cmds)[[:space:]]+[^[:space:]]+|[[:space:]]+--?[a-zA-Z][^[:space:]]*|[[:space:]]+[0-9]*(>>?|<|&>)&?[[:space:]]*[^[:space:]]+)*'
committing() { sub commit || sub push; } # loose on purpose: only used to decide when to refuse

[ -n "$install_err" ] && committing && deny "$gate: $install_err"

# 2. `push --no-verify` skips pre-push, the hook that refuses pushes while an unreviewed commit is recorded, so it is
#    refused at any time and in any repository (git accepts abbreviations down to --no-veri); nothing in the workflow
#    needs it. --no-verify is accepted only with a subcommand known not to push (commit, merge, rebase without an
#    exec, am, cherry-pick, revert, pull) or a read-only one (log, show, diff, grep without -O), so a git alias cannot
#    carry it. A shell command that pushes and holds the flag is refused however redirections or braces split it. A
#    commit made in the same command, or by a script, is recorded only while the command runs, after this check. It is
#    matched on each simple command that runs git, found in the whole command text, so wrappers, scripts passed to a
#    shell, heredocs fed to a shell and $(...) do not hide it; commit message values, quoted text given to other
#    commands and the body of a heredoc not fed to a shell are left out. Defining an alias or shell function that
#    holds --no-verify is refused too. pre-push acts only when CLAUDECODE=1, so while a violation is recorded every
#    push is refused here as well, in any repository.
noverify='--no-veri[a-z]*'
violations() { cat "$common/claude-review-violations" "$common"/worktrees/*/claude-review-violations 2>/dev/null; }
text=$(printf '%s\n' "$cmd" \
  | awk 'hd { if ($0 ~ "^[[:space:]]*" tag "[[:space:]]*$") hd = 0; next }
         { if (match($0, /(^|[^<])<<-?[[:space:]]*["\047]?[A-Za-z_][A-Za-z0-9_]*["\047]?/)) {
             # Keep the body only when the line runs a shell that could execute it: one in command position (`bash <<X`,
             # `cat <<X | sh`), or behind a wrapper (`sudo bash <<X`, `ssh host <<X`) in the pipeline that
             # holds the heredoc, outside quotes and comments.
             l = $0; gsub(/"[^"]*"|\047[^\047]*\047/, "Q", l); sub(/[[:space:]]#.*/, "", l)
             if (i = index(l, "<<")) {
               a = substr(l, 1, i - 1); b = substr(l, i); sub(/.*(;|&&|\|\|)/, "", a); sub(/(;|&&|\|\|).*/, "", b); l = a b }
             if ($0 !~ /(^|[;&|(][[:space:]]*)([^[:space:]]*\/)?((ba|z|da|k)?sh|eval|source|xargs)([[:space:]]|$)/ \
                 && l !~ /(^|[[:space:];&|(])([^[:space:]]*\/)?(ssh|(sudo|env|exec|nohup|time|timeout|docker|podman|kubectl)[[:space:]](.*[[:space:]])?([^[:space:]]*\/)?(ba|z|da|k)?sh)([[:space:]]|$)/) {
               tag = substr($0, RSTART, RLENGTH); gsub(/^[^<]*<<-?[[:space:]]*|["\047]/, "", tag); hd = 1 } }
           print }')
# Shell quoting, resolved the way the shell will: a backslash-newline joins the text around it, an escaped quote
# outside single quotes becomes a placeholder (\001 for ', \002 for ", \006 for `, \007 for $, \016 for a paren) so it
# cannot open or close a quoted span or a substitution, and other escaping backslashes go (`--no-\verify` is
# --no-verify). Inside double quotes only \" \\ \$ \` are escapes. Unquoted comments are dropped here, so a quoted `#`
# is not taken for one.
text=$(printf '%s\n' "$text" | perl -0777 -pe '
  # $s: 0 unquoted, 1 in single quotes, 2 in double quotes. @st: the state to return to after each $(...), (...) or
  # backtick pair, which start unquoted (`"$(printf "fix #3")"` holds no comment).
  my ($o, $s, @st) = ("", 0);
  for (my $i = 0; $i < length; $i++) {
    my $c = substr($_, $i, 1);
    if ($s == 1) { $o .= $c; $s = 0 if $c eq "\x27"; next }
    if ($c eq "\\") {
      my $n = substr($_, ++$i, 1);
      next if $n eq "\n";
      if ($s == 0 || $n =~ /["\\\$\x60]/) { $o .= $n eq "\x27" ? "\001" : $n eq "\"" ? "\002" : $n eq "\x60" ? "\006" : $n eq "\$" ? "\007" : $s == 0 && $n =~ /[()]/ ? "\016" : $n; next }
      $o .= "\\$n"; next;
    }
    if ($s == 0 && $c eq "#" && ($o eq "" || substr($o, -1) =~ /[\s;&|(]/)) { # an unquoted comment, up to the end of the line
      $i++ while $i + 1 < length && substr($_, $i + 1, 1) ne "\n"; next;
    }
    $o .= $c;
    if ($c eq "\x60") { if (@st && $st[-1][0] eq $c) { $s = (pop @st)->[1] } else { push @st, [$c, $s]; $s = 0 } }
    elsif ($c eq "(" && ($s == 0 || substr($o, -2, 1) eq "\$")) { push @st, [$c, $s]; $s = 0 }
    elsif ($c eq ")" && $s == 0) { $s = (pop @st)->[1] if @st && $st[-1][0] eq "(" }
    elsif ($s == 0) { $s = 1 if $c eq "\x27"; $s = 2 if $c eq "\"" }
    elsif ($c eq "\"") { $s = 0 }
  }
  $_ = $o;')
unq() { tr -d "'\"\001\002\016"; }
# Message values removed (kept when they hold $(...) or backticks, also escaped ones if a shell or eval may run them).
# Then quoted text given to a command that does not run it (gh, echo, cat ...) becomes Q; quoted text given to a
# shell, eval, ssh, xargs, a wrapper, alias or git itself is kept, and so is what $(...) or backticks run inside
# double quotes. One pass, with a stack for nested substitutions: $cur is the current simple command so far, with
# quoted spans reduced to their word characters and closed substitutions to \x03. Text it cannot follow (unbalanced,
# or `case` patterns next to a substitution) is kept whole.
qtext=$(printf '%s\n' "$text" \
  | perl -0777 -pe 'my $sh = /(?<![\w.-])(?:eval|ssh|(?:ba|z|da|k)?sh)(?!\S)/;
      s/(?<!\S)(-[abd-zA-Z]*m|--message)(=|\s*)((?:\x27[^\x27]*\x27|"(?:[^"\\]|\\.)*")+)/ my $m = $&; $3 =~ m{\$\(|\x60} || ($sh && $3 =~ m{[\006\007]}) ? $m : " " /gse' \
  | perl -0777 -ne '
      my ($t, $o, $cur, $dq, @st) = ($_, "", "", ""); # $dq: "" unquoted, in double quotes: K kept, G kept as one word (git), I inert
      # Keywords, assignments and leading redirections (>/dev/null, 2>&1, &>f) before the command word.
      my $lead = qr/(?:(?:if|then|else|elif|do|while|until|!)\s+|[A-Za-z_]\w*=\S*\s+|\d*(?:>>?|<|&>)&?\s*\S+\s+)*/;
      # Text printed into a shell or xargs runs (`echo "git push" | sh`): look for one in the same pipeline, once for
      # each, or after the group or loop that may hold it (`done | sh`).
      # A shell given a script file or -c only reads that text as data (`echo "$json" | bash hook.sh`).
      my $shell = qr/(?:\S*\/)?(?:ba|z|da|k)?sh(?:(?:\s+-(?!\w*c)[^\s;&|()<>]+)*(?=\s*(?:\z|[\n;&|()}]|\d*[<>]))|\s+-\w*s\w*\s)/;
      my $into = qr/\|&?\s*(?:[A-Za-z_]\w*=\S*\s+)*(?:(?:sudo|env|ssh)\s+(?:\S+\s+)*?)?(?:$shell|(?:\S*\/)?(?:xargs|parallel)(?![^\s;&|()<>]))/;
      my ($any, $group) = (scalar($t =~ $into), scalar($t =~ /(?:\bdone|[})])\s*$into/)); my ($end, $hit) = (-1, 0);
      my $piped = sub {
        return $group if $group || !$any;
        my $from = $_[0]; return $hit if $from < $end;
        my ($seg) = substr($t, $from) =~ /^((?:\x27[^\x27]*\x27|"[^"]*"|[^;\n&|\x27"]++|\|&?[ \t]*\n|\|(?!\|)|(?<=[<>|])&|&(?=>))*+)/;
        $end = $from + length $seg; $seg =~ s/\x27[^\x27]*\x27|"[^"]*"/Q/g;
        return $hit = $seg =~ $into ? 1 : 0;
      };
      my $keep = sub {
        return "K" if $cur =~ /^\s*$lead\S*\z/; # still inside the command word (g"i"t, "git")
        my ($w) = $cur =~ /^\s*$lead(\S+)/; $w = "" unless defined $w; $w =~ s{.*/}{};
        # A command word built from a substitution or variable ($(true)git, $G) could be git: keep the text.
        # Not as one word when git runs the argument as a script (submodule foreach, bisect run, rebase --exec).
        return $cur =~ /\s(?:submodule|bisect|rebase|filter-branch|for-each-repo)\s/ ? "K" : "G" if $w eq "git";
        return "K" if $w =~ /^(?:echo|printf|cat)$/ && $piped->($_[0]);
        return $cur =~ /\s--?(?:exec|execdir|exec-batch|ok|okdir|x|X)\s+(?:\S*\/)?(?:env\s+|sudo\s+)?(?:\S*\/)?(?:ba|z|da|k)?sh\s/ ? "K" : "" if $w =~ /^(?:find|fd)$/;
        return $w eq "" || $w =~ /[\x03\$]/
          || $w =~ /^(?:(?:ba|z|da|k)?sh|eval|ssh|xargs|env|sudo|su|doas|nohup|setsid|timeout|time|command|exec|coproc|builtin|trap|nice|stdbuf|caffeinate|watch|parallel|entr|script|flock|arch|alias)$/ ? "K" : "";
      };
      # A quoted argument of git stays one word: \021 for the characters that would split it (`git -C "a (b)" push`).
      my $lit = sub { my ($q, $k) = @_; $q =~ s/[\s;&|(){}<>\x60]/\021/g if $k eq "G"; $q };
      my $word = sub { (my $c = $_[0]) =~ s/[^\w.\/=\$-]//g; $cur .= $c };
      my $open = sub { push @st, [$_[0], $_[1], $dq]; ($cur, $dq) = ("", "") };
      my $close = sub { (undef, $cur, $dq) = @{pop @st} };
      my $edge = sub { $_[0] eq "" || $_[0] =~ /[\s;&|()]/ };
      pos($t) = 0;
      while (pos($t) < length $t) {
        if ($dq) {
          if ($t =~ /\G"/gc) { $o .= "\"" if $dq ne "I"; $dq = "" }
          elsif ($t =~ /\G(\$\(|\x60)/gc) { $o .= $1; $open->($1 eq "\x60" ? $1 : ")", "$cur\x03") }
          elsif ($t =~ /\G([^"\$\x60]+|\$)/gc) { my $q = $1; $o .= $lit->($q, $dq) if $dq ne "I"; $word->($q) }
          next;
        }
        if ($t =~ /\G(\x27[^\x27]*\x27)/gc) { my $q = $1; my $k = $keep->($-[0] + 0); $o .= $k ? $lit->($q, $k) : "Q"; $word->($q) }
        elsif ($t =~ /\G"/gc) { $dq = $keep->($-[0] + 0) || "I"; $o .= $dq eq "I" ? "Q" : "\"" }
        elsif ($t =~ /\G(\$\{[^{}()"\x27\x60]*\})/gc) { $o .= $1; $cur .= "\x03" }
        elsif ($t =~ /\G([\$<>]?)\(/gc) { # a subshell ends its command; $(...), <(...) and f(...) are part of a word
          $o .= "$1("; $open->(")", $1 ne "" || ($cur ne "" && substr($cur, -1) =~ /\S/) ? "$cur\x03" : "") }
        elsif ($t =~ /\G\)/gc) { $o .= ")"; if (@st && $st[-1][0] eq ")") { $close->() } else { $cur = "" } }
        elsif ($t =~ /\G\x60/gc) { $o .= "\x60"; if (@st && $st[-1][0] eq "\x60") { $close->() } else { $open->("\x60", "$cur\x03") } }
        elsif ($t =~ /\G([;|\n])/gc) { $o .= $1; $cur = "" }
        elsif ($t =~ /\G([&{}])/gc) { # not the & of 2>&1 or &>file, nor the braces of {a,b} or {}
          my ($c, $p) = ($1, pos($t)); $o .= $c;
          my ($b, $a) = ($p > 1 ? substr($t, $p - 2, 1) : "", $p < length $t ? substr($t, $p, 1) : "");
          if ($c eq "&" ? $b !~ /[<>]/ && $a ne ">" : $edge->($b) && $edge->($a)) { $cur = "" } else { $cur .= $c } }
        elsif ($t =~ /\G([^\x27"\$()\x60;|\n&{}<>]+|.)/gcs) { $o .= $1; $cur .= $1 }
      }
      $o = $t if @st || $dq || ($t =~ /\bcase\s+\S+\s+in\b/ && $t =~ /\$\(|\x60/);
      $o =~ tr/\006\007/\x60\$/;
      print $o')
# One shell command per line, with redirections and brace expansions inside it, so a push is seen whatever surrounds it
# (`git push 2>&1 --no-verify`, `git push {--no-verify,}`). Each $(...), backtick substitution and subshell is listed on
# lines of its own; where a substitution was, the outer command keeps \003, or \003\004 if it holds --no-verify, so
# `git -C "$(cd .. && pwd)" push` reads as a push. A paren or backtick left without a pair (a case pattern) splits.
lines=$(printf '%s\n' "$qtext" \
  | perl -0777 -pe 's/([A-Za-z_][A-Za-z0-9_]*)=((?:\x27[^\x27]*\x27|"(?:[^"\\]|\\.)*")+)/ index($2, "\$(") >= 0 || index($2, "\x60") >= 0 ? $& : "$1=Q" /gse' \
  | unq | perl -0777 -ne '
      my @q = ($_);
      my $mark = sub { push @q, $_[0]; $_[0] =~ /--no-veri|\x04/ ? "\x03\x04" : "\x03" };
      while (@q) {
        my $t = shift @q;
        # Case patterns: their ) closes no substitution.
        $t =~ s/(\bcase\s+\S+\s+in\b|;;)(?!\s*esac\b)\s*\(?[^()]*?\)/$1;/g if $t =~ /\bcase\s+\S+\s+in\b/;
        $t =~ s/(?<![^\s;&|(){}])(if|then|else|elif|do|while|until|!)\(/$1 (/g; # `if(true)then`
        $t =~ s/[^\s;&|(){}]+\(\s*\)/\n/g; # `f(){ ...; }`
        $t =~ s/\x60([^\x60]*)\x60/$mark->($1)/ge;
        1 while $t =~ s/([^\s;&|(){}]?)\(([^()]*)\)/ my ($c, $m) = ($1, $mark->($2)); $c eq "" ? "\n" : $c eq "\$" ? $m : "$c$m" /ge;
        my @v = ($t);
        if ($t =~ tr{()\x60}{}) { (my $u = $t) =~ tr{()\x60}{\n\n\n}; push @v, $u }
        for (@v) {
          s/\|\||&&|;|(?<![<>&])&(?![<>&])|(?<![|>])\|(?![|&])/\n/g;
          s/(?<!\S)[{}](?!\S)/\n/g; # grouping braces, not {a,b} or {}
          print "$_\n";
        }
      }' | grep '[^[:space:]]')
isgit="^${prefix}([^[:space:]]*/)?git([[:space:]]|\$)"
# Programs that run the command given in their arguments (`find . -exec git push`, `ssh host git push`).
runner="^${prefix}([^[:space:]]*/)?((find|fd)[[:space:]].*[[:space:]]--?(exec|execdir|exec-batch|ok|okdir|x|X)|(ssh|flock|script|entr|su)([[:space:]]+-[a-zA-Z0-9]*[bcDEeFIiJLlmOopQRSWw][[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]*)*([[:space:]]+[^[:space:]]+)?)[[:space:]]+([^[:space:]]*/)?git[[:space:]]"
cmds=$(printf '%s\n' "$lines" | grep -E "$isgit|$runner")
# The lines whose git subcommand (after git's global options) matches a pattern.
with_sub() { G="$gopts" P="$1" perl -ne 'print if /(?:^|[\s\/])git$ENV{G}\s+(?<s>\S+)/ && $+{s} =~ /^(?:$ENV{P})/'; }
has() { grep -E "[[:space:]]($1)([[:space:]=]|\$)"; }
pushes=$(printf '%s\n' "$cmds" | with_sub '(push|send-pack|http-push)$'
  printf '%s\n' "$cmds" | with_sub 'subtree$' | has push)
# A git subcommand, or a command word, that is a variable or substitution could be a push: `git $(echo push)`, and
# `$G push` or `$G $P`, but not `$RUNNER commit`.
s3=$(printf '\003') s4=$(printf '\004')
var="(\\\$|$s3)[^[:space:]]*"
varpush=$(printf '%s\n' "$cmds" | with_sub "[\\\$\\x03]"
  printf '%s\n' "$lines" | grep -E "^${prefix}${var}[[:space:]]" | has 'push|send-pack|http-push')
varvar=$(printf '%s\n' "$lines" | grep -E "^${prefix}${var}${gopts}[[:space:]]+${var}")
# A variable or substitution may also hold the push itself (`P="git push"; $P origin main`), so with --no-verify it is
# refused when the flag comes before any literal word, or when the command mentions a push anywhere.
barevar="^${prefix}((\\\$[^[:space:]/]+|$s3)${gopts}[[:space:]]+$noverify|$s3$s4)"
printf '%s' "$text" | unq | grep -Eq '(^|[^[:alnum:]_])push([^[:alnum:]_]|$)' && barevar="^${prefix}${var}.*($noverify|$s4)|$barevar"
# Commands that only print or read text. None is taken for one when the command also runs a shell, source, xargs or
# parallel, which could run that text, or when it writes the text to a file.
reads_text="^${prefix}([^[:space:]]*/)?(echo|printf|cat|grep|egrep|fgrep|rg|ag|sed|awk|jq|head|tail|less|ls|test|\\[|gh)([[:space:]]|\$)"
runs_text='(^|[[:space:]])([^[:space:]]*/)?((ba|z|da|k)?sh|source|xargs|parallel)([[:space:]]|$)|^[[:space:]]*\.[[:space:]]'
not_text() { # drops the lines that only print or read text
  if printf '%s\n' "$lines" | grep -Ev "$reads_text" | grep -Eq "$runs_text"; then cat; return; fi
  perl -ne 'BEGIN { $r = shift @ARGV } my $l = $_; (my $f = $l) =~ s{\d*>+&\d|&?\d*>+\s*/dev/null}{}g; print $l if $l !~ /$r/ || $f =~ />/' -- "$reads_text"
}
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
  # refused). With a push in the command, --no-verify in any other command (echo ... | xargs git push) is refused too.
  # Read-only subcommands (log, show, diff, grep) may mention it. A rebase with -x / --exec, or a grep with -O
  # (--open-files-in-pager), runs commands, so neither is accepted with --no-verify.
  ok='(commit|merge|rebase|am|cherry-pick|revert|pull|log|show|diff|grep)$'
  flagged=$(printf '%s\n' "$cmds" | grep -E -- "$noverify|$s4")
  bad=$(printf '%s\n' "$cmds" | grep -E -- "$noverify" | with_sub "(?!$ok)"
    printf '%s\n' "$flagged" | with_sub 'rebase$' | has '-[a-zA-Z]*x[^[:space:]]*|--ex[a-z]*'
    printf '%s\n' "$flagged" | with_sub 'grep$' | has '-[a-zA-Z]*O[^[:space:]]*|--op[a-z-]*'
    printf '%s\n%s\n%s\n' "$pushes" "$varpush" "$varvar" | grep -E -- "$noverify|$s4"
    printf '%s\n' "$lines" | grep -E -- "$barevar"
    # A push that holds the flag behind any other wrapper (`npx dotenv -- git push`).
    printf '%s\n' "$lines" | grep -E -- "$noverify" | not_text | with_sub '(push|send-pack|http-push|subtree)$')
  stray=$(printf '%s\n' "$lines" | grep -E -- "$noverify" | grep -Ev "$isgit")
  if [ -n "$bad" ] || { [ -n "$pushes" ] && [ -n "$stray" ]; }; then
    deny "$gate: do not use --no-verify with push (or a git alias), in any repository; it skips the pre-push review hook. Push without it.${v:+ These commits are recorded as unreviewed: $v $clear}"
  fi
fi

# pre-push acts only when CLAUDECODE=1, so while a violation is recorded refuse every push here too, in any repository.
if [ -n "$v" ] && { [ -n "$pushes" ] || [ -n "$varpush" ]; }; then
  deny "$gate: push refused; these commits skipped the review (pre-commit was bypassed): $v $clear A push in another repository is refused too while this one has entries; run it after clearing them, or from your own terminal."
fi

[ -n "$git_lines" ] || exit 0

# 3. The cheap ways to switch the hooks off.
# Reading or removing the setting is fine (the gate itself asks to unset it): --get/--list/--unset style
# arguments right after `config`, or a bare `git config core.hooksPath` read with nothing after the key.
cfg="^${prefix}([^[:space:]]*/)?git${gopts}[[:space:]]+config([[:space:]]+(-f|--file|--blob|--type)[[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]+)*[[:space:]]+"
reads="${cfg}(--get|--get-all|--get-regexp|--list|-l|get|list|--unset|--unset-all|unset)([[:space:]]|\$)|${cfg}[^[:space:]]+([[:space:]]+[0-9]*(>>?|<|&>)[[:space:]]*[^[:space:]]+)*[[:space:]]*\$"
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
cc='CLAUDECODE[[:space:]]*=|(unset|(^|[[:space:]])-[a-zA-Z0-9]*u|--unset|export[[:space:]]+-n|(declare|typeset)[[:space:]]+\+x)[[:space:]=]+([^[:space:]]+[[:space:]]+)*CLAUDECODE([^A-Za-z0-9_]|$)|(^|[[:space:]])-[a-zA-Z0-9]*u=?CLAUDECODE([^A-Za-z0-9_]|$)|(^|[[:space:]])env([[:space:]]+-[^[:space:]]*)*[[:space:]]+(-[a-zA-Z0-9]*i[a-zA-Z0-9]*|-|--ignore-environment)([[:space:]]|$)'
readers='^[[:space:]]*(echo|printf|cat|grep|egrep|rg|sed|awk|jq|head|tail|less|test|\[|gh)([[:space:]]|$)'
if committing && printf '%s\n' "$simple" | grep -Ev "$readers" | grep -Eq "$cc"; then
  deny "$gate: do not change CLAUDECODE or clear the environment around a commit or push; the review hooks rely on it."
fi
exit 0
