// The API without Vite, for production: `npm start` (node server/standalone.js).
// It answers /api/ only; the web server (Apache) serves the built pages, /data and /pictures.
// `npm run dev` keeps running the same handlers as Vite plugins.
//   PF_HOST   address to listen on (default 127.0.0.1: reach it through the reverse proxy)
//   PF_PORT   port (default 4175)
// Paths are relative to the working directory, as under Vite: data/ (app.db, pending.json, or
// $DB_PATH), public/data/ and public/pictures/. Start it from the project folder.
import { createServer } from 'node:http'
import accountsApi from './accountsApi.js'
import adminApi from './adminApi.js'
import { send } from './http.js'

const HOST = process.env.PF_HOST || '127.0.0.1'
const PORT = Number(process.env.PF_PORT) || 4175
const SHUTDOWN_GRACE_MS = 5000

const handlers = []
const server = createServer((req, res) => {
  let i = 0
  const next = () => {
    const handler = handlers[i++]
    if (handler) return handler(req, res, next)
    send(res, 404, { error: 'Not found' })
  }
  next()
})

// The plugins only add a (req, res, next) handler and listen for the server's 'close'
// (accountsApi then closes the database). Order matters, as in vite.config.js: accountsApi
// sets req.pfAdmin, which adminApi relies on.
const host = { middlewares: { use: (handler) => handlers.push(handler) }, httpServer: server }
for (const plugin of [accountsApi(), adminApi()]) plugin.configurePreviewServer(host)

server.listen(PORT, HOST, () => console.log(`pf api listening on http://${HOST}:${PORT}/api/`))

let stopping = false
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    if (stopping) return
    stopping = true
    // 'close' makes accountsApi close the database (a moment later, so no process.exit here):
    // with nothing left to do, Node exits on its own. The timer only ends stuck connections.
    server.close()
    server.closeIdleConnections()
    setTimeout(() => {
      server.closeAllConnections()
      process.exit(0)
    }, SHUTDOWN_GRACE_MS).unref()
  })
}
