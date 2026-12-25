// lint とモックを順に実行し、第1章の出力をまとめて表示する
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, REDOCLY_TELEMETRY: 'off' }
const bin = (name) => `${root}node_modules/.bin/${name}`

function lint(file) {
  console.log(`\n=== lint ${file}`)
  // 2>&1 で、標準出力と標準エラーを端末で見るのと同じ順にまとめる
  const result = spawnSync(
    'sh',
    ['-c', '"$0" lint "$1" 2>&1', bin('redocly'), file],
    { cwd: root, env, encoding: 'utf8' },
  )
  console.log(result.stdout.trim())
  console.log(`終了コード: ${result.status}`)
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

async function mock(file, paths) {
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
    for (const path of paths) {
      const start = log.length
      const res = await fetch(`http://127.0.0.1:${port}${path}`)
      const body = await res.text()
      console.log(`GET ${path}`)
      console.log(`  ${res.status} ${res.headers.get('content-type') ?? '(Content-Type なし)'}`)
      console.log(`  ${body || '(本文なし)'}`)
      // ログは応答より少し遅れて届くので待ってから、警告の行だけを出す
      await new Promise((resolve) => setTimeout(resolve, 200))
      for (const line of log.slice(start).split('\n')) {
        if (line.includes('⚠')) {
          console.log(`  Prism のログ: ${line.split('⚠')[1].trim()}`)
        }
      }
    }
  } finally {
    prism.kill()
  }
}

lint('openapi.yaml')
await mock('openapi.yaml', ['/events/evt_1', '/events/evt_999', '/event/evt_1'])

const broken = 'broken/swagger2-response-in-openapi3.yaml'
lint(broken)
await mock(broken, ['/events/evt_1'])
