// lint、モック、型の生成の順に実行し、第7章の出力をまとめて表示する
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
    for (const { path, body, showBody } of requests) {
      const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      })
      console.log(`POST ${path} ${body}`)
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

const send = (...bodies) => bodies.map((body) => ({ path: '/samples', body: JSON.stringify(body) }))

lint('openapi.yaml')

await mock(
  'variants/four-kinds.yaml',
  send(
    { title: 'a', cancelledAt: null },
    { title: 'a' },
    { cancelledAt: null },
    { title: null, cancelledAt: null },
    { title: 'a', cancelledAt: null, memo: null },
    { title: 'a', cancelledAt: null, note: null },
  ),
)

lint('broken/unquoted-null.yaml')
await mock('broken/unquoted-null.yaml', send({}, { cancelledAt: 5 }))

lint('variants/nullable-3.0.yaml')
lint('broken/nullable-in-3.1.yaml')
for (const file of ['variants/nullable-3.0.yaml', 'broken/nullable-in-3.1.yaml']) {
  await mock(file, send({ cancelledAt: null }, { cancelledAt: 5 }))
}

lint('broken/enum-without-null.yaml')
await mock('broken/enum-without-null.yaml', send({ status: null }))
await mock('variants/enum-with-null.yaml', send({ status: null }))
await mock('variants/nullable-ref.yaml', send({ venue: null }, { venue: {} }))

const account = { name: '山田花子', password: 'secret-example' }
const accounts = [account, { id: 'acc_9', ...account }].map((body) => ({
  path: '/accounts',
  body: JSON.stringify(body),
  showBody: true,
}))
lint('variants/read-only.yaml')
await mock('variants/read-only.yaml', accounts)
await mock('variants/read-only.yaml', accounts.slice(0, 1), ['--dynamic', '--seed', '1'])

console.log('\n=== orval')
const orval = spawnSync(bin('orval'), [], { cwd: root, env, encoding: 'utf8' })
if (orval.status !== 0) throw new Error(orval.stdout + orval.stderr)

// 生成されたファイルから、先頭のコメントを除いて表示する
for (const file of [
  'four-kinds/sample.ts',
  'api/reservation.ts',
  'nullable-3.0/sample.ts',
  'nullable-in-3.1/sample.ts',
  'nullable-ref/sample.ts',
  'read-only/account.ts',
]) {
  console.log(`\n--- ${file}`)
  const code = readFileSync(`${root}.tmp/${file}`, 'utf8')
  console.log(code.slice(code.indexOf('*/') + 2).trim())
}
console.log('\n--- read-only-client/api.ts（createAccount の行）')
const client = readFileSync(`${root}.tmp/read-only-client/api.ts`, 'utf8')
console.log(client.split('\n').find((line) => line.startsWith('export const createAccount ')))
