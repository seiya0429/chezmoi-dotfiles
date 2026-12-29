# dotfiles

[chezmoi](https://www.chezmoi.io/) で管理。ソースの既定の場所は `~/.local/share/chezmoi` です（`sourceDir` の手動上書きは不要）。

## 初回（新規 Mac）

1. 事前準備: Apple ID ログインなど
2. 次のどちらか: Homebrew 経由で `brew install chezmoi`、または [one-line install](https://github.com/chezmoi/chezmoi#one-line-package-install) で chezmoi のみ入れる。Homebrew 自体は未導入でも、初回の `chezmoi apply` 内で `run_once_after_darwin-02-homebrew.sh` がインストールする（ネットワーク必須）。
3. リポジトリを元に初期化（GitHub 上の URL に置き換え）:
  ```bash
   chezmoi init https://github.com/seiya0429/chezmoi-dotfiles.git
   chezmoi apply
  ```
   このとき **sudo を求められる**ことがあります（`run_onchange_darwin-macos-defaults.sh` 内のファイアウォール・Spotlight 等）。
4. 補足ブートストラップ: `chezmoi apply` 内で `run_after_darwin-01-xcode-clt.sh` が CLT 未導入時にインストーラを起動する。CLT のインストール完了後にもう一度 `chezmoi apply` するとよい。`dot_Brewfile` を変えたあとパッケージを揃える場合は、`chezmoi apply` 済みで `~/.Brewfile` があるなら `brew bundle --file ~/.Brewfile`、または PATH に Homebrew が無いときは `/opt/homebrew/bin/brew bundle --file ~/.Brewfile`。ソースだけ更新した段階なら `brew bundle --file ~/.local/share/chezmoi/dot_Brewfile`（chezmoi の既定のソースパス前提）。`run_once_*` を再実行したい場合は `chezmoi state delete-bucket --bucket=scriptState`（公式ドキュメント参照）。

## 日常的な編集

- ソースは `$(chezmoi source-path)`（通常 `~/.local/share/chezmoi`）で、変更後は `chezmoi apply` または `chezmoi cd` して `git` で push します。

## Agent skills

Claude Code と Codex の skills は chezmoi で **それぞれ独立管理** しています（シンボリックリンク共有なし）。

| ツール | ソース | 反映先 |
|--------|--------|--------|
| Claude Code | `dot_claude/skills/` | `~/.claude/skills/` |
| Codex | `dot_codex/skills/` | `~/.codex/skills/` |
| Cursor | —（Git 管理しない） | `~/.cursor/skills/` / `~/.cursor/skills-cursor/` |

skill を追加・更新したら `chezmoi apply` で反映します。両方に同じ skill が必要な場合は、それぞれのディレクトリに置いてください。

Cursor の skills（ユーザー作成の `~/.cursor/skills/` と Cursor 同梱の `~/.cursor/skills-cursor/`）は **このリポジトリでは管理しません**。Cursor 側の更新・同期に任せ、chezmoi ソースにも置かないでください。

`~/.agents/AGENTS.md` の「スキルの置き場は `~/.agents/skills/` の一箇所」は、Knowledge Factory 用に新しく作るスキル（`autonomous-dev` など）が対象です。既存の `git-split-commits` など、ここに書いた Claude Code / Codex の個別管理はそのまま続けます。Antigravity で `~/.agents/skills/` を読ませる場合は、`~/.gemini/config/skills.json` に追加します。

## エージェント共通の指示（~/.agents / Knowledge Factory）

Claude Code / Codex / Devin / Antigravity のグローバル指示は、正本 `dot_agents/AGENTS.md`（反映先 `~/.agents/AGENTS.md`）1 つにまとめます。旧 `agent-harness` の中身（`LOOP.md`、`TEAM.md`）は廃止しました。旧 `~/.config/agent-harness/AGENTS.md` と `LOOP.md` は、chezmoi がソースから消しても既存ホームに残るため、正本 `~/.agents/AGENTS.md` への互換リンクに置き換えます。

| ソース | 反映先 | 中身 |
| --- | --- | --- |
| `dot_agents/AGENTS.md` | `~/.agents/AGENTS.md` | 正本。必須の決まり、実物確認 → 明示 OK → push・PR → CI・Devin Review → full-send 自動マージの流れ、full-send / full-stop の線引き |
| `dot_agents/rules/manager.md` | `~/.agents/rules/manager.md` | リポジトリ管理役（親）。1 リポジトリ 1 親、`[Draft確認]` の 5 項目、マージ前の仕分け |
| `dot_agents/rules/reference.md` | `~/.agents/rules/reference.md` | テストの時期、E2E、意思決定の記録（`docs/decisions/`）、会話の圧縮 |
| `dot_agents/skills/autonomous-dev/routing.md` | `~/.agents/skills/autonomous-dev/routing.md` | 子へのモデル振り分け表 |
| `dot_agents/bin/executable_send-to-devin-bot` | `~/.agents/bin/send-to-devin-bot` | Software Factory（Devin Bots）の Webhook へ報告を送る |
| `dot_archon/workflows/` | `~/.archon/workflows/` | Archon の workflow。どのプロジェクトの一覧にも出る |
| `dot_agents/factory/` | `~/.agents/factory/` | workflow `idea-to-release-v7` が呼ぶプログラム、設定、試験。設計のOKのあと、実装、試験、E2E、PR、レビュー、指摘の修正と会話の解決まで自動で進み、マージできる状態のPRを見せて判断を待つ。自分で進められないときだけ途中で聞く |

| ツール | 読み込み方 |
| --- | --- |
| Claude Code | `dot_claude/symlink_CLAUDE.md.tmpl` → `~/.claude/CLAUDE.md` が `~/.agents/AGENTS.md` へのシンボリックリンク |
| Codex | `dot_codex/symlink_AGENTS.md.tmpl` → `~/.codex/AGENTS.md` が `~/.agents/AGENTS.md` へのシンボリックリンク |
| Devin | `dot_config/devin/symlink_AGENTS.md.tmpl` → `~/.config/devin/AGENTS.md` が `~/.agents/AGENTS.md` へのシンボリックリンク |
| Gemini CLI | `dot_gemini/symlink_GEMINI.md.tmpl` → `~/.gemini/GEMINI.md` が `~/.agents/AGENTS.md` へのシンボリックリンク |
| Antigravity（グローバルルール） | `dot_gemini/symlink_AGENTS.md.tmpl` → `~/.gemini/AGENTS.md`、`dot_gemini/symlink_GEMINI.md.tmpl` → `~/.gemini/GEMINI.md` が `~/.agents/AGENTS.md` へのシンボリックリンク。`dot_gemini/config/symlink_AGENTS.md.tmpl` → `~/.gemini/config/AGENTS.md` も同じリンク |
| 旧パス（互換） | `dot_config/agent-harness/symlink_AGENTS.md.tmpl` → `~/.config/agent-harness/AGENTS.md`、`dot_config/agent-harness/symlink_LOOP.md.tmpl` → `~/.config/agent-harness/LOOP.md` が `~/.agents/AGENTS.md` へのシンボリックリンク |
| Antigravity（T3） | `~/.t3/userdata/providers/antigravity/*/config/AGENTS.md` は `~/.codex/AGENTS.md` を指す既存のリンクのまま。`~/.codex/AGENTS.md` が正本へのリンクになるので、たどれば正本に届く。リンクを張るスクリプトは廃止したので、T3 のプロファイルが後から増えたときは手動で `~/.codex/AGENTS.md` へリンクする |

- `~/.archon` で Git に入れるのは `workflows/` だけ。実行記録のデータベースなどは入れない（`.gitignore` と `.chezmoiignore` で除外）。
- どのアプリでも同じ設定（使う AI、直しの上限など）は `dot_agents/factory/config.json.tmpl` に置く。アプリごとの設定は `~/.agents/factory/config.local.json` に書き、Git には入れない。書くのは次の5つで、書き方の見本は `dot_agents/factory/test/practice.json`。1つでも欠けたとき、または別のリポジトリで動かしたときは、最初の確認で止まる。
  - `repo`: 対象のリポジトリ（`<所有者>/<名前>`）
  - `validate`: テストの実行方法
  - `requiredChecks`: GitHub で合格が必須のチェック
  - `notApp`: アプリ本体ではない場所（なければ `[]`）
  - `guarded`: 変わったら知らせるファイル。`.github/`、`tests/`、`package.json`、`package-lock.json` は必ず入れる
- 録画用のブラウザ（Playwright）は `~/.cache/factory/browsers` に置く。Git には入れない。試験は `FACTORY_APP=<練習アプリの場所> node --test ~/.agents/factory/test/*.test.mjs`。
- リンクを実ファイルに置き換えない。直すときは `dot_agents/` の正本か分冊だけを直す。
- Webhook の URL と secret は `~/.agents/secrets/devin-bot.env` に置き、このリポジトリには入れない（`.gitignore` と `.chezmoiignore` で除外）。
- 反映の確認: `readlink ~/.claude/CLAUDE.md ~/.codex/AGENTS.md ~/.config/devin/AGENTS.md ~/.gemini/AGENTS.md ~/.gemini/GEMINI.md ~/.gemini/config/AGENTS.md ~/.config/agent-harness/AGENTS.md ~/.config/agent-harness/LOOP.md`
- このリポジトリ固有の注意（実ホームへの `chezmoi apply` / `chezmoi update` は本人の承認後だけ、など）は、ホームに展開しない `AGENTS.md` に書いています。

## 手動での設定

### Karabiner-Elements

日本語/英語入力の切替（⌘単押しで英数・かな）は `run_after_darwin-03-karabiner.sh` が入れます。`~/.config/karabiner/karabiner.json` が無いときは `dot_config/karabiner/karabiner.json` を置き、既にあるときはプロファイルを残し、切替ルールを同じ位置でソースの内容に合わせます（rev が変わっても 1 件のままです）。ルールを変えるときはソースの JSON を編集してください。`chezmoi re-add` で設定ファイル全体は取り込まないでください。

### SSH鍵の設定

1PasswordのSSH鍵を使うための設定追加
SSHエージェントを1Passwordアプリから確認して追加する

下記が追加されていることを確認

```bash
cat ~/.ssh/config
```

例:

```
Host *
	IdentityAgent "~/Library/Group Containers/XXXXXXX.com.1password/t/agent.sock"
```

### MacOSの設定手動変更

- Spotlightのショートカットを無効化する
- デフォルトブラウザを変更する
- ライブ変換オフ

### asdfの設定

### Node.js

バージョンは `dot_tool-versions`（反映先 `~/.tool-versions`）を正とする。README にはバージョンを書かない。

ホームの `~/.tool-versions` を読ませるため、ホームディレクトリ（`~`）で実行する。

```bash
cd ~
asdf plugin add nodejs
asdf install   # ~/.tool-versions に書かれたツールとバージョンをまとめて入れる
```

`asdf install` は `~/.tool-versions` にある他のツールも入れる。Node.js 以外のツールは、先に `asdf plugin add <name>` でプラグインを追加しておく。
`asdf global` は使わない（`~/.tool-versions` がグローバル設定になる）。

## TIPS

### Mas CLIでインストールするアプリケーションIDを探す方法

```bash
mas search "アプリケーション名"
```

### 移行前に `git clone` で `~/dotfiles` していた場合

- 以降の正は `~/.local/share/chezmoi` の VCS です。内容を揃えたうえで `chezmoi init` し直すか、手元の clone を捨てて上記 `chezmoi init <url>` から入り直すと一貫します。
- `/Users/seiya/dotfiles` など **chezmoi ソース外への直 clone は使わない**（二重管理と `DOTFILES IS DIRTY` 警告の原因になる）。編集は `chezmoi cd` または `~/.local/share/chezmoi` を開く。
- 正本は `https://github.com/seiya0429/chezmoi-dotfiles` のみ。旧 `dotfiles` リポはアーカイブ済み（read-only）のため push 不可。

