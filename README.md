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

## エージェント共通の指示（agent-harness）

Claude Code / Codex / Antigravity のグローバル指示は、元の `dot_config/agent-harness/AGENTS.md`（反映先 `~/.config/agent-harness/AGENTS.md`）1 つから作ります。元の AGENTS.md には「回答・報告は日本語」の 1 行と、ほかの md へのリンク（`@~/.config/agent-harness/<file>`）だけを書きます。

| ソース（`dot_config/agent-harness/`） | 反映先（`~/.config/agent-harness/`） | 中身 |
| --- | --- | --- |
| `AGENTS.md` | `AGENTS.md` | 元のファイル。日本語の 1 行とリンクだけ |
| `LOOP.md` | `LOOP.md` | 開発ループと開発体制。他リポジトリの AGENTS.md からも参照しているのでパスを変えない |
| `skills/empty_dot_keep` | `skills/.keep` | 共有スキル置き場（いまは空。chezmoi は空ファイルを作らないので `empty_` を付けている） |

| ツール | 読み込み方 |
| --- | --- |
| Claude Code | `dot_claude/CLAUDE.md`（→ `~/.claude/CLAUDE.md`）が `@~/.config/agent-harness/AGENTS.md` で import し、その中の `@` リンクもたどる |
| Codex | `dot_codex/AGENTS.md.tmpl` が `.chezmoitemplates/agent-harness-expanded.md` を使い、元の AGENTS.md の `@` リンクの行をリンク先の中身に置き換えて `~/.codex/AGENTS.md` を生成する（Codex には import がないため） |
| Antigravity（T3） | `run_onchange_after_link-antigravity-agents.sh.tmpl` が `~/.t3/userdata/providers/antigravity/*/config/AGENTS.md` を、展開済みの `~/.codex/AGENTS.md` へのシンボリックリンクにする |

- 新しい md を足すときは `dot_config/agent-harness/` の直下に置き（名前は英数字・`_`・`-` と `.md` だけ）、元の AGENTS.md に `@~/.config/agent-harness/<file>` の行を足します。Codex / Antigravity 向けの展開にも自動で入ります。`@` で始まる行でこの形でないものがあると、テンプレートの展開がエラーになります。
- Antigravity のスクリプトには、展開結果と、いまある Antigravity の config フォルダ一覧のハッシュが入っています。指示を変えたときや T3 のプロファイルが後から増えたときは、次の `chezmoi apply` / `chezmoi update` で再実行されます。普通のファイルがあれば `AGENTS.md.bak.<日時>` に退避します（同じ名前があれば連番を付けます）。
- すぐに張り直したいときは `chezmoi execute-template < "$(chezmoi source-path)/run_onchange_after_link-antigravity-agents.sh.tmpl" | bash` で手動実行できます。
- **MacBook Pro など、すでに `~/.claude/CLAUDE.md` や `~/.codex/AGENTS.md` がある Mac では**、`chezmoi apply` で中身が置き換わります。先に `chezmoi diff ~/.claude/CLAUDE.md ~/.codex/AGENTS.md` で差分を確認し、残したい指示は `dot_config/agent-harness/` の md に移して元の AGENTS.md からリンクしてください。

## 手動での設定

### Karabiner-Elements

日本語/英語入力の切替（⌘単押しで英数・かな）は `run_after_darwin-03-karabiner.sh` が入れます。`~/.config/karabiner/karabiner.json` が無いときは `dot_config/karabiner/karabiner.json` を置き、既にあるときはプロファイルを残し、切替ルールを同じ位置でソースの内容に合わせます（rev が変わっても 1 件のままです）。ルールを変えるときはソースの JSON を編集してください。`chezmoi re-add` で設定ファイル全体は取り込まないでください。

### SSH鍵の設定

`~/.ssh/config` は `private_dot_ssh/private_config` で管理する（`~/.ssh` は 0700、`~/.ssh/config` は 0600）。手で編集せず、ソースを変更して `chezmoi apply` する。

- Mac mini と MacBook Pro で同じ設定を使う（ホスト名による分岐はしない）
- 1Password SSH エージェントは使わず、macOS 標準の ssh-agent とキーチェーンを使う
- `github.com` には `~/.ssh/id_ed25519` を使う。鍵は Mac ごとに別々に作るが、ファイル名は揃える
- 秘密鍵は chezmoi で管理しない（`known_hosts` なども管理外）

#### 初回セットアップ（各 Mac で実施）

`chezmoi apply` の後に実施する。

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519
ssh-add --apple-use-keychain ~/.ssh/id_ed25519
op plugin clear gh --all
unalias gh 2>/dev/null   # ~/.config/op/plugins.sh の gh 行（または source 行）も削除する
gh auth login -h github.com -p ssh   # 公開鍵の選択で ~/.ssh/id_ed25519.pub を選ぶと GitHub に登録される
ssh -T git@github.com
```

`gh auth login` で公開鍵を登録しなかった場合は、GitHub の Settings > SSH and GPG keys から登録するか、ログイン後に次を実行する。

```bash
gh ssh-key add ~/.ssh/id_ed25519.pub --title "$(scutil --get ComputerName)"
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

