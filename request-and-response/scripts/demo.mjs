// lint とモックを順に実行し、第4章の出力をまとめて表示する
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
  const prism = spawn(bin('prism'), ['mock', file, '-p', String(port)], {
    cwd: root,
    env,
  })
  let log = ''
  try {
    await new Promise((resolve, reject) => {
      const read = (chunk) => {
        log += chunk
        if (log.includes('Prism is listening')) resolve()
      }
      prism.stdout.on('data', read)
      prism.stderr.on('data', read)
      prism.on('exit', () => reject(new Error(log)))
    })
    for (const { label, path, method = 'POST', body, prefer } of requests) {
      const headers = {}
      if (body !== undefined) headers['Content-Type'] = 'application/json'
      if (prefer) headers.Prefer = prefer
      const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers,
        body,
      })
      console.log(`${method} ${path}（${label}）`)
      console.log(`  ${res.status}`)
      // この章で仕様に書いたヘッダーと、Prism が違反の内容を入れるヘッダー
      for (const name of ['location', 'retry-after', 'sl-violations']) {
        const value = res.headers.get(name)
        if (value) console.log(`  ${name}: ${value}`)
      }
      console.log(`  ${(await res.text()) || '(本文なし)'}`)
    }
  } finally {
    prism.kill()
  }
}

const reservations = '/events/evt_1/reservations'
const valid = JSON.stringify({ attendeeName: '山田花子' })

lint('openapi.yaml')

await mock('openapi.yaml', [
  { label: '正しい本文', path: reservations, body: valid },
  { label: '本文なし', path: reservations },
  { label: '本文が {}', path: reservations, body: '{}' },
  { label: 'Prefer: code=409', path: reservations, body: valid, prefer: 'code=409' },
  { label: '本文が {} で Prefer: code=409', path: reservations, body: '{}', prefer: 'code=409' },
  {
    label: 'Prefer: code=409, example=alreadyReserved',
    path: reservations,
    body: valid,
    prefer: 'code=409, example=alreadyReserved',
  },
  { label: 'Prefer: code=429', path: reservations, body: valid, prefer: 'code=429' },
  { label: 'Prefer: code=500', path: reservations, body: valid, prefer: 'code=500' },
  { label: '取り消し', path: '/reservations/rsv_1/cancel' },
])

await mock('broken/request-body-not-required.yaml', [
  { label: '本文なし', path: reservations },
  { label: '本文が {}', path: reservations, body: '{}' },
])

lint('broken/request-body-not-required.yaml')
lint('broken/get-with-request-body.yaml')
