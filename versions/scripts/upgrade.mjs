// 2.0 と 3.0 の仕様ファイルを、@scalar/openapi-upgrader で 3.1 に変換して .tmp/ に書き出す
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { upgrade } from '@scalar/openapi-upgrader'
import { parse, stringify } from 'yaml'

const root = fileURLToPath(new URL('..', import.meta.url))
mkdirSync(`${root}.tmp`, { recursive: true })

for (const [input, output] of [
  ['variants/swagger2.yaml', '.tmp/swagger2-to-3.1.yaml'],
  ['variants/booking-3.0.yaml', '.tmp/booking-3.0-to-3.1.yaml'],
]) {
  const document = parse(readFileSync(`${root}${input}`, 'utf8'))
  writeFileSync(`${root}${output}`, stringify(upgrade(document, '3.1'), { aliasDuplicateObjects: false }))
  console.log(`${input} -> ${output}`)
}
