# openapi-swagger-demos

Zenn の本『OpenAPI を「1枚の yaml」から学ぶ』のデモです。章ごとに独立したプロジェクトで、フォルダ名は章の slug です。

| フォルダ | 章 |
| --- | --- |
| [swagger-and-openapi](./swagger-and-openapi) | 1. Swagger と OpenAPI は何が違うのか |

## 動かし方

Node.js 24.18.0 以上を使います（第1章の Prism 5.16.0 の要件）。

```bash
cd swagger-and-openapi
npm ci
npm run demo
```

第1章の `broken/without-servers-security.yaml` は、本文と `npm run demo` では使いません。仕様には反していないが Redocly CLI の推奨ルールに通らない例で、第11章（lint）で使えるように置いています。試すときは、フォルダの中で `REDOCLY_TELEMETRY=off npx redocly lint broken/without-servers-security.yaml` を実行します。

## npm のインストールスクリプト

`package.json` の `allowScripts` で、`@scarf/scarf` と `fsevents` のインストールスクリプトを実行しない指定にしています。npm 11 が出す、未承認のスクリプトの警告も出なくなります。

## 利用状況の送信

- Redocly CLI の送信は、scripts で `REDOCLY_TELEMETRY=off` を指定して止めています
- Prism が依存する Scarf の送信は、`package.json` の `scarfSettings.enabled: false` で止めています

`REDOCLY_TELEMETRY=off redocly ...` の書き方は macOS と Linux のシェル向けです。Windows では WSL で実行してください。
