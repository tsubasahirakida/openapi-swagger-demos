// 同じ仕様ファイルから、設定を変えてコードを作る
// clean は target のフォルダの中身をすべて消すので、生成専用のフォルダを指定する
const output = (dir, client, rest = {}) => ({
  target: `./src/gen/${dir}/api.ts`,
  schemas: `./src/gen/${dir}/model`,
  client,
  // タグごとにフォルダを分ける
  mode: 'tags-split',
  // Node.js でテストするので、絶対 URL にする。ブラウザでは自分の環境に合わせる
  baseUrl: 'http://api.example.test',
  clean: true,
  ...rest,
})

const input = './openapi.yaml'

export default {
  // fetch のクライアントと、MSW のハンドラ
  fetch: { input, output: output('fetch', 'fetch', { mock: true }) },
  // 上と同じで、モックの値を仕様ファイルの examples から取る
  examples: {
    input,
    output: output('examples', 'fetch', {
      mock: true,
      override: { mock: { useExamples: true } },
    }),
  },
  // TanStack Query のフック
  query: { input, output: output('query', 'react-query', { httpClient: 'fetch' }) },
  // 上と同じで、2xx 以外を例外にする
  queryThrow: {
    input,
    output: output('query-throw', 'react-query', {
      httpClient: 'fetch',
      override: { fetch: { forceSuccessResponse: true } },
    }),
  },
}
