// lint、生成、型検査、テスト、仕様を1行変えた比較を順に実行し、第13章の出力をまとめて表示する
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, REDOCLY_TELEMETRY: 'off', NO_COLOR: '1' }
const bin = (name) => `${root}node_modules/.bin/${name}`

function run(label, name, args) {
  console.log(`\n=== ${label}`)
  const result = spawnSync(bin(name), args, { cwd: root, env, encoding: 'utf8' })
  const out = result.stdout + result.stderr
  // ユーザー名を含むフォルダの部分は出さない
  console.log(out.replaceAll(root, '').replaceAll(root.slice(0, -1), '.').trim())
  console.log(`終了コード: ${result.status}`)
  if (result.status !== 0) process.exitCode = 1
  return result
}

const files = (dir) =>
  readdirSync(`${root}${dir}`, { recursive: true })
    .filter((path) => path.endsWith('.ts'))
    .sort()

run('lint', 'redocly', ['lint', 'openapi.yaml'])
run('orval', 'orval', [])

console.log('\n=== 生成されたファイル（src/gen/fetch、model/ は個数だけ）')
const generated = files('src/gen/fetch')
for (const path of generated.filter((path) => !path.startsWith('model/'))) {
  console.log(path)
}
console.log(`model/ の中のファイル: ${generated.filter((path) => path.startsWith('model/')).length}`)

const faker = readFileSync(`${root}src/gen/fetch/events/events.faker.ts`, 'utf8')
console.log('\n=== faker が作る id の式')
console.log(faker.match(/id: faker\.helpers\.fromRegExp\([^)]*\)/)[0])

run('tsc', 'tsc', ['--noEmit'])
run('vitest', 'vitest', ['run'])

// 仕様ファイルを1行だけ変えたものを作る
const spec = readFileSync(`${root}openapi.yaml`, 'utf8')
function variant(name, from, to) {
  if (!spec.includes(from)) throw new Error(`見つからない: ${from}`)
  writeFileSync(`${root}.tmp/${name}.yaml`, spec.replace(from, to))
}
mkdirSync(`${root}.tmp`, { recursive: true })
writeFileSync(`${root}.tmp/base.yaml`, spec)
variant('operation-id', 'operationId: getEvent\n', 'operationId: fetchEvent\n')
variant(
  'required',
  'required: [id, title, capacity, reservedCount, startsAt, venue]',
  'required: [id, title, capacity, reservedCount, startsAt]',
)
variant(
  'tags',
  "tags: [events]\n      operationId: getEvent",
  "tags: [reservations]\n      operationId: getEvent",
)
run('orval（1行変えた仕様ファイル）', 'orval', ['--config', 'orval.diff.config.mjs'])

// Go の部分は、go コマンドがあるときだけ実行する
function go(label, args) {
  console.log(`\n=== ${label}`)
  const result = spawnSync('go', ['-C', 'go', ...args], { cwd: root, encoding: 'utf8' })
  console.log((result.stdout + result.stderr).replaceAll(root, '').trim())
  if (result.status !== 0) process.exitCode = 1
}
const struct = (path) =>
  readFileSync(`${root}${path}`, 'utf8').match(/^type Event struct \{[\s\S]*?^\}/m)[0]

if (spawnSync('go', ['version']).status === 0) {
  go('go generate（oapi-codegen）', ['generate', './...'])
  console.log(struct('go/api/api.gen.go'))
  go('go test', ['test', '-count=1', '-v', './...'])
  go('required かつ readOnly をポインタにしない設定', [
    'tool', 'oapi-codegen', '-config', 'cfg-required-readonly.yaml', '../openapi.yaml',
  ])
  console.log(struct('.tmp/go-required-readonly.gen.go'))
} else {
  console.log('\n=== go コマンドがないので、Go の生成は飛ばした')
}

// 変わった行だけを表示する（diff は macOS と Linux にある）
for (const name of ['operation-id', 'required', 'tags']) {
  const result = spawnSync('diff', ['-r', '-U0', 'base', name], {
    cwd: `${root}.tmp`,
    encoding: 'utf8',
  })
  const lines = result.stdout
    .split('\n')
    .filter((line) => /^[-+](?![-+])|^Only in|^diff /.test(line))
  console.log(`\n=== ${name}: 変わった行 ${lines.filter((l) => /^[-+]/.test(l)).length}`)
  console.log(lines.filter((l) => l.startsWith('diff ')).map((l) => l.split(' ').at(-1)).join('\n'))
  const interesting = lines.filter((l) =>
    /^[-+]export const |^[-+]\s*venue/.test(l),
  )
  console.log(interesting.join('\n'))
}
