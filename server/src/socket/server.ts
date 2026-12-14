import { createServer } from 'node:http'
import { isIP } from 'node:net'
import express from 'express'
import { Server } from 'socket.io'
import { schemas, errors, type Ack, type EventName } from '../../../shared/src/protocol.js'
import { Rooms, type Peer } from '../room/rooms.js'

export function sourceAddress(remote: string, forwarded: string | string[] | undefined, trust: boolean) {
  const loopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1'
  return trust && loopback && typeof forwarded === 'string' && isIP(forwarded) ? forwarded : remote
}
function limit(name: string, fallback: number) {
  const value = Number(process.env[name])
  return Number.isSafeInteger(value) && value > 0 ? value : fallback
}
export function createGameServer(
  rooms = new Rooms(undefined, {
    create: limit('CREATE_LIMIT', 5),
    join: limit('JOIN_LIMIT', 20),
    actions: limit('ACTION_LIMIT', 48),
  }),
  allowed = process.env.ALLOWED_ORIGIN,
) {
  if (
    process.env.NODE_ENV === 'production' &&
    (!allowed || !allowed.startsWith('https://') || new URL(allowed).origin !== allowed)
  ) {
    throw Error('Set ALLOWED_ORIGIN to a single HTTPS origin without a trailing slash')
  }
  const app = express()
  app.disable('x-powered-by')
  app.use((_req, res, next) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    )
    res.setHeader('X-Content-Type-Options', 'nosniff')
    next()
  })
  app.get('/healthz', (_, res) => res.json({ ok: true, version: '1.0.0' }))
  app.use(express.static('client/dist'))
  const http = createServer(app)
  const io = new Server(http, {
    serveClient: false,
    maxHttpBufferSize: 8192,
    transports: ['websocket'],
    allowRequest(req, done) {
      const origin = req.headers.origin
      const permitted = allowed
        ? origin === allowed
        : origin === 'http://' + req.headers.host || origin === 'https://' + req.headers.host
      done(null, permitted)
    },
  })
  io.on('connection', (socket) => {
    const ip = socket.handshake.headers['x-real-ip']
    const peer: Peer = {
      source: sourceAddress(socket.handshake.address, ip, process.env.TRUST_PROXY === '1'),
      send(event, data) {
        socket.emit(event, data)
      },
    }
    let count = 0,
      windowStart = Date.now()
    for (const event of Object.keys(schemas) as EventName[])
      socket.on(event, (raw: unknown, reply?: (a: Ack) => void) => {
        const now = Date.now()
        if (now - windowStart >= 1000) {
          windowStart = now
          count = 0
        }
        if (typeof reply !== 'function') return
        if (++count > 80) return reply({ ok: false, code: 'RATE_LIMITED', message: errors.RATE_LIMITED })
        reply(rooms.handle(peer, event, raw))
      })
    socket.on('disconnect', () => rooms.disconnect(peer))
  })
  return {
    http,
    close: async () => {
      rooms.dispose()
      await io.close()
    },
  }
}
