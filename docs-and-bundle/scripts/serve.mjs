// dist/docs/ を配るだけの小さなサーバー
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../dist/docs', import.meta.url))
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }

export function serve(port) {
  const server = createServer(async (req, res) => {
    let path = normalize(decodeURIComponent(req.url.split('?')[0]))
    if (path.endsWith('/')) path += 'index.html'
    try {
      const body = await readFile(join(root, path))
      res.writeHead(200, { 'Content-Type': `${types[extname(path)] ?? 'text/plain'}; charset=utf-8` })
      res.end(body)
    } catch {
      res.writeHead(404).end('not found')
    }
  })
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await serve(8080)
  console.log('http://127.0.0.1:8080/swagger-ui/')
  console.log('http://127.0.0.1:8080/scalar/')
  console.log('http://127.0.0.1:8080/redoc.html')
}
