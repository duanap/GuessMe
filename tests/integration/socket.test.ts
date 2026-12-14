import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { io, type Socket } from 'socket.io-client'
import { afterEach, it, expect } from 'vitest'
import { createGameServer, sourceAddress } from '../../server/src/socket/server.js'
import { Rooms } from '../../server/src/room/rooms.js'
import {
  defaults,
  type Ack,
  type Snapshot,
  type EventName,
  type Session,
  type Settings,
} from '../../shared/src/protocol.js'

let registry: Rooms
let now = 1000
let server: ReturnType<typeof createGameServer>
let url: string
let peers: Client[] = []
type Client = { socket: Socket; messages: Snapshot[]; session: Session }
async function connect(origin?: string) {
  const socket = io(url, {
    extraHeaders: { Origin: origin ?? 'http://test.local' },
    forceNew: true,
    reconnection: false,
    transports: ['websocket'],
  })
  const client: Client = { socket, messages: [], session: null! }
  peers.push(client)
  socket.onAny((event, data) => {
    if (event === 'room:snapshot') client.messages.push(data)
    else expect(['session:replaced', 'room:closed']).toContain(event)
  })
  await new Promise<void>((resolve) => socket.once(origin ? 'connect_error' : 'connect', () => resolve()))
  return client
}
const request = (p: Client, e: EventName, data = {}): Promise<Ack> =>
  p.socket.timeout(3000).emitWithAck(e, data)
