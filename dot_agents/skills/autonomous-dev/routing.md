# モデル振り分け

`~/.agents/AGENTS.md` の分冊。Archon を使わずに子を立てるときに使う（セミナー動画の振り分け表）。Archon の実行で使うモデルは `~/.agents/factory/config.json` で決める。

| 役割 | モデル / 思考量 |
|---|---|
| 全体の管理（親） | GPT-6.3 Astra / persistent（Codex が使えないときは Neon / high） |
| ロジック実装 | GPT-6.3 Astra / medium |
| ロジック実装（最難関） | GPT-6.2 Astra / xhigh |
| 画面実装 | Opus / medium |
| 画面実装（難所） | Opus / high |
| E2E テストの作成 | Neon / high |
| E2E テストの実行 | Devin SWE-2.1（固定） |
| 独立検証（Astra が作ったもの） | Sonnet / low |
| 独立検証（Astra が作ったもの・大規模） | Opus / medium |
| 独立検証（Claude が作ったもの） | Neon |

## 決め方

- ロジックはロジックが得意な担当、画面は画面が得意な担当に渡す。深く考えさせるのは難しいところだけ。
- 親はずっと見張る役なので persistent にする。
- E2E の実行は SWE-2.1 に固定する。SWE-2.1 は遅めなので、本人とのやり取りからは外し、OK 後のテスト実行に回す。
- 独立検証は、作った会社とは別の会社のモデルで行う（同じ会社のモデルで検証しない）。
- 決めた振り先と、実際に振られた先がずれていないかも見る。
