// lint とモックを順に実行し、第3章の出力をまとめて表示する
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
      const res = await fetch(`http://127.0.0.1:${port}${path}`)
      const body = await res.json()
      console.log(`GET ${path}`)
      if (res.ok) {
        console.log(`  ${res.status}`)
        continue
      }
      // Prism が作るエラーは、validation に違反の内容が入る
      for (const v of body.validation ?? []) {
        console.log(`  ${res.status} ${v.location.join('.')}: ${v.message}`)
      }
    }
  } finally {
    prism.kill()
  }
}

lint('openapi.yaml')

await mock('openapi.yaml', [
  '/events?limit=20',
  '/events?limit=999',
  '/events?limit=abc',
  '/events',
  '/events?page=2',
  '/events?tag=api&tag=web',
  '/events?tag=api&tag=WEB',
  '/events?tag=api,web',
])
await mock('variants/limit-required.yaml', ['/events', '/events?limit=20'])
await mock('variants/tag-explode-false.yaml', [
  '/events?tag=api,web',
  '/events?tag=api&tag=web',
  '/events?tag=API&tag=web',
  '/events?tag=web&tag=API',
])

lint('broken/duplicate-operation-id.yaml')
lint('broken/missing-operation-id.yaml')
lint('broken/optional-path-parameter.yaml')