const call = (p: Client, e: EventName, data = {}) => request(p, e, { actionId: randomUUID(), ...data })
function ok(a: Ack) {
  if (!a.ok) throw Error(a.code)
  return a.data
}
const get = async (p: Client) => ok(await request(p, 'room:get')).snapshot!
const turn = (s: Snapshot) => ({
  matchId: s.game!.matchId,
  roundIndex: s.game!.roundIndex,
  turnId: s.game!.turnId,
})
const ref = (s: Snapshot) => ({ matchId: s.game!.matchId, roundIndex: s.game!.roundIndex })
async function setup(n: number, rounds: Settings['rounds'] = 1, turnSeconds: Settings['turnSeconds'] = 30) {
  now = 1000
  server = createGameServer(
    (registry = new Rooms(
      { now: () => now, set: setTimeout, clear: clearTimeout },
      { actions: 256, create: 5, join: 20 },
    )),
    'http://test.local',
  )
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  if (!address || typeof address === 'string') throw Error()
  url = 'http://127.0.0.1:' + address.port
  const clients: Client[] = []
  for (let i = 0; i < n; i++) {
    const p = await connect()
    const profile = { avatarId: 'avatar-01', nickname: '<b>同名</b>' }
    const ack =
      i === 0
        ? await call(p, 'room:create', {
            ...profile,
            settings: { ...defaults, capacity: n, rounds, turnSeconds },
          })
        : await call(p, 'room:join', { ...profile, roomCode: clients[0].session.roomCode })
    p.session = ok(ack).session!
    clients.push(p)
    if (i) ok(await call(p, 'room:ready', { ready: true }))
  }
  const start = { actionId: randomUUID() }
  const a = await Promise.all([
    request(clients[0], 'game:start', start),
    request(clients[0], 'game:start', start),
  ])
  ok(a[0])
  expect(a[0]).toEqual(a[1])
  return clients
}
afterEach(async () => {
  for (const p of peers) p.socket.disconnect()
  peers = []
  await server?.close()
})
function actor(s: Snapshot, clients: Client[]) {
  return clients.find((p) => p.session.playerId === s.game!.currentPlayerId)!
}
function inspect(p: Client) {
  for (const s of p.messages) {
    expect(s.selfId).toBe(p.session.playerId)
    expect(JSON.stringify(s)).not.toMatch(
      /"(resumeToken|seed|votes|digest|cache|members|excluded|identity|history|missed|offlineSince|current)":/,
    )
    const me = s.players.find((v) => v.id === s.selfId)!
    if (me.status === 'ACTIVE') {
      expect(me.identityCardId).toBeNull()
      expect(s.game?.lastGuess?.playerId).not.toBe(s.selfId)
      expect(me.guessedCardId).toBeNull()
    }
    if (s.game)
      for (const v of s.players)
        if (v.id !== s.selfId && v.status !== 'LEFT') expect(s.game.candidateIds).toContain(v.identityCardId)
  }
}
it.each([2, 4, 8])('real %i sockets play, isolate, compete, settle and restart', async (n) => {
  const all = await setup(n),
    host = all[0]
  const s = await get(host),
    a = actor(s, all),
    others = all.filter((v) => v !== a),
    b = others[0]
  const cardId = (await get(b)).players.find((v) => v.id === a.session.playerId)!.identityCardId!
  for (const p of all) expect((await get(p)).game!.candidateIds).toEqual(s.game!.candidateIds)
  expect(await call(b, 'game:guess', { ...turn(s), cardId })).toMatchObject({ code: 'NOT_YOUR_TURN' })
  expect(await call(a, 'game:guess', { ...turn(s), cardId, score: 999 })).toMatchObject({
    code: 'INVALID_PAYLOAD',
  })
  for (const id of s.game!.candidateIds)
    ok(await call(a, 'game:setExcluded', { ...ref(s), cardId: id, excluded: true }))
  expect((await get(b)).game!.myExcludedIds).toEqual([])
  ok(await call(a, 'game:ask', { ...turn(s), mode: 'TEXT', text: '<script>飞？</script>' }))
  const q = { ...turn(s), questionId: (await get(a)).game!.question!.questionId }
  expect(await call(b, 'game:vote', { ...q, questionId: 'old', vote: 'YES' })).toMatchObject({
    code: 'STALE_ACTION',
  })
  for (const p of others) ok(await call(p, 'game:vote', { ...q, vote: 'YES' }))
  expect((await get(a)).game!.question?.result).toBe('YES')
  expect((await get(b)).game!.myQuestionHistory).toEqual([])
  const guess = { actionId: randomUUID(), ...turn(s), cardId }
  const [one, two, late] = await Promise.all([
    request(a, 'game:guess', guess),
    request(a, 'game:guess', guess),
    call(a, 'game:pass', turn(s)),
  ])
  ok(one)
  expect(two).toEqual(one)
  expect(late).toMatchObject({ code: 'STALE_ACTION' })
  expect(await request(a, 'game:pass', { ...turn(s), actionId: guess.actionId })).toMatchObject({
    code: 'DUPLICATE_ACTION',
  })
  for (let i = 1; i < n; i++) {
    const state = await get(host)
    ok(await call(actor(state, all), 'game:abandon', turn(state)))
  }
  const result = await get(host)
  expect(result.phase).toBe('MATCH_RESULT')
  expect(result.players.find((v) => v.rank === 1)).toMatchObject({ score: 200, correctRounds: 1 })
  ok(await call(host, 'game:returnLobby', { matchId: s.game!.matchId }))
  for (const p of all) {
    const lobby = await get(p)
    expect(lobby.game).toBeNull()
    expect(lobby.players.every((v) => v.score === 0 && v.identityCardId === null)).toBe(true)
    inspect(p)
  }
})
it('resumes private state, replaces socket and rejects a guess exactly on deadline', async () => {
  const all = await setup(2),
    s = await get(all[0]),
    a = actor(s, all),
    b = all.find((p) => p !== a)!
  const cardId = s.game!.candidateIds[1]
  ok(await call(a, 'game:setExcluded', { ...ref(s), cardId, excluded: true }))
  const old = new Promise<void>((resolve) => a.socket.once('session:replaced', () => resolve()))
  const fresh = await connect()
  fresh.session = a.session
  const { roomCode, resumeToken } = a.session
  const state = ok(await request(fresh, 'room:resume', { roomCode, resumeToken })).snapshot!
  await old
  expect(state.game!.myExcludedIds).toEqual([cardId])
  expect(await call(a, 'game:pass', turn(s))).toMatchObject({ code: 'NOT_AUTHENTICATED' })
  a.socket.disconnect()
  now = s.game!.deadline!
  expect(await call(fresh, 'game:guess', { ...turn(s), cardId })).toMatchObject({ code: 'STALE_ACTION' })
  expect((await get(b)).game!.currentPlayerId).toBe(b.session.playerId)
  inspect(fresh)
})
it('rejects foreign origin and late joins; leaves do not create champions', async () => {
  const [a, b] = await setup(2)
  expect((await connect('http://foreign.local')).socket.connected).toBe(false)
  const c = await connect()
  expect(
    await call(c, 'room:join', { roomCode: a.session.roomCode, nickname: '1', avatarId: 'avatar-01' }),
  ).toMatchObject({ code: 'ROOM_IN_PROGRESS' })
  ok(await call(a, 'room:leave'))
  const s = await get(b)
  expect(s.phase).toBe('ABORTED')
  expect(s.hostId).toBe(s.selfId)
  expect(s.players.every((p) => p.rank === null)).toBe(true)
})

