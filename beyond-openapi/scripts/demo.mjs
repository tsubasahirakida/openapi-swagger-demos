// webhooks の lint、TypeSpec の出力、MCP サーバーの生成を順に実行し、第15章の出力をまとめて表示する
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { listTools } from './list-tools.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, REDOCLY_TELEMETRY: 'off', NO_COLOR: '1' }
const bin = (name) => `${root}node_modules/.bin/${name}`

function run(label, name, args, { allowFail = false } = {}) {
  console.log(`\n=== ${label}`)
  const result = spawnSync(bin(name), args, { cwd: root, env, encoding: 'utf8' })
  // ユーザー名を含むフォルダの部分は出さない
  console.log((result.stdout + result.stderr).replaceAll(root, '').trim())
  console.log(`終了コード: ${result.status}`)
  if (result.status !== 0 && !allowFail) process.exitCode = 1
}
const read = (path) => readFileSync(`${root}${path}`, 'utf8')

// webhooks
run('lint variants/webhooks-readonly.yaml', 'redocly', ['lint', 'variants/webhooks-readonly.yaml'])
run('lint openapi.yaml', 'redocly', ['lint', 'openapi.yaml'])

// TypeSpec
run('tsp compile typespec', 'tsp', ['compile', 'typespec'])
run('lint tsp-output/openapi.yaml', 'redocly', ['lint', 'tsp-output/openapi.yaml'], {
  allowFail: true,
})

// MCP サーバーの生成。説明のない仕様ファイルは、その場で作る
mkdirSync(`${root}.tmp`, { recursive: true })
const [paths, components] = read('openapi.yaml').split(/^components:\n/m)
// paths と webhooks の中の、操作の summary と description（字下げ6）と、
// パラメータの description を消す
const noText = paths
  .replace(/^ {6}(summary|description): .*\n/gm, '')
  .replace(/^ +description: (返す件数の上限|指定したタグを持つ勉強会に絞る)\n/gm, '')
writeFileSync(`${root}.tmp/no-text.yaml`, `${noText}components:\n${components}`)
run('orval（MCP）', 'orval', [])
run('orval（説明を削った仕様ファイル）', 'orval', ['--config', 'orval.notext.config.mjs'])

for (const dir of ['mcp-all', 'mcp-no-text', 'mcp-picked']) {
  console.log(`\n=== ${dir} のツール`)
  for (const tool of await listTools(`src/${dir}/server.ts`)) {
    console.log(`${tool.name}: ${tool.description ?? '(説明なし)'}`)
    if (tool.name === 'listEvents') {
      const limit = tool.inputSchema.properties.queryParams.properties.limit
      console.log(`  limit の説明: ${limit.description ?? '(説明なし)'}`)
    }
  }
}

// 生成したサーバーから、Prism のモックを呼ぶ
function freePort() {
  return new Promise((resolve) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

console.log('\n=== MCP のツールから Prism のモックを呼ぶ')
const port = await freePort()
const prism = spawn(bin('prism'), ['mock', 'openapi.yaml', '-p', String(port)], { cwd: root, env })
const client = new Client({ name: 'demo', version: '1.0.0' })
try {
  await new Promise((resolve, reject) => {
    let log = ''
    const readLog = (chunk) => {
      log += chunk
      if (log.includes('Prism is listening')) resolve()
    }
    prism.stdout.on('data', readLog)
    prism.stderr.on('data', readLog)
    prism.on('exit', () => reject(new Error(log)))
  })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'src/mcp-all/server.ts'],
      cwd: root,
      env: { ...env, API_BASE_URL: `http://127.0.0.1:${port}` },
    }),
  )
  const event = {
    title: '勉強会',
    capacity: 20,
    startsAt: '2027-02-10T19:00:00+09:00',
    venue: { kind: 'onsite', address: '東京' },
  }
  for (const [name, args] of [
    ['getEvent', { pathParams: { eventId: 'evt_1' } }],
    ['createEvent', { bodyParams: event }],
  ]) {
    const result = await client.callTool({ name, arguments: args })
    console.log(`${name} isError: ${result.isError ?? false}`)
    console.log(`  ${result.content[0].text}`)
  }
} finally {
  await client.close()
  prism.kill()
}
