// lint とモックを順に実行し、第9章の出力をまとめて表示する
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
    for (const { path, method = 'POST', body, headers = {}, showBody } of requests) {
      const sent = body === undefined ? headers : { 'Content-Type': 'application/json', ...headers }
      const res = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: sent, body })
      // 表示には、認証のヘッダーだけを出す
      const shown = Object.entries(headers).map(([k, v]) => ` [${k}: ${v}]`)
      console.log(`${method} ${path}${shown.join('')}`)
      console.log(`  ${res.status}`)
      const auth = res.headers.get('www-authenticate')
      if (auth) console.log(`  www-authenticate: ${auth}`)
      const text = await res.text()
      if (showBody) console.log(`  ${text}`)
    }
  } finally {
    prism.kill()
  }
}

const bearer = { Authorization: 'Bearer example-token' }
const apiKey = { 'X-API-Key': 'example-key' }
const event = JSON.stringify({
  title: '勉強会',
  capacity: 20,
  startsAt: '2027-02-10T19:00:00+09:00',
  venue: { kind: 'onsite', address: '東京' },
})
const create = (headers) => ({ path: '/events', body: event, headers })

lint('openapi.yaml')
await mock('openapi.yaml', [
  { method: 'GET', path: '/events' },
  { method: 'GET', path: '/events/evt_1' },
  { ...create({}), showBody: true },
  create(bearer),
  create({ Authorization: 'Bearer wrong-token' }),
  create({ Authorization: 'Basic example' }),
  { path: '/reservations/rsv_999/cancel', headers: bearer },
  { path: '/reservations/rsv_999/cancel', headers: { ...bearer, Prefer: 'code=403' } },
])

lint('broken/scheme-defined-only.yaml')
await mock('broken/scheme-defined-only.yaml', [{ path: '/events' }])

lint('broken/per-operation-forgot.yaml')
await mock('broken/per-operation-forgot.yaml', [
  { path: '/events' },
  { path: '/reservations/rsv_1/cancel' },
])

lint('broken/scheme-name-typo.yaml')
await mock('broken/scheme-name-typo.yaml', [{ path: '/events' }])

lint('variants/or-and.yaml')
await mock(
  'variants/or-and.yaml',
  ['/either', '/both'].flatMap((path) =>
    [bearer, apiKey, { ...bearer, ...apiKey }].map((headers) => ({ path, headers })),
  ),
)

lint('variants/four-schemes.yaml')
lint('broken/undefined-scope.yaml')
await mock('broken/undefined-scope.yaml', [{ path: '/events', headers: bearer }])
