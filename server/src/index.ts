import { createGameServer } from './socket/server.js'
const port = Number(process.env.PORT || 3100)
const { http } = createGameServer()
http.listen(port, process.env.HOST || '127.0.0.1', () =>
  console.log('Guess Me 1.0.0 listening on port', port),
)
