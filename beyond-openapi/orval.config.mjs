// OpenAPI から MCP サーバーを生成する。mcp の出力は single モードだけ
const mcp = (input, dir, rest = {}) => ({
  input,
  output: {
    client: 'mcp',
    mode: 'single',
    target: `./src/${dir}/handlers.ts`,
    schemas: `./src/${dir}/http-schemas`,
    // 呼ぶ先は、起動するときの環境変数で差し替えられるようにする
    baseUrl: { runtime: "process.env.API_BASE_URL ?? 'http://127.0.0.1:4010'" },
    clean: true,
    ...rest,
  },
})

export default {
  all: mcp('./openapi.yaml', 'mcp-all'),
  // operationId で操作を絞る
  picked: mcp(
    {
      target: './openapi.yaml',
      filters: { operationIds: ['listEvents', 'getEvent'] },
    },
    'mcp-picked',
  ),
}
