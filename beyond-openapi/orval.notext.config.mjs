// scripts/demo.mjs が説明を削った仕様ファイルから、MCP サーバーを作る
export default {
  noText: {
    input: './.tmp/no-text.yaml',
    output: {
      client: 'mcp',
      mode: 'single',
      target: './src/mcp-no-text/handlers.ts',
      schemas: './src/mcp-no-text/http-schemas',
      baseUrl: { runtime: "process.env.API_BASE_URL ?? 'http://127.0.0.1:4010'" },
      clean: true,
    },
  },
}
