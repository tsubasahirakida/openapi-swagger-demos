// 生成した MCP サーバーを起動して、AI のクライアントに見えるツールの一覧を表示する
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))

export async function listTools(serverFile) {
  const client = new Client({ name: 'demo', version: '1.0.0' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', serverFile],
    cwd: root,
  })
  await client.connect(transport)
  try {
    const { tools } = await client.listTools()
    return tools
  } finally {
    await client.close()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const tool of await listTools(process.argv[2])) {
    console.log(`${tool.name}: ${tool.description ?? '(説明なし)'}`)
  }
}
