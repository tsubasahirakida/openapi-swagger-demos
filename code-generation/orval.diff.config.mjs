// scripts/demo.mjs が .tmp/ に作った仕様ファイルから、fetch のクライアントを作って比べる
const project = (name) => ({
  input: `./.tmp/${name}.yaml`,
  output: {
    target: `./.tmp/${name}/api.ts`,
    schemas: `./.tmp/${name}/model`,
    client: 'fetch',
    mode: 'tags-split',
    clean: true,
  },
})

export default {
  base: project('base'),
  operationId: project('operation-id'),
  required: project('required'),
  tags: project('tags'),
}
