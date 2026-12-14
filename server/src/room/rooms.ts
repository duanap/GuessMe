import { randomInt, randomBytes, randomUUID, createHash } from 'node:crypto'
import {
  check,
  errors,
  parse,
  Rejection,
  type Ack,
  type Command,
  type EventName,
  type Snapshot,
} from '../../../shared/src/protocol.js'
import {
  createPlayer,
  expire,
  freshRound,
  leaveMatch,
  online,
  play,
  presence,
  present,
  start,
  type Player,
} from '../game/rules.js'
import { project, type RoomState } from '../game/projection.js'

export interface Peer {
  send: (event: 'room:snapshot' | 'room:closed' | 'session:replaced', data?: Snapshot | string) => void
  source: string
}
type Entry = { signature: string; ack: Ack }
interface Member {
  p: Player
  room: Room
  digest: string
  peer?: Peer
  cache: Map<string, Entry>
  hits: number[]
}
interface Room extends RoomState {
  lobbyVersion: number
  members: Map<string, Member>
  lastActivity: number
  timer?: NodeJS.Timeout
}
export type Clock = { now: () => number; set: typeof setTimeout; clear: typeof clearTimeout }
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
function limit(times: number[], max: number, now: number, ms: number) {
  while (times.length && times[0] <= now - ms) times.shift()
  check(times.length < max, 'RATE_LIMITED')
  times.push(now)
}
function failure(e: unknown): Ack {
  const code = e instanceof Rejection ? e.code : 'INTERNAL_ERROR'
  if (code === 'INTERNAL_ERROR') console.error('INTERNAL_ERROR')
  return { ok: false, code, message: errors[code] }
}
function elect(r: Room) {
  const host = r.players.find(online) ?? r.players.find(present)
  if (host) {
    r.hostId = host.id
    host.ready = true
  }
}
function hostDue(r: Room) {
  const host = r.members.get(r.hostId)?.p
  return host && host.offlineSince !== null && r.pausedAt === null ? host.offlineSince + 60000 : Infinity
}
function ttl(r: Room) {
  if (r.pausedAt !== null) return r.pausedAt + 600000
  return r.phase === 'LOBBY' ? r.lastActivity + 1800000 : Infinity
}
export class Rooms {
  private rooms = new Map<string, Room>()
  private displaced = new WeakSet<Peer>()
  private bindings = new Map<Peer, Member>()
  private sources = new Map<string, number[]>()
  private leaves = new WeakMap<Peer, { id: string; revision: number }>()
  private rateSweep = 0
  constructor(
    private clock: Clock = { now: Date.now, set: setTimeout, clear: clearTimeout },
    private limits = { create: 5, join: 20, actions: 48 },
  ) {}
  get onlineCount() {
    return this.bindings.size
  }
  get size() {
    return this.rooms.size
  }
  private throttle(peer: Peer, event: EventName, now: number) {
    if (this.rateSweep <= now) {
      for (const [k, v] of this.sources) if (v.at(-1)! <= now - 60000) this.sources.delete(k)
      this.rateSweep = now + 60000
    }
    const key = peer.source + '|' + event
    const hits = this.sources.get(key) ?? []
    this.sources.set(key, hits)
    limit(
      hits,
      event === 'room:create' ? this.limits.create : event === 'room:join' ? this.limits.join : 90,
      now,
      60000,
    )
  }
  private close(r: Room) {
    if (r.timer) this.clock.clear(r.timer)
    this.rooms.delete(r.roomCode)
    for (const m of r.members.values())
      if (m.peer) {
        this.bindings.delete(m.peer)
        m.peer.send('room:closed', errors.ROOM_CLOSED)
      }
    r.members.clear()
  }
  dispose() {
    for (const r of this.rooms.values()) this.close(r)
    this.sources.clear()
  }
  // One alarm per room. Superseded callbacks cannot act on a new turn or match.
  private schedule(r: Room) {
    if (r.timer) this.clock.clear(r.timer)
    const g = r.game
    const at = Math.min(
      ttl(r),
      hostDue(r),
      r.pausedAt !== null ? Infinity : (g?.deadline ?? g?.nextRoundAt ?? Infinity),
    )
    if (!Number.isFinite(at)) {
      r.timer = undefined
      return
    }
    const version = r.revision
    r.timer = this.clock.set(
      () => {
        if (this.rooms.get(r.roomCode) !== r || r.revision !== version) return
        if (this.sync(r, this.clock.now()) && version === r.revision) this.schedule(r)
      },
      Math.max(0, at - this.clock.now()),
    )
  }
  private commit(r: Room, now: number) {
    r.revision++
    for (const { p, peer } of r.members.values()) peer?.send('room:snapshot', project(r, p.id, now))
    this.schedule(r)
  }
  private sync(r: Room, now: number) {
    if (now >= ttl(r)) {
      this.close(r)
      return false
    }
    if (hostDue(r) <= now) {
      elect(r)
      this.commit(r, now)
    }
    if (expire(r, now, randomInt)) this.commit(r, now)
    return true
  }
  private enter(
    peer: Peer,
    c: Extract<Command, { event: 'room:create' | 'room:join' | 'room:resume' }>,
    now: number,
  ): Ack {
    this.throttle(peer, c.event, now)
    let r: Room
    if (c.event === 'room:create') {
      let roomCode: string
      do {
        roomCode = String(randomInt(1000000)).padStart(6, '0')
      } while (this.rooms.has(roomCode))
      r = {
        roomCode,
        hostId: '',
        settings: c.settings,
        phase: 'LOBBY',
        players: [],
        members: new Map(),
        game: null,
        revision: 0,
        lobbyVersion: 0,
        pausedAt: null,
        lastActivity: now,
      }
      this.rooms.set(roomCode, r)
    } else {
      const room = this.rooms.get(c.roomCode)
      check(room && this.sync(room, now), 'ROOM_NOT_FOUND')
      r = room
    }
    let member: Member
    let token: string | undefined
    if (c.event === 'room:resume') {
      const hash = digest(c.resumeToken)
      const found = Array.from(r.members.values()).find((m) => m.digest === hash)
      check(found, 'INVALID_SESSION')
      member = found
      if (member.peer) {
        this.displaced.add(member.peer)
        this.bindings.delete(member.peer)
        member.peer.send('session:replaced')
      }
    } else {
      check(r.phase === 'LOBBY', 'ROOM_IN_PROGRESS')
      check(r.players.length < r.settings.capacity, 'ROOM_FULL')
      const p = createPlayer(randomUUID(), c.nickname, c.avatarId)
      if (!r.hostId) {
        r.hostId = p.id
        p.ready = true
      }
      token = randomBytes(32).toString('hex')
      member = { room: r, p, digest: digest(token), cache: new Map(), hits: [] }
      r.players.push(p)
      r.members.set(p.id, member)
    }
    const p = member.p
    member.peer = peer
    p.offlineSince = null
    this.bindings.set(peer, member)
    this.leaves.delete(peer)
    presence(r, now)
    if (hostDue(r) <= now) elect(r)
    r.lastActivity = now
    this.commit(r, now)
    const ack: Ack = { ok: true, revision: r.revision, data: { snapshot: project(r, p.id, now) } }
    if (token && c.event !== 'room:resume') {
      ack.data.session = { roomCode: r.roomCode, playerId: p.id, resumeToken: token }
      member.cache.set(c.actionId, { signature: JSON.stringify(c), ack })
    }
    return ack
  }
  disconnect(peer: Peer) {
    const m = this.bindings.get(peer)
    if (!m) return
    const r = m.room,
      now = this.clock.now()
    if (!this.sync(r, now)) return
    this.bindings.delete(peer)
    m.peer = undefined
    m.p.offlineSince = now
    presence(r, now)
    this.commit(r, now)
  }
  private remove(r: Room, m: Member, now: number) {
    if (m.peer) this.bindings.delete(m.peer)
    r.members.delete(m.p.id)
    if (!r.members.size) {
      this.close(r)
      return
    }
    if (r.phase === 'LOBBY') r.players = r.players.filter((p) => p !== m.p)
    else leaveMatch(r, m.p, now)
    if (m.p.id === r.hostId) elect(r)
    presence(r, now)
  }
  private change(r: Room, m: Member, c: Command, now: number) {
    const p = m.p
    if (c.event === 'room:leave') return this.remove(r, m, now)
    if (c.event !== 'room:get' && 'roundIndex' in c) return play(r, p, c, now, randomInt)
    if (c.event !== 'room:avatar' && c.event !== 'room:ready') check(r.hostId === p.id, 'NOT_HOST')
    if (c.event === 'game:returnLobby') {
      check(c.matchId === r.game?.matchId, 'STALE_ACTION')
      check(r.phase === 'ABORTED' || r.phase === 'MATCH_RESULT', 'INVALID_PHASE')
      r.phase = 'LOBBY'
      r.lobbyVersion++
      r.game = null
      r.players = r.players.filter(present)
      for (const a of r.players)
        Object.assign(a, freshRound(), { score: 0, correctRounds: 0, ready: a.id === r.hostId })
      return
    }
    check(r.phase === 'LOBBY', 'INVALID_PHASE')
    if (c.event === 'room:ready' || c.event === 'game:start')
      check(c.lobbyVersion === r.lobbyVersion, 'STALE_ACTION')
    switch (c.event) {
      case 'room:ready':
        check(p.id !== r.hostId, 'INVALID_PHASE')
        p.ready = c.ready
        break
      case 'room:avatar':
        p.avatarId = c.avatarId
        break
      case 'room:settings':
        check(c.settings.capacity >= r.players.length, 'INVALID_PAYLOAD')
        if (JSON.stringify(r.settings) !== JSON.stringify(c.settings)) {
          r.settings = c.settings
          r.lobbyVersion++
          for (const a of r.players) a.ready = a.id === r.hostId
        }
        break
      case 'room:removeOffline': {
        const target = r.members.get(c.targetPlayerId)
        check(target && !target.peer && target !== m, 'INVALID_PAYLOAD')
        this.remove(r, target, now)
        break
      }
      case 'game:start':
        start(r, randomUUID(), now, randomInt)
        break
      default:
        throw new Rejection('INVALID_PHASE')
    }
  }
  handle(peer: Peer, event: EventName, raw: unknown): Ack {
    try {
      const now = this.clock.now()
      const c = parse(event, raw)
      const m = this.bindings.get(peer)
      if (!m) {
        if (c.event === 'room:resume') check(!this.displaced.has(peer), 'INVALID_SESSION')
        if (c.event === 'room:create' || c.event === 'room:join' || c.event === 'room:resume')
          return this.enter(peer, c, now)
        if (c.event === 'room:leave' && this.leaves.get(peer)?.id === c.actionId)
          return { ok: true, revision: this.leaves.get(peer)!.revision, data: {} }
        throw new Rejection('NOT_AUTHENTICATED')
      }
      const r = m.room
      check(this.sync(r, now), 'ROOM_CLOSED')
      limit(m.hits, this.limits.actions, now, 1000)
      if (c.event === 'room:get')
        return { ok: true, revision: r.revision, data: { snapshot: project(r, m.p.id, now) } }
      check(c.event !== 'room:resume', 'INVALID_PHASE')
      const signature = JSON.stringify(c),
        old = m.cache.get(c.actionId)
      if (old) {
        check(old.signature === signature, 'DUPLICATE_ACTION')
        return old.ack
      }
      let ack: Ack
      try {
        check(c.event !== 'room:create' && c.event !== 'room:join', 'INVALID_PHASE')
        this.change(r, m, c, now)
        if (c.event === 'room:leave')
          this.leaves.set(peer, { id: c.actionId, revision: r.revision + Number(r.members.size > 0) })
        r.lastActivity = now
        if (r.members.size) this.commit(r, now)
        ack = { ok: true, revision: r.revision, data: {} }
      } catch (e) {
        ack = failure(e)
      }
      m.cache.set(c.actionId, { signature, ack })
      if (m.cache.size > 256) m.cache.delete(m.cache.keys().next().value!)
      return ack
    } catch (e) {
      return failure(e)
    }
  }
}
