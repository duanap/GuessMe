import { createGameServer } from './socket/server.js'
const port = Number(process.env.PORT || 3100)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT')
const { http, close } = createGameServer()
http.listen(port, process.env.HOST || '127.0.0.1', () =>
  console.log('Guess Me 1.0.0 listening on port', port),
)
let stopping = false
function stop() {
  if (stopping) return
  stopping = true
  const timeout = setTimeout(() => process.exit(1), 4500)
  timeout.unref()
  close()
    .then(() => console.log('Guess Me stopped'))
    .catch(() => {
      console.error('SHUTDOWN_ERROR')
      process.exitCode = 1
    })
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
