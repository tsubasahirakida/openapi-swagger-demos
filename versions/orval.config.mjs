// fetch のクライアントと型を、仕様ファイルごとに別のフォルダへ生成する
// clean は出力先のフォルダの中身をすべて消すので、生成専用のフォルダを指定する
const client = (input, name) => ({
  input,
  output: { target: `./.tmp/${name}/api.ts`, client: 'fetch', clean: true },
})

export default {
  booking30: client('./variants/booking-3.0.yaml', 'booking-3.0'),
  onlyVersion: client('./broken/only-version-changed.yaml', 'only-version-changed'),
  booking31: client('./variants/booking-3.1.yaml', 'booking-3.1'),
  converted: client('./.tmp/booking-3.0-to-3.1.yaml', 'converted'),
  v32: client('./variants/openapi-3.2.yaml', 'openapi-3.2'),
  tagParent: client('./variants/3.2-tag-parent.yaml', '3.2-tag-parent'),
  queryMethod: client('./variants/3.2-query-method.yaml', '3.2-query-method'),
  querystring: client('./variants/3.2-querystring.yaml', '3.2-querystring'),
  itemSchema: client('./variants/3.2-item-schema.yaml', '3.2-item-schema'),
  jsonlSchema: client('./variants/3.1-jsonl-schema.yaml', '3.1-jsonl-schema'),
}
