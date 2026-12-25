# openapi-swagger-demos

Zenn の本『OpenAPI を「1枚の yaml」から学ぶ』のデモです。章ごとに独立したプロジェクトで、フォルダ名は章の slug です。

| フォルダ | 章 |
| --- | --- |
| [swagger-and-openapi](./swagger-and-openapi) | 1. Swagger と OpenAPI は何が違うのか |
| [document-structure](./document-structure) | 2. 仕様ファイルの全体像 |
| [paths-and-parameters](./paths-and-parameters) | 3. パスとパラメータ |
| [request-and-response](./request-and-response) | 4. リクエスト本文と応答 |
| [ref-and-components](./ref-and-components) | 5. $ref と components |
| [schema-basics](./schema-basics) | 6. スキーマの基本 |
| [null-and-optional](./null-and-optional) | 7. 「ない」と「null」を書き分ける |
| [schema-composition](./schema-composition) | 8. allOf / oneOf / anyOf と discriminator |
| [security](./security) | 9. 認証を書く |
| [versions](./versions) | 10. 2.0 / 3.0 / 3.1 / 3.2 の違い |
| [lint](./lint) | 11. lint で書き方をそろえる |
| [mock-server](./mock-server) | 12. モックサーバーで実装前に動かす |
| [code-generation](./code-generation) | 13. クライアントを生成する |
| [docs-and-bundle](./docs-and-bundle) | 14. ドキュメントの表示とファイル分割 |
| [beyond-openapi](./beyond-openapi) | 15. OpenAPI の周辺 |

各フォルダの `openapi.yaml` は、その章の終わりの状態です。`broken/` はわざと間違えたファイル、`variants/` は指定を変えて動きを比べるファイルです。

## 動かし方

Node.js 24.18.0 以上を使います（Prism 5.16.0 の要件）。章のフォルダに移って実行します。第1章の例です。

```bash
cd swagger-and-openapi
npm ci
npm run demo
```

第1章の `broken/without-servers-security.yaml` は、本文と `npm run demo` では使いません。仕様には反していないが Redocly CLI の推奨ルールに通らない例で、第11章（lint）で使えるように置いています。試すときは、フォルダの中で `REDOCLY_TELEMETRY=off npx redocly lint broken/without-servers-security.yaml` を実行します。

## npm のインストールスクリプト

`package.json` の `allowScripts` で、`@scarf/scarf` と `fsevents`（Orval を使う章は `esbuild` も）のインストールスクリプトを実行しない指定にしています。npm 11 が出す、未承認のスクリプトの警告も出なくなります。

## 利用状況の送信

- Redocly CLI の送信は、scripts で `REDOCLY_TELEMETRY=off` を指定して止めています
- Prism が依存する Scarf の送信は、`package.json` の `scarfSettings.enabled: false` で止めています

`REDOCLY_TELEMETRY=off redocly ...` の書き方は macOS と Linux のシェル向けです。Windows では WSL で実行してください。
