# chezmoi-dotfiles 固有のルール

共通ルールは `~/.agents/AGENTS.md`（Knowledge Factory 構成）に従う。ここにはこのリポジトリだけの注意を書く。このファイルは `.chezmoiignore` 対象で、ホームには展開しない。

## 実ホームへの反映

- `chezmoi apply` / `chezmoi update` は、誠也さんの明示承認があるまで実行しない。
- 確認は読み取り専用（`chezmoi diff`、`chezmoi managed`、文面上の確認）か、`--destination` と `--persistent-state` を一時ディレクトリに向けた `apply --dry-run` に限る。確認用の一時ディレクトリは終わったら片付ける。
- 実ホームを反映先にした apply は、`run_onchange_darwin-macos-defaults.sh`（ファイアウォール・DNS・Spotlight など）や Karabiner の設定変更も走らせうる。

## 秘密

- 鍵、SSH 設定、`.env*`、シークレット（`~/.agents/secrets/` を含む）の中身は読んでも報告に載せない。変更しない。Git に入れない。
- `.env*`、CI 設定、秘密を含むファイルは人に確認するまで触らない。

## その他

- `riseltd` 組織・そのリポジトリには触れない。
- マージは誠也さんの承認後に行う。
