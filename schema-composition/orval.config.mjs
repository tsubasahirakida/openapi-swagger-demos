// target を書かず schemas だけを指定すると、型だけが作られる
// clean は schemas のフォルダの中身をすべて消すので、生成専用のフォルダを指定する
const types = (input, name) => ({
  input,
  output: { schemas: `./.tmp/${name}`, clean: true },
})

export default {
  api: types('./openapi.yaml', 'api'),
  ambiguous: types('./broken/oneof-ambiguous.yaml', 'ambiguous'),
  required: types('./variants/oneof-required.yaml', 'required'),
  withConst: types('./variants/oneof-const.yaml', 'const'),
  discriminator: types('./variants/oneof-discriminator.yaml', 'discriminator'),
  discriminatorOnly: types('./broken/discriminator-only.yaml', 'discriminator-only'),
  allOf: types('./variants/allof-unevaluated.yaml', 'allof'),
}
