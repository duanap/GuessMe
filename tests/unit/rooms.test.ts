import { it, expect } from 'vitest'
import { Rooms, type Peer } from '../../server/src/room/rooms.js'
import { defaults, type EventName, type Ack } from '../../shared/src/protocol.js'
export const player = { nickname: '阿夏', avatarId: 'avatar-01' }
const peer: () => Peer = () => ({ source: 'local', send: () => {} })
function ok(ack: Ack) {
  if (!ack.ok) throw Error(ack.code)
  return ack.data
}
it('lobby capacity, resets ready, permissions, deletion and source rate', () => {
  const rooms = new Rooms(undefined, { create: 1, join: 5, actions: 48 })
  const a = peer(),
    b = peer(),
    c = peer()
  let id = 1
  const call = (p: Peer, e: EventName, data = {}) => rooms.handle(p, e, { actionId: String(id++), ...data })
  const { roomCode } = ok(
    call(a, 'room:create', { ...player, settings: { ...defaults, capacity: 2 } }),
  ).session!
  expect(
    call(b, 'room:join', { ...player, roomCode: roomCode === '111111' ? '222222' : '111111' }),
  ).toMatchObject({ code: 'ROOM_NOT_FOUND' })
  const session = ok(call(b, 'room:join', { ...player, roomCode })).session!
  expect(call(c, 'room:join', { ...player, roomCode })).toMatchObject({ code: 'ROOM_FULL' })
  expect(call(b, 'room:settings', { settings: defaults })).toMatchObject({ code: 'NOT_HOST' })
  ok(call(b, 'room:ready', { ready: true }))
  ok(call(a, 'room:settings', { settings: defaults }))
  expect(call(a, 'game:start', { lobbyVersion: 1 })).toMatchObject({ code: 'NOT_READY' })
  ok(call(b, 'room:avatar', { avatarId: 'avatar-02' }))
  expect(call(a, 'room:removeOffline', { targetPlayerId: session.playerId })).toMatchObject({
    code: 'INVALID_PAYLOAD',
  })
  rooms.disconnect(b)
  ok(call(a, 'room:removeOffline', { targetPlayerId: session.playerId }))
  expect(rooms.handle(b, 'room:resume', { roomCode, resumeToken: session.resumeToken })).toMatchObject({
    code: 'INVALID_SESSION',
  })
  ok(call(a, 'room:leave'))
  expect(rooms.size).toBe(0)
  expect(call(c, 'room:create', { ...player, settings: defaults })).toMatchObject({ code: 'RATE_LIMITED' })
  rooms.dispose()
})
import { vi, afterEach } from 'vitest'
afterEach(() => vi.useRealTimers())
it.each([true, false])('ttl releases timers and credentials (disconnected=%s)', (offline) => {
  vi.useFakeTimers()
  const rooms = new Rooms(),
    a = peer()
  a.send = vi.fn()
  const { roomCode, resumeToken } = ok(
    rooms.handle(a, 'room:create', { ...player, settings: defaults, actionId: '1' }),
  ).session!
  if (offline) rooms.disconnect(a)
  vi.advanceTimersByTime((offline ? 600000 : 1800000) - 1)
  expect(rooms.size).toBe(1)
  vi.advanceTimersByTime(1)
  expect(rooms.size).toBe(0)
  expect(vi.getTimerCount()).toBe(0)
  if (!offline) expect(a.send).toHaveBeenCalledWith('room:closed', expect.any(String))
  expect(rooms.handle(a, 'room:resume', { roomCode, resumeToken })).toMatchObject({ code: 'ROOM_NOT_FOUND' })
})
it('timer fires once, survives all offline, cannot advance restarted match', () => {
  vi.useFakeTimers()
  const r = new Rooms(),
    a = peer(),
    b = peer()
  let id = 0
  const act = (p: Peer, event: EventName, data = {}) =>
    ok(r.handle(p, event, { ...data, actionId: String(id++) }))
  const snapshot = () => ok(r.handle(a, 'room:get', {})).snapshot!
  const { roomCode, resumeToken } = act(a, 'room:create', {
    ...player,
    settings: { ...defaults, rounds: 1 },
  }).session!
  act(b, 'room:join', { ...player, roomCode })
  act(b, 'room:ready', { ready: true })
  act(a, 'game:start')
  const original = snapshot().game!
  vi.advanceTimersByTime(45000)
  expect(snapshot().game!.turnId).not.toBe(original.turnId)
  vi.advanceTimersByTime(1000)
  for (let i = 0; i < 2; i++) {
    const { game, selfId } = snapshot()
    const { matchId, roundIndex, turnId, currentPlayerId } = game!
    act(selfId === currentPlayerId ? a : b, 'game:abandon', { matchId, roundIndex, turnId })
  }
  act(a, 'game:returnLobby', { matchId: original.matchId })
  act(b, 'room:ready', { ready: true, lobbyVersion: 1 })
  expect(r.handle(a, 'game:start', { actionId: 'expired', lobbyVersion: 0 })).toMatchObject({
    code: 'STALE_ACTION',
  })
  act(a, 'game:start', { lobbyVersion: 1 })
  const restarted = snapshot().game!
  expect(restarted.matchId).not.toBe(original.matchId)
  vi.advanceTimersByTime(44000)
  expect(snapshot().game!.turnId).toBe(restarted.turnId)
  r.disconnect(a)
  r.disconnect(b)
  vi.advanceTimersByTime(50000)
  ok(r.handle(a, 'room:resume', { roomCode, resumeToken }))
  expect(snapshot().game!.deadline).toBe(Date.now() + 1000)
  r.disconnect(a)
  vi.advanceTimersByTime(600000)
  expect(r.size).toBe(0)
  expect(vi.getTimerCount()).toBe(0)
})
it('allows 24 fast flips but rejects floods', () => {
  const rooms = new Rooms(),
    a = peer()
  ok(rooms.handle(a, 'room:create', { ...player, settings: defaults, actionId: '1' }))
  for (let i = 0; i < 48; i++) ok(rooms.handle(a, 'room:get', {}))
  expect(rooms.handle(a, 'room:get', {})).toMatchObject({ code: 'RATE_LIMITED' })
  rooms.dispose()
})

it('settings changes invalidate in-flight readiness without resetting unrelated players on join', () => {
  const r = new Rooms(),
    a = peer(),
    b = peer()
  try {
    const create = { ...player, settings: defaults, actionId: 'new' }
    const room = ok(r.handle(a, 'room:create', create)).session!
    const join = { ...player, roomCode: room.roomCode, actionId: 'join' }
    const result = r.handle(b, 'room:join', join)
    expect(r.handle(b, 'room:join', join)).toEqual(result)
    ok(r.handle(a, 'room:settings', { settings: { ...defaults, rounds: 1 }, actionId: 'change' }))
    expect(r.handle(b, 'room:ready', { actionId: 'delayed', ready: true })).toMatchObject({
      code: 'STALE_ACTION',
    })
    expect(ok(r.handle(a, 'room:get', {})).snapshot!.players[1].ready).toBe(false)
  } finally {
    r.dispose()
  }
})
