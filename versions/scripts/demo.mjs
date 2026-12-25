// lint、モック、型の生成、変換を順に実行し、第10章の出力をまとめて表示する
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, REDOCLY_TELEMETRY: 'off' }
const bin = (name) => `${root}node_modules/.bin/${name}`

function run(command, args) {
  // 2>&1 で、標準出力と標準エラーを端末で見るのと同じ順にまとめる
  const result = spawnSync('sh', ['-c', '"$0" "$@" 2>&1', command, ...args], {
    cwd: root,
    env,
    encoding: 'utf8',
  })
  // Spectral はファイルを絶対パスで表示するので、フォルダの部分を取る
  console.log(result.stdout.replaceAll(root, '').trim())
  console.log(`終了コード: ${result.status}`)
}

function lint(file) {
  for (const [label, name] of [
    ['Redocly CLI', 'redocly'],
    ['Spectral', 'spectral'],
  ]) {
    console.log(`\n=== ${label}: ${file}`)
    run(bin(name), ['lint', file])
  }
}

// 空いているポートを OS に選んでもらう
function freePort() {
  return new Promise((resolve) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

async function mock(file, requests) {
  console.log(`\n=== mock ${file}`)
  const port = await freePort()
  const prism = spawn(bin('prism'), ['mock', file, '-p', String(port)], { cwd: root, env })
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
    for (const { path, method = 'GET', body } of requests) {
      const headers = { Authorization: 'Bearer example-token' }
      if (body) headers['Content-Type'] = 'application/json'
      const res = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers, body })
      console.log(`${method} ${path}${body ? ` ${body}` : ''}`)
      console.log(`  ${res.status} ${await res.text()}`)
    }
  } catch (error) {
    console.log(`起動できない: ${error.message.match(/fatal\s+(.*)/)?.[1] ?? error.message}`)
  } finally {
    prism.kill()
  }
}

// 生成したファイルから、行番号を付けずに該当の部分を取り出す
function excerpt(name, pattern) {
  console.log(`\n=== .tmp/${name}/api.ts`)
  const source = readFileSync(`${root}.tmp/${name}/api.ts`, 'utf8')
  for (const match of source.matchAll(pattern)) console.log(match[0])
}

// 3.0 の書き方
const booking = [
  { path: '/events/evt_1' },
  { method: 'POST', path: '/events/evt_1/reservations', body: '{"attendeeName":"山田花子"}' },
]
const files = [
  'variants/booking-3.0.yaml',
  'broken/only-version-changed.yaml',
  'variants/booking-3.1.yaml',
]
for (const file of files) lint(file)
for (const file of files) await mock(file, booking)

// 変換
console.log('\n=== upgrade')
run('node', ['scripts/upgrade.mjs'])
lint('.tmp/swagger2-to-3.1.yaml')
lint('.tmp/booking-3.0-to-3.1.yaml')

console.log('\n=== orval')
run(bin('orval'), [])
for (const name of ['booking-3.0', 'only-version-changed', 'booking-3.1', 'converted']) {
  excerpt(name, /export interface (Event|Reservation) \{[^}]*\}|export type UploadFlyerBody = \{[^}]*\}/g)
}

// 3.2
lint('openapi.yaml')
lint('variants/openapi-3.2.yaml')
await mock('variants/openapi-3.2.yaml', booking)

const features = {
  '3.2-tag-parent': [{ path: '/events/evt_1/reservations' }],
  '3.2-query-method': [{ method: 'QUERY', path: '/events', body: '{"keyword":"api"}' }],
  '3.2-querystring': [{ path: '/events?limit=10' }, { path: '/events?limit=999' }, { path: '/events' }],
  '3.2-item-schema': [{ path: '/events/stream' }],
}
for (const [name, requests] of Object.entries(features)) {
  lint(`variants/${name}.yaml`)
  await mock(`variants/${name}.yaml`, requests)
}
excerpt('3.2-query-method', /export const searchEvents = .*|    method: 'QUERY',/g)
excerpt('3.2-querystring', /export const listEvents = .*/g)
excerpt('3.2-item-schema', /export type streamEventsResponse\w* = .*/g)

// メディアタイプをそろえ、3.1 の schema で書いた場合と比べる
lint('variants/3.1-jsonl-schema.yaml')
await mock('variants/3.1-jsonl-schema.yaml', [{ path: '/events/stream' }])
excerpt('3.1-jsonl-schema', /export type streamEventsResponse\w* = .*/g)
