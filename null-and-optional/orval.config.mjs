// target を書かず schemas だけを指定すると、型だけが作られる
// clean は schemas のフォルダの中身をすべて消すので、生成専用のフォルダを指定する
const types = (input, name) => ({
  input,
  output: { schemas: `./.tmp/${name}`, clean: true },
})

export default {
  api: types('./openapi.yaml', 'api'),
  fourKinds: types('./variants/four-kinds.yaml', 'four-kinds'),
  nullable30: types('./variants/nullable-3.0.yaml', 'nullable-3.0'),
  nullable31: types('./broken/nullable-in-3.1.yaml', 'nullable-in-3.1'),
  nullableRef: types('./variants/nullable-ref.yaml', 'nullable-ref'),
  readOnly: types('./variants/read-only.yaml', 'read-only'),
  // fetch のクライアントまで作ると、要求の本文の型が分かる
  readOnlyClient: {
    input: './variants/read-only.yaml',
    output: { target: './.tmp/read-only-client/api.ts', client: 'fetch' },
  },
}
