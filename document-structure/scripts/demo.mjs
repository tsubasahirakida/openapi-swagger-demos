// 正しいファイルと間違えたファイルを2つの lint にかけ、第2章の出力をまとめて表示する
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, REDOCLY_TELEMETRY: 'off' }
const bin = (name) => `${root}node_modules/.bin/${name}`

function run(name, args) {
  // 2>&1 で、標準出力と標準エラーを端末で見るのと同じ順にまとめる
  const result = spawnSync('sh', ['-c', '"$0" "$@" 2>&1', bin(name), ...args], {
    cwd: root,
    env,
    encoding: 'utf8',
  })
  // Spectral はファイルを絶対パスで表示するので、フォルダの部分を取る
  return { text: result.stdout.replaceAll(root, '').trim(), status: result.status }
}

function lint(file) {
  for (const [label, name] of [
    ['Redocly CLI', 'redocly'],
    ['Spectral', 'spectral'],
  ]) {
    console.log(`\n=== ${label}: ${file}`)
    const { text, status } = run(name, ['lint', file])
    console.log(text)
    console.log(`終了コード: ${status}`)
  }
}

lint('openapi.yaml')
lint('broken/missing-info-version.yaml')
lint('broken/unquoted-status-code.yaml')
lint('broken/undefined-path-parameter.yaml')
lint('broken/indent-404-inside-200.yaml')
lint('broken/indent-required-under-property.yaml')
lint('broken/unquoted-version.yaml')

// YAML に書いた値が、どの型として読まれるかを JSON に変換して確かめる
console.log('\n=== yaml-values.yaml を JSON にする')
const bundled = spawnSync(bin('redocly'), ['bundle', 'yaml-values.yaml', '--ext', 'json'], {
  cwd: root,
  env,
  encoding: 'utf8',
})
console.log(JSON.stringify(JSON.parse(bundled.stdout)['x-values'], null, 2))
