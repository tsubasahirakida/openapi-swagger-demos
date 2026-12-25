// 分割したファイルを、外部の $ref を許可して読ませる
const split = (name, allow) => ({
  input: {
    target: './split/openapi.yaml',
    parserOptions: { externalRefs: { allow } },
  },
  output: { schemas: `./.tmp/${name}`, clean: true },
})

export default {
  // Orval が止めたときに提案する4ファイルだけ
  splitListed: split('split-listed', [
    'paths/events.yaml',
    'paths/events_{eventId}.yaml',
    'paths/events_{eventId}_reservations.yaml',
    'paths/reservations_{reservationId}_cancel.yaml',
  ]),
  // すべて許可する
  splitAll: split('split-all', ['*']),
}
