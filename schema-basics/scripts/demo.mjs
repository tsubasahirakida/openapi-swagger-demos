// 制約の有無、format、書いていない項目、lint の順に実行し、第6章の出力をまとめて表示する
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, REDOCLY_TELEMETRY: 'off' }
const bin = (name) => `${root}node_modules/.bin/${name}`

function lint(file) {
  for (const [label, name] of [
    ['Redocly CLI', 'redocly'],
    ['Spectral', 'spectral'],
  ]) {
    console.log(`\n=== ${label}: ${file}`)
    // 2>&1 で、標準出力と標準エラーを端末で見るのと同じ順にまとめる
    const result = spawnSync('sh', ['-c', '"$0" lint "$1" 2>&1', bin(name), file], {
      cwd: root,
      env,
      encoding: 'utf8',
    })
    // Spectral はファイルを絶対パスで表示するので、フォルダの部分を取る
    console.log(result.stdout.replaceAll(root, '').trim())
    console.log(`終了コード: ${result.status}`)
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

async function mock(file, requests, args = []) {
  console.log(`\n=== mock ${file} ${args.join(' ')}`.trimEnd())
  const port = await freePort()
  const prism = spawn(bin('prism'), ['mock', file, '-p', String(port), ...args], {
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
    for (const { path, method = 'GET', body, showBody } of requests) {
      const headers = body === undefined ? {} : { 'Content-Type': 'application/json' }
      const res = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers, body })
      console.log(`${method} ${path}${body ? ` ${body}` : ''}`)
      console.log(`  ${res.status}`)
      const violations = res.headers.get('sl-violations')
      if (violations) console.log(`  sl-violations: ${violations}`)
      const text = await res.text()
      if (showBody) console.log(`  ${text}`)
    }
  } finally {
    prism.kill()
  }
}

// 動的モード。--seed を固定すると、毎回同じ値が作られる
const dynamic = ['--dynamic', '--seed', '1']
await mock('before.yaml', [{ path: '/events/evt_1', showBody: true }], dynamic)
await mock('openapi.yaml', [{ path: '/events/evt_1', showBody: true }], dynamic)

const event = (startsAt) => ({
  method: 'POST',
  path: '/events',
  body: JSON.stringify({ title: '勉強会', capacity: 20, startsAt, venue: 'オンライン' }),
})
const reservation = (value) => ({
  method: 'POST',
  path: '/events/evt_1/reservations',
  body: JSON.stringify(value),
})

await mock('openapi.yaml', [
  event('明日の19時'),
  event('2027-02-10T19:00:00'),
  event('2027-02-30T19:00:00+09:00'),
  event('2027-02-10 19:00:00+09:00'),
  reservation({ attendeeName: '山田花子', attendeeEmail: 'hanako' }),
  reservation({ attendeeName: '山田花子', attendeeEmail: 'hanako@example' }),
  reservation({ attendeeName: '   ' }),
  { path: '/events?tag=a&tag=a' },
])

for (const file of ['before.yaml', 'openapi.yaml']) {
  await mock(file, [reservation({ attendeeName: '山田花子', seats: 3 })])
}

await mock('broken/format-typo.yaml', [reservation({ attendeeEmail: 'hanako' })])
await mock('broken/required-in-property.yaml', [
  { method: 'POST', path: '/events', body: '{}' },
  { method: 'POST', path: '/events', body: '[1]' },
])
await mock('variants/no-type.yaml', [{ method: 'POST', path: '/events', body: '"abc"' }])
await mock('broken/wrong-example.yaml', [{ path: '/events/evt_1', showBody: true }])

lint('openapi.yaml')
lint('broken/required-in-property.yaml')
lint('broken/format-typo.yaml')
lint('broken/wrong-example.yaml')
lint('broken/wrong-example-capacity-fixed.yaml')
lint('variants/no-type.yaml')
