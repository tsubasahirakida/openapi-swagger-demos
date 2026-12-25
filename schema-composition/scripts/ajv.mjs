// JSON Schema 2020-12 のとおりに検証するライブラリ（Ajv）で、同じ本文を確かめる
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, REDOCLY_TELEMETRY: 'off' }

// $ref を展開して、POST の本文のスキーマを取り出す
function requestSchema(file) {
  const result = spawnSync(
    `${root}node_modules/.bin/redocly`,
    ['bundle', file, '--dereferenced', '--ext', 'json'],
    { cwd: root, env, encoding: 'utf8' },
  )
  const [path] = Object.values(JSON.parse(result.stdout).paths)
  return path.post.requestBody.content['application/json'].schema
}

export function check(file, bodies) {
  console.log(`\n=== Ajv: ${file}`)
  const validate = new Ajv2020({ strict: false, allErrors: true }).compile(requestSchema(file))
  for (const body of bodies) {
    const ok = validate(body)
    console.log(`${JSON.stringify(body)} ${ok ? '合格' : '不合格'}`)
    for (const e of validate.errors ?? []) {
      console.log(`  ${e.instancePath || '/'} ${e.message}`)
    }
  }
}