async function resume(old: Client) {
  const fresh = await connect()
  fresh.session = old.session
  const { roomCode, resumeToken } = fresh.session
  ok(await request(fresh, 'room:resume', { roomCode, resumeToken }))
  return fresh
}
async function drop(p: Client, watcher: Client) {
  p.socket.disconnect()
  await expect
    .poll(() => watcher.messages.at(-1)?.players.find((v) => v.id === p.session.playerId)?.online)
    .toBe(false)
}
it('all offline freezes countdown, recovers remainder and migrates host once', async () => {
  const [a, b] = await setup(2)
  const s = await get(b)
  now += 12000
  await drop(a, b)
  b.socket.disconnect()
  await expect.poll(() => registry.onlineCount).toBe(0)
  now += 130000
  const second = await resume(b),
    state = await get(second)
  expect(state.hostId).toBe(second.session.playerId)
  expect(state.game!.deadline).toBe(now + 18000)
  expect(state.game!.turnId).toBe(s.game!.turnId)
  const first = await resume(a)
  expect((await get(first)).hostId).toBe(second.session.playerId)
  inspect(second)
  inspect(first)
})
it('45s unlimited protection cancels on resume and abandons after two offline deadlines', async () => {
  const all = await setup(2, 1, null),
    s = await get(all[0]),
    a = actor(s, all),
    b = all.find((p) => p !== a)!
  expect(s.game!.deadline).toBeNull()
  await drop(a, b)
  expect((await get(b)).game!.deadline).toBe(now + 45000)
  now += 20000
  const back = await resume(a)
  expect((await get(b)).game!.deadline).toBeNull()
  await drop(back, b)
  now += 45000
  const second = await get(b)
  expect(second.game!.currentPlayerId).toBe(b.session.playerId)
  ok(await call(b, 'game:pass', turn(second)))
  now += 45000
  const after = await get(b)
  expect(after.players.find((p) => p.id === a.session.playerId)).toMatchObject({
    turnCount: 2,
    status: 'ABANDONED',
    score: 0,
  })
})
it('protects vote history at timeout; repeated pass and stale match/round are harmless', async () => {
  const all = await setup(4, 3),
    host = all[0],
    s = await get(host),
    a = actor(s, all),
    b = all.find((v) => v !== a)!
  ok(await call(a, 'game:ask', { ...turn(s), mode: 'VOICE' }))
  ok(
    await call(b, 'game:vote', {
      ...turn(s),
      questionId: (await get(a)).game!.question!.questionId,
      vote: 'NO',
    }),
  )
  await drop(b, a)
  now += 30000
  expect((await get(a)).game!.myQuestionHistory).toMatchObject([{ result: 'NO' }])
  const clients = all.filter((c) => c !== b)
  clients.push(await resume(b))
  const t = await get(a),
    p = actor(t, clients)
  const pass = { ...turn(t), actionId: 'same' }
  const one = await request(p, 'game:pass', pass)
  ok(one)
  expect(await request(p, 'game:pass', pass)).toEqual(one)
  const leader = clients.find((c) => c.session.playerId === host.session.playerId)!
  for (let round = 1; round <= 3; round++) {
    for (let i = 0; i < 4; i++) {
      const cur = await get(leader)
      expect(cur.game!.roundIndex).toBe(round)
      ok(await call(actor(cur, clients), 'game:abandon', turn(cur)))
    }
    if (round === 1) {
      const result = await get(leader)
      expect(result.game!.nextRoundAt).toBe(now + 8000)
      now += 8000
      expect(await call(leader, 'game:restoreAll', ref(s))).toMatchObject({ code: 'STALE_ACTION' })
      expect(await call(leader, 'game:restoreAll', { roundIndex: 2, matchId: 'old' })).toMatchObject({
        code: 'STALE_ACTION',
      })
    }
    if (round === 2) ok(await call(leader, 'game:nextRound', ref(await get(leader))))
  }
  expect((await get(leader)).phase).toBe('MATCH_RESULT')
})
it('host grace lasts exactly 60 seconds and a permanent exit revokes recovery', async () => {
  const [a, b, c, d] = await setup(4, 1, null)
  await drop(a, b)
  now += 59999
  expect((await get(b)).hostId).toBe(a.session.playerId)
  now++
  expect((await get(b)).hostId).toBe(b.session.playerId)
  const first = await resume(a)
  expect((await get(first)).hostId).toBe(b.session.playerId)
  ok(await call(b, 'room:leave'))
  const { roomCode, resumeToken } = b.session
  expect(await request(b, 'room:resume', { roomCode, resumeToken })).toMatchObject({
    code: 'INVALID_SESSION',
  })
  expect((await get(c)).hostId).toBe(a.session.playerId)
  expect((await get(d)).players[1].status).toBe('LEFT')
})
it('one last open seat, two simultaneous joins', async () => {
  const [host, b] = await setup(2)
  ok(await call(b, 'room:leave'))
  ok(await call(host, 'game:returnLobby', { matchId: (await get(host)).game!.matchId }))
  const pair = await Promise.all([connect(), connect()])
  const answers = await Promise.all(
    pair.map((c) =>
      call(c, 'room:join', { roomCode: host.session.roomCode, nickname: '新玩家', avatarId: 'avatar-01' }),
    ),
  )
  expect(answers.filter((a) => a.ok)).toHaveLength(1)
  expect(answers.find((a) => !a.ok)).toMatchObject({ code: 'ROOM_FULL' })
})

