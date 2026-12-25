// 1枚にまとめた仕様ファイルから、3つの道具の静的な HTML を dist/docs/ に作る
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, REDOCLY_TELEMETRY: 'off' }
const bin = (name) => `${root}node_modules/.bin/${name}`
const out = `${root}dist/docs`

function redocly(args) {
  const result = spawnSync(bin('redocly'), args, { cwd: root, env, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stdout + result.stderr)
}

redocly(['bundle', 'split/openapi.yaml', '-o', 'dist/openapi.yaml'])
// HTML に埋め込むための JSON
redocly(['bundle', 'split/openapi.yaml', '-o', 'dist/openapi.json'])
const spec = readFileSync(`${root}dist/openapi.json`, 'utf8')
// </script> が仕様ファイルの文章に入っていても、HTML が壊れないようにする
const embedded = JSON.stringify(JSON.parse(spec)).replaceAll('<', '\\u003c')

const page = (head, body) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>勉強会の予約 API</title>
${head}</head>
<body>
<div id="app"></div>
${body}</body>
</html>
`

// Swagger UI：同梱の CSS と JavaScript を隣に置き、仕様ファイルは埋め込む
mkdirSync(`${out}/swagger-ui`, { recursive: true })
for (const file of ['swagger-ui.css', 'swagger-ui-bundle.js']) {
  copyFileSync(`${root}node_modules/swagger-ui-dist/${file}`, `${out}/swagger-ui/${file}`)
}
writeFileSync(
  `${out}/swagger-ui/index.html`,
  page(
    '<link rel="stylesheet" href="swagger-ui.css">\n',
    `<script src="swagger-ui-bundle.js"></script>
<script>
  // validatorUrl: null は、外部の検証サービスを使わない指定
  SwaggerUIBundle({ dom_id: '#app', spec: ${embedded}, validatorUrl: null })
</script>
`,
  ),
)

// Scalar：AI のチャット、利用状況の送信、localhost で出る開発者向けの操作を止める
mkdirSync(`${out}/scalar`, { recursive: true })
copyFileSync(
  `${root}node_modules/@scalar/api-reference/dist/browser/standalone.js`,
  `${out}/scalar/standalone.js`,
)
writeFileSync(
  `${out}/scalar/index.html`,
  page(
    '',
    `<script src="standalone.js"></script>
<script>
  Scalar.createApiReference('#app', {
    content: ${embedded},
    telemetry: false,
    agent: { disabled: true },
    showDeveloperTools: 'never',
  })
</script>
`,
  ),
)

// Redoc：CDN を読まず、スクリプトも HTML に埋め込む
redocly(['build-docs', 'dist/openapi.yaml', '-o', 'dist/docs/redoc.html', '--inlineBundle'])

console.log('dist/docs/swagger-ui/index.html')
console.log('dist/docs/scalar/index.html')
console.log('dist/docs/redoc.html')
