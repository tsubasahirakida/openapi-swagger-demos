// 行数の比較、$ref の展開、lint とモックを順に実行し、第5章の出力をまとめて表示する
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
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

// $ref を参照先の中身に置き換えた結果を、JSON で受け取る
function dereference(file) {
  const result = spawnSync(
    bin('redocly'),
    ['bundle', file, '--dereferenced', '--ext', 'json'],
    { cwd: root, env, encoding: 'utf8' },
  )
  return JSON.parse(result.stdout)
}

// 2つの値を比べて、違う場所を列挙する
function diff(a, b, path = []) {
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    return [...keys].flatMap((key) => diff(a[key], b[key], [...path, key]))
  }
  return a === b ? [] : [path.join(' > ')]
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
    for (const { path, method = 'GET', body, prefer } of requests) {
      const headers = {}
      if (body !== undefined) headers['Content-Type'] = 'application/json'
      if (prefer) headers.Prefer = prefer
      const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers,
        body,
      })
      console.log(`${method} ${path} ${body ?? prefer}`)
      console.log(`  ${res.status}`)
      for (const name of ['retry-after', 'sl-violations']) {
        const value = res.headers.get(name)
        if (value) console.log(`  ${name}: ${value}`)
      }
    }
  } finally {
    prism.kill()
  }
}

console.log('=== 行数')
for (const file of ['before.yaml', 'openapi.yaml']) {
  const lines = readFileSync(`${root}${file}`, 'utf8').trimEnd().split('\n').length
  console.log(`${file}: ${lines} 行`)
}

console.log('\n=== $ref を展開した paths の、before.yaml との違い')
const before = dereference('before.yaml')
const after = dereference('openapi.yaml')
for (const line of diff(before.paths, after.paths)) console.log(line)

console.log('\n=== 展開後の cancelReservation の 404')
const cancel = after.paths['/reservations/{reservationId}/cancel'].post
console.log(JSON.stringify(cancel.responses['404'], null, 2))

lint('openapi.yaml')

lint('variants/ref-sibling-3.0.yaml')
lint('variants/ref-sibling-3.1.yaml')
for (const file of ['variants/ref-sibling-3.0.yaml', 'variants/ref-sibling-3.1.yaml']) {
  await mock(file, [
    { method: 'POST', path: '/events', body: '{"capacity":500}' },
    { method: 'POST', path: '/events', body: '{"capacity":0}' },
  ])
}

lint('broken/response-ref-with-headers.yaml')
await mock('broken/response-ref-with-headers.yaml', [
  { path: '/events', prefer: 'code=429' },
])

lint('broken/unused-component.yaml')
lint('broken/unresolved-ref.yaml')