it('rejects invalid clients without altering a live table or exposing private fields', async () => {
  const all = await setup(3)
  const s = await get(all[0]),
    a = actor(s, all),
    b = all.find((p) => p !== a)!
  for (const [ev, data] of [
    ['room:removeOffline', { targetPlayerId: s.hostId }],
    ['game:start', {}],
    ['room:settings', { settings: defaults }],
  ] as const)
    expect(await call(all[1], ev, data)).toMatchObject({ code: 'NOT_HOST' })
  for (const bad of [
    { playerId: a.session.playerId },
    { roomCode: s.roomCode },
    { score: 200 },
    { turnId: [] },
    { deadline: 1 },
    { identity: 'dog' },
  ]) {
    const result = await call(b, 'game:pass', { ...turn(s), ...bad })
    expect(result).toMatchObject({ code: 'INVALID_PAYLOAD' })
    expect(Object.keys(result).sort()).toEqual(['code', 'message', 'ok'])
  }
  expect(await call(b, 'game:ask', { ...turn(s), mode: 'VOICE' })).toMatchObject({ code: 'NOT_YOUR_TURN' })
  expect(await call(a, 'game:ask', { ...turn(s), mode: 'TEXT', text: '🐱'.repeat(121) })).toMatchObject({
    code: 'INVALID_PAYLOAD',
  })
  expect((await get(a)).revision).toBe(s.revision)
  ok(await call(a, 'game:ask', { ...turn(s), mode: 'VOICE' }))
  const vote = { ...turn(s), questionId: (await get(b)).game!.question!.questionId, vote: 'NO' }
  ok(await call(a, 'game:pass', turn(s)))
  expect(await call(b, 'game:vote', vote)).toMatchObject({ code: 'STALE_ACTION' })
  for (const p of all) inspect(p)
})
it('revokes the displaced transport including resume attempts', async () => {
  const [old] = await setup(2)
  const fresh = await resume(old)
  const { roomCode, resumeToken } = old.session
  expect(await request(old, 'room:resume', { roomCode, resumeToken })).toMatchObject({
    code: 'INVALID_SESSION',
  })
  expect((await get(fresh)).selfId).toBe(old.session.playerId)
})
it.each([2, 3, 4, 5, 6, 7, 8])('fills %i seats, rejects newcomers and isolates rooms', async (n) => {
  const all = await setup(n)
  const other = await connect()
  const payload = { actionId: 'new', nickname: '客', avatarId: 'avatar-02', settings: defaults }
  const first = await request(other, 'room:create', payload)
  expect(await request(other, 'room:create', payload)).toEqual(first)
  const fake = await connect()
  expect(
    await request(fake, 'room:resume', {
      roomCode: ok(first).session!.roomCode,
      resumeToken: all[0].session.resumeToken,
    }),
  ).toMatchObject({ code: 'INVALID_SESSION' })
  expect(
    await call(fake, 'room:join', {
      nickname: '旁观',
      avatarId: 'avatar-01',
      roomCode: all[0].session.roomCode,
    }),
  ).toMatchObject({ code: 'ROOM_IN_PROGRESS' })
  expect((await get(all[0])).players).toHaveLength(n)
})

