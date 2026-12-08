{{- /*
  dot_config/agent-harness/AGENTS.md を展開する。
  「@~/.config/agent-harness/<file>」の行は、dot_config/agent-harness/<file> の中身に置き換える。
  @import の仕組みがない Codex / Antigravity 向け。Claude Code は @import でそのまま読む。
*/ -}}
{{- $prefix := "@~/.config/agent-harness/" -}}
{{- $out := list -}}
{{- range $line := splitList "\n" (include "dot_config/agent-harness/AGENTS.md" | trimSuffix "\n") -}}
{{-   if hasPrefix $prefix $line -}}
{{-     $out = append $out (include (print "dot_config/agent-harness/" (trimPrefix $prefix $line)) | trimSuffix "\n" | printf "%s\n") -}}
{{-   else if hasPrefix "@" $line -}}
{{-     fail (print "agent-harness: 展開できないリンクです: " $line) -}}
{{-   else -}}
{{-     $out = append $out $line -}}
{{-   end -}}
{{- end -}}
{{- join "\n" $out | trimSuffix "\n" }}
