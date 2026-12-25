// 分割、lint、bundle、Prism、Orval、3つの表示の道具を順に実行し、第14章の出力をまとめて表示する
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { serve } from './serve.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, REDOCLY_TELEMETRY: 'off', NO_COLOR: '1' }
const bin = (name) => `${root}node_modules/.bin/${name}`

function run(label, name, args, { allowFail = false } = {}) {
  console.log(`\n=== ${label}`)
  const result = spawnSync(bin(name), args, { cwd: root, env, encoding: 'utf8' })
  // ユーザー名を含むフォルダの部分は出さない
  const out = (result.stdout + result.stderr).replaceAll(root, '')
  console.log(out.trim())
  console.log(`終了コード: ${result.status}`)
  if (result.status !== 0 && !allowFail) process.exitCode = 1
}

run('split（分割し直す）', 'redocly', ['split', 'openapi.yaml', '--outDir', 'split'])
run('lint split/openapi.yaml', 'redocly', ['lint', 'split/openapi.yaml'])
run('lint broken/missing-file.yaml', 'redocly', ['lint', 'broken/missing-file.yaml'], {
  allowFail: true,
})

run('bundle', 'redocly', ['bundle', 'split/openapi.yaml', '-o', 'dist/openapi.yaml'])
run('lint dist/openapi.yaml', 'redocly', ['lint', 'dist/openapi.yaml'])

// 分割前と bundle 後を、$ref を展開して比べる（キーの順は無視する）
function dereference(input, name) {
  const result = spawnSync(
    bin('redocly'),
    ['bundle', input, '--dereferenced', '-o', `.tmp/${name}.json`],
    { cwd: root, env, encoding: 'utf8' },
  )
  if (result.status !== 0) throw new Error(result.stdout + result.stderr)
  return JSON.parse(readFileSync(`${root}.tmp/${name}.json`, 'utf8'))
}
const before = dereference('openapi.yaml', 'before')
const after = dereference('dist/openapi.yaml', 'after')
console.log('\n=== 分割前と bundle 後の、展開した内容')
console.log(isDeepStrictEqual(before, after) ? '同じ' : '違う')

// 行数の比較
const lines = (path) => readFileSync(`${root}${path}`, 'utf8').trimEnd().split('\n').length
const parts = readdirSync(`${root}split`, { recursive: true }).filter((p) => p.endsWith('.yaml'))
console.log(`split/ のファイル数: ${parts.length}`)
console.log(`openapi.yaml: ${lines('openapi.yaml')} 行、split/openapi.yaml: ${lines('split/openapi.yaml')} 行`)

// 分割したままのファイルを Prism に渡す
function freePort() {
  return new Promise((resolve) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

console.log('\n=== mock split/openapi.yaml')
const port = await freePort()
const prism = spawn(bin('prism'), ['mock', 'split/openapi.yaml', '-p', String(port)], {
  cwd: root,
  env,
})
try {
  await new Promise((resolve, reject) => {
    let log = ''
    const read = (chunk) => {
      log += chunk
      if (log.includes('Prism is listening')) resolve()
    }
    prism.stdout.on('data', read)
    prism.stderr.on('data', read)
    prism.on('exit', () => reject(new Error(log)))
  })
  const event = JSON.stringify({ title: 'a', capacity: 0 })
  for (const [method, path, body] of [
    ['GET', '/events/evt_1'],
    ['POST', '/events', event],
  ]) {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      body,
      headers: body
        ? { 'Content-Type': 'application/json', Authorization: 'Bearer example-token' }
        : {},
    })
    console.log(`${method} ${path}${body ? ` ${body}` : ''}`)
    console.log(`  ${res.status}`)
    if (method === 'GET') console.log(`  ${await res.text()}`)
    else console.log(`  sl-violations: ${res.headers.get('sl-violations')}`)
  }
} finally {
  prism.kill()
}

// Orval
run('orval（1枚、分割、bundle の3つ）', 'orval', [], { allowFail: true })
run('orval（外部の $ref を許可）', 'orval', ['--config', 'orval.allow.config.mjs'], {
  allowFail: true,
})
const names = (dir) => readdirSync(`${root}.tmp/${dir}`).sort()
const read = (dir) => names(dir).map((n) => readFileSync(`${root}.tmp/${dir}/${n}`, 'utf8'))
console.log('\n=== 生成された型の比較')
console.log(`single と bundled: ${isDeepStrictEqual(read('single'), read('bundled')) ? '同じ' : '違う'}`)
console.log(`single にだけある: ${names('single').filter((n) => !names('split-all').includes(n)).join(' ')}`)
console.log(`split-all のファイル数: ${names('split-all').length}、single のファイル数: ${names('single').length}`)

// 表示の道具
console.log('\n=== 静的な HTML を作る')
const docs = spawnSync(process.execPath, ['scripts/build-docs.mjs'], { cwd: root, env, encoding: 'utf8' })
if (docs.status !== 0) throw new Error(docs.stdout + docs.stderr)
console.log(docs.stdout.trim())
const server = await serve(0)
const { port: docsPort } = server.address()
for (const path of ['/swagger-ui/', '/scalar/', '/redoc.html']) {
  const res = await fetch(`http://127.0.0.1:${docsPort}${path}`)
  const bytes = (await res.arrayBuffer()).byteLength
  console.log(`${path} ${res.status} ${bytes} bytes`)
}
server.close()