it('trusts a single validated address only on the configured local proxy hop', () => {
  for (const remote of ['::1', '127.0.0.1', '::ffff:127.0.0.1']) {
    expect(sourceAddress(remote, '192.0.2.1', true)).toBe('192.0.2.1')
    expect(sourceAddress(remote, '192.0.2.1', false)).toBe(remote)
    expect(sourceAddress(remote, 'invalid', true)).toBe(remote)
  }
  expect(sourceAddress('192.0.2.2', '192.0.2.1', true)).toBe('192.0.2.2')
})
it('shuts down active rooms and releases all bindings', async () => {
  await setup(4)
  await server.close()
  expect(registry.size).toBe(0)
  expect(registry.onlineCount).toBe(0)
  expect(server.http.listening).toBe(false)
})

it('three consecutive rematches discard all old state and delayed match commands', async () => {
  const all = await setup(2),
    [a, b] = all
  for (let i = 1; i <= 3; i++) {
    const initial = await get(a)
    for (let j = 0; j < 2; j++) {
      const s = await get(a)
      const acting = actor(s, all)
      ok(await call(acting, 'game:guess', { ...turn(s), cardId: s.game!.candidateIds[0] }))
    }
    ok(await call(a, 'game:returnLobby', { matchId: initial.game!.matchId }))
    const lobby = await get(b)
    expect(lobby.players.every((p) => p.score === 0 && p.identityCardId === null)).toBe(true)
    expect(lobby.lobbyVersion).toBe(i)
    ok(await call(b, 'room:ready', { ready: true, lobbyVersion: i }))
    ok(await call(a, 'game:start', { lobbyVersion: i }))
    expect(await call(a, 'game:pass', turn(initial))).toMatchObject({ code: 'STALE_ACTION' })
    expect((await get(a)).game!.lastGuess).toBeUndefined()
  }
})
