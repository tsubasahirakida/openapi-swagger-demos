// モックを起動して、クライアントと要求を順に実行し、第12章の出力をまとめて表示する
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const bin = (name) => `${root}node_modules/.bin/${name}`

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

async function withMock(args, run, file = 'openapi.yaml') {
  const port = await freePort()
  const prism = spawn(bin('prism'), ['mock', file, '-p', String(port), ...args], { cwd: root })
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
    await run(`http://127.0.0.1:${port}`)
  } finally {
    prism.kill()
  }
}

function client(baseUrl, env = {}) {
  const shown = Object.entries(env).map(([key, value]) => `${key}='${value}' `)
  console.log(`\n$ ${shown.join('')}node client/app.mjs`)
  const result = spawnSync('node', ['client/app.mjs'], {
    cwd: root,
    env: { ...process.env, API_BASE_URL: baseUrl, ...env },
    encoding: 'utf8',
  })
  console.log((result.stdout + result.stderr).trim())
}

const auth = { Authorization: 'Bearer example-token' }
const json = { ...auth, 'Content-Type': 'application/json' }
const reserve = '/events/evt_1/reservations'
const attendee = JSON.stringify({ attendeeName: '山田花子' })

async function request(baseUrl, method, path, { headers = {}, body, show = [] } = {}) {
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body })
  const prefer = headers.Prefer ? ` [Prefer: ${headers.Prefer}]` : ''
  console.log(`\n${method} ${path}${prefer}${body ? ` ${body}` : ''}`)
  console.log(`  ${res.status}`)
  for (const name of show) console.log(`  ${name}: ${res.headers.get(name)}`)
  const text = await res.text()
  if (text) console.log(`  ${text}`)
}

await withMock([], async (url) => {
  console.log('=== クライアントからモックを呼ぶ')
  client(url)
  client(url, { PREFER_EVENTS: 'example=empty' })
  client(url, { PREFER_RESERVATION: 'code=409' })
  client(url, { PREFER_RESERVATION: 'code=409, example=alreadyReserved' })

  console.log('\n=== Prefer の指定の間違いと、要求の検証')
  await request(url, 'POST', reserve, {
    headers: { ...json, Prefer: 'example=alreadyReserved' },
    body: attendee,
  })
  await request(url, 'POST', reserve, {
    headers: { ...json, Prefer: 'code=409, example=typo' },
    body: attendee,
  })
  await request(url, 'POST', reserve, {
    headers: { ...json, Prefer: 'code=409' },
    body: '{"attendeeName":""}',
    show: ['sl-violations'],
  })
  await request(url, 'POST', reserve, { headers: json, body: '{"name":"山田花子"}', show: ['sl-violations'] })

  console.log('\n=== 状態は持たない')
  const event = JSON.stringify({
    title: '新しい勉強会',
    capacity: 10,
    startsAt: '2027-03-01T19:00:00+09:00',
    venue: { kind: 'onsite', address: '東京' },
  })
  await request(url, 'POST', '/events', { headers: json, body: event, show: ['location'] })
  await request(url, 'GET', '/events')
  await request(url, 'GET', '/events/evt_999')
  await request(url, 'POST', '/reservations/rsv_1/cancel', { headers: auth })
  await request(url, 'POST', '/reservations/rsv_1/cancel', { headers: auth })

  console.log('\n=== ブラウザが先に送る OPTIONS')
  await request(url, 'OPTIONS', reserve, {
    headers: {
      Origin: 'http://localhost:5173',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
    show: ['access-control-allow-origin', 'access-control-allow-headers'],
  })
})

// --seed を付けると、動的な値が毎回同じになる
for (const seed of ['1', '2']) {
  await withMock(['--seed', seed], async (url) => {
    console.log(`\n=== 動的な値（--seed ${seed}）`)
    await request(url, 'GET', '/events/evt_1', { headers: { Prefer: 'dynamic=true' } })
  })
}

// Event に additionalProperties: false を付けたファイルと比べる
await withMock(
  ['--seed', '1'],
  async (url) => {
    console.log('\n=== 動的な値（variants/closed-event.yaml、--seed 1）')
    await request(url, 'GET', '/events/evt_1', { headers: { Prefer: 'dynamic=true' } })
  },
  'variants/closed-event.yaml',
)
