// 2つの lint を順に実行し、第11章の出力をまとめて表示する
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = { ...process.env, REDOCLY_TELEMETRY: 'off' }
const bin = (name) => `${root}node_modules/.bin/${name}`
const exec = (name, args) =>
  spawnSync(bin(name), args, { cwd: root, env, encoding: 'utf8', maxBuffer: 1e8 })

// これまでの章の broken/ は、番号で始まる
const broken = readdirSync(`${root}broken`)
  .filter((name) => /^\d/.test(name))
  .sort()

// 「E:ルール名」（エラー）「W:ルール名」（警告）の形にそろえ、重複をまとめる
const unique = (list) => [...new Set(list)].sort().join(', ') || 'なし'
const incidental = {
  redocly: new Set(['W:info-license', 'W:operation-4xx-response']),
  spectral: new Set(['W:info-contact', 'W:info-description', 'W:operation-description', 'W:operation-tags']),
}

function redocly(file) {
  const args = ['lint', file, '--config', 'default.redocly.yaml', '--format=json']
  const report = JSON.parse(exec('redocly', args).stdout)
  return report.problems.map((p) => `${p.severity === 'error' ? 'E' : 'W'}:${p.ruleId}`)
}

function spectral(file) {
  const args = ['lint', file, '-r', 'default.spectral.yaml', '-f', 'json', '-q']
  const report = JSON.parse(exec('spectral', args).stdout)
  // 0 がエラー、1 が警告。2 以上の情報は数えない
  const problems = report.filter((p) => p.severity < 2)
  return problems.map((p) => `${p.severity === 0 ? 'E' : 'W'}:${p.code}`)
}

console.log('=== 既定のルールで broken/ を検査')
const summary = { redocly: 0, spectral: 0, neither: 0 }
for (const name of broken) {
  const redoclyRules = redocly(`broken/${name}`)
  const spectralRules = spectral(`broken/${name}`)
  console.log(name)
  console.log(`  Redocly : ${unique(redoclyRules)}`)
  console.log(`  Spectral: ${unique(spectralRules)}`)

  const reportedByRedocly = redoclyRules.some((rule) => !incidental.redocly.has(rule))
  const reportedBySpectral = spectralRules.some((rule) => !incidental.spectral.has(rule))
  if (reportedByRedocly) summary.redocly++
  if (reportedBySpectral) summary.spectral++
  if (!reportedByRedocly && !reportedBySpectral) summary.neither++
}
console.log('\n=== 題材と関係のない警告を除き、指摘があったファイル数')
console.log(`Redocly: ${summary.redocly}、Spectral: ${summary.spectral}、両方とも指摘なし: ${summary.neither}`)

// 終了コードが0でないファイルを数える（CI が失敗するファイルの数）
const count = (name, args) =>
  broken.filter((file) => exec(name, ['lint', `broken/${file}`, ...args]).status !== 0).length

console.log(`\n=== ${broken.length}ファイルのうち、終了コードが0でないもの`)
const settings = [
  ['redocly', '既定', ['--config', 'default.redocly.yaml']],
  ['redocly', 'recommended-strict', ['--extends', 'recommended-strict', '--config', 'default.redocly.yaml']],
  ['spectral', '既定', ['-r', 'default.spectral.yaml']],
  ['spectral', '-F warn', ['-r', 'default.spectral.yaml', '-F', 'warn']],
]
for (const [name, label, args] of settings) console.log(`${name}（${label}）: ${count(name, args)}`)

// 独自ルール（redocly.yaml と .spectral.yaml）
for (const file of ['broken/team-rules.yaml', 'openapi.yaml']) {
  for (const name of ['redocly', 'spectral']) {
    console.log(`\n=== ${name}（独自ルール）: ${file}`)
    // 2>&1 で、標準出力と標準エラーを端末で見るのと同じ順にまとめる
    const result = spawnSync('sh', ['-c', '"$0" lint "$1" 2>&1', bin(name), file], {
      cwd: root,
      env,
      encoding: 'utf8',
    })
    console.log(result.stdout.replaceAll(root, '').trim())
    console.log(`終了コード: ${result.status}`)
  }
}
