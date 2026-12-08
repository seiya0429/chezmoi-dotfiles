{{- /*
  dot_config/agent-harness/AGENTS.md を展開する。
  「@~/.config/agent-harness/<file>」の行は、dot_config/agent-harness/<file> の中身に置き換える。
  <file> は同じフォルダ直下の「英数字・_・- からなる名前.md」だけ許す（../ などで外を読ませない）。
  リンク行も通常の行と同じく 1 行として扱い、行どうしは改行 1 つでつなぐ。
  @import の仕組みがない Codex / Antigravity 向け。Claude Code は @import でそのまま読む。
*/ -}}
{{- $prefix := "@~/.config/agent-harness/" -}}
{{- $out := list -}}
{{- range $line := splitList "\n" (include "dot_config/agent-harness/AGENTS.md" | trimSuffix "\n") -}}
{{-   if hasPrefix $prefix $line -}}
{{-     $name := trimPrefix $prefix $line -}}
{{-     if not (regexMatch "^[A-Za-z0-9_-]+\\.md$" $name) -}}
{{-       fail (print "agent-harness: dot_config/agent-harness/ 直下の md 以外は展開できません: " $line) -}}
{{-     end -}}
{{-     $out = append $out (include (print "dot_config/agent-harness/" $name) | trimSuffix "\n") -}}
{{-   else if hasPrefix "@" $line -}}
{{-     fail (print "agent-harness: 展開できないリンクです: " $line) -}}
{{-   else -}}
{{-     $out = append $out $line -}}
{{-   end -}}
{{- end -}}
{{- join "\n" $out }}
