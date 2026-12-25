// 1枚のままのファイル、分割したファイル、bundle した1枚の3つから、型を作って比べる
const types = (input, name) => ({
  input,
  output: { schemas: `./.tmp/${name}`, clean: true },
})

export default {
  single: types('./openapi.yaml', 'single'),
  split: types('./split/openapi.yaml', 'split'),
  bundled: types('./dist/openapi.yaml', 'bundled'),
}
