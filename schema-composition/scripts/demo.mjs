// oneOf を直す順、allOf の順に lint、モック、型を確かめ、第8章の出力をまとめて表示する
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { check } from './ajv.mjs'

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

async function mock(file, path, bodies) {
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
    for (const body of bodies.map((b) => JSON.stringify(b))) {
      const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      })
      console.log(`POST ${path} ${body}`)
      console.log(`  ${res.status}`)
      const violations = res.headers.get('sl-violations')
      if (violations) console.log(`  sl-violations: ${violations}`)
    }
  } finally {
    prism.kill()
  }
}

const venues = [
  { url: 'u' },
  { kind: 'online', url: 'u' },
  { kind: 'online', url: 'u', address: 'a' },
  { kind: 'onsite', url: 'u' },
  { kind: 'hybrid', url: 'u' },
]
for (const file of [
  'broken/oneof-ambiguous.yaml',
  'variants/anyof.yaml',
  'variants/oneof-required.yaml',
  'broken/oneof-shared-kind.yaml',
  'variants/oneof-const.yaml',
  'variants/oneof-discriminator.yaml',
  'broken/discriminator-only.yaml',
]) {
  lint(file)
  await mock(file, '/venues', venues)
}

const events = [
  { title: 'a', capacity: 20 },
  { title: 'a', capacity: 20, seats: 3 },
]
for (const file of [
  'broken/allof-closed.yaml',
  'variants/allof-unevaluated.yaml',
  'variants/allof-unevaluated-dialect.yaml',
]) {
  lint(file)
  await mock(file, '/events', events)
  check(file, events)
}

const capacities = [{ capacity: 20 }, { capacity: 100 }]
lint('broken/allof-conflict.yaml')
await mock('broken/allof-conflict.yaml', '/events', capacities)
check('broken/allof-conflict.yaml', capacities)

lint('openapi.yaml')
const newEvent = (venue) => ({
  title: '勉強会',
  capacity: 20,
  startsAt: '2027-02-10T19:00:00+09:00',
  venue,
})
const url = 'https://example.com/m'
await mock('openapi.yaml', '/events', [
  newEvent({ kind: 'onsite', address: '東京' }),
  newEvent('オンライン'),
  newEvent({ url }),
  newEvent({ kind: 'online', url }),
  newEvent({ kind: 'online', url, address: '東京' }),
  newEvent({ kind: 'onsite', url }),
  newEvent({ kind: 'hybrid', url }),
  // format: uri があるので、url が u だと落ちる
  newEvent({ kind: 'online', url: 'u' }),
])

console.log('\n=== orval')
const orval = spawnSync(bin('orval'), [], { cwd: root, env, encoding: 'utf8' })
if (orval.status !== 0) throw new Error(orval.stdout + orval.stderr)

// 生成されたファイルから、コメントを除いて表示する
const show = (file) => {
  console.log(`\n--- ${file}`)
  const code = readFileSync(`${root}.tmp/${file}`, 'utf8')
  console.log(code.slice(code.indexOf('*/') + 2).trim())
}
for (const dir of ['ambiguous', 'required', 'const', 'discriminator', 'discriminator-only']) {
  show(`${dir}/venue.ts`)
  show(`${dir}/onlineVenue.ts`)
}
show('discriminator-only/onlineVenueKind.ts')
show('allof/newEvent.ts')

// 生成した型で、kind の分岐が型を絞るかを確かめる
console.log('\n=== tsc --noEmit')
const tsc = spawnSync(bin('tsc'), ['--noEmit'], { cwd: root, env, encoding: 'utf8' })
console.log(`${tsc.stdout}終了コード: ${tsc.status}`)
