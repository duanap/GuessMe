import {
  check,
  type Command,
  type Settings,
  type Status,
  type Phase,
  type Stage,
  type History,
  type Vote,
  type Counts,
  type Guess,
} from '../../../shared/src/protocol.js'
import animals from '../../../content/animals.json' with { type: 'json' }

export type RandomSource = (exclusiveMax: number) => number
export interface Player {
  id: string
  nickname: string
  avatarId: string
  ready: boolean
  offlineSince: number | null
  score: number
  correctRounds: number
  status: Status
  points: number
  turnCount: number
  missed: number
  identity: string | null
  guessed: string | null
  excluded: Set<string>
  history: History[]
}
export function freshRound() {
  return {
    status: 'ACTIVE' as Status,
    points: 0,
    turnCount: 0,
    missed: 0,
    identity: null as string | null,
    guessed: null as string | null,
    excluded: new Set<string>(),
    history: [] as History[],
  }
}
export function createPlayer(id: string, nickname: string, avatarId: string): Player {
  return {
    id,
    nickname,
    avatarId,
    ready: false,
    offlineSince: null,
    score: 0,
    correctRounds: 0,
    ...freshRound(),
  }
}
export interface Game {
  matchId: string
  roundIndex: number
  finalRanks?: Map<string, number>
  first: number
  seq: number
  cards: string[]
  current: Player | null
  turnId: string | null
  stage: Stage | null
  deadline: number | null
  nextRoundAt: number | null
  lastGuess?: Guess
  question: null | {
    id: string
    mode: 'VOICE' | 'TEXT'
    text?: string
    votes: Map<string, Vote>
    result?: Vote
    counts?: Counts
    eligible: number
  }
}
export interface Table {
  settings: Settings
  hostId: string
  phase: Phase
  players: Player[]
  game: Game | null
  pausedAt: number | null
}
export const points = (turn: number, correct: boolean) => (correct ? 100 + 20 * (6 - turn) : 0)
export function tally(votes: Iterable<Vote>) {
  const counts: Counts = { YES: 0, NO: 0, UNSURE: 0 }
  for (const v of votes) counts[v]++
  const result: Vote = counts.YES === counts.NO ? 'UNSURE' : counts.YES > counts.NO ? 'YES' : 'NO'
  return { result, counts }
}
type Score = Pick<Player, 'score' | 'correctRounds'>
export function rank(players: Score[], p: Score) {
  return (
    1 +
    players.filter(
      (other) => other.score > p.score || (other.score === p.score && other.correctRounds > p.correctRounds),
    ).length
  )
}
export const present = (p: Player) => p.status !== 'LEFT'
export const online = (p: Player) => present(p) && p.offlineSince === null
function next(t: Table, after: number) {
  for (let n = 1; n <= t.players.length; n++) {
    const i = (after + n) % t.players.length
    if (t.players[i].status === 'ACTIVE') return i
  }
  return -1
}
function begin(t: Table, index: number, now: number) {
  const g = t.game!,
    p = t.players[index]
  p.turnCount++
  g.turnId = [g.matchId, g.roundIndex, ++g.seq].join(':')
  g.current = p
  g.stage = 'ASK'
  g.question = null
  g.deadline =
    t.settings.turnSeconds === null ? (online(p) ? null : now + 45000) : now + t.settings.turnSeconds * 1000
}
function deal(t: Table, now: number, random: RandomSource) {
  const g = t.game!
  t.phase = 'PLAYING'
  g.roundIndex++
  g.nextRoundAt = null
  g.lastGuess = undefined
  const deck = animals.cards.map((c) => c.id)
  g.cards = Array.from({ length: 24 }, () => deck.splice(random(deck.length), 1)[0])
  for (const p of t.players) {
    const left = !present(p)
    Object.assign(p, freshRound())
    if (left) p.status = 'LEFT'
    else p.identity = g.cards[random(24)]
  }
  g.first = g.roundIndex === 1 ? random(t.players.length) : next(t, g.first)
  begin(t, g.first, now)
}
export function start(t: Table, id: string, now: number, random: RandomSource) {
  check(t.phase === 'LOBBY', 'INVALID_PHASE')
  check(t.players.length >= 2 && t.players.every((p) => online(p) && p.ready), 'NOT_READY')
  t.game = {
    matchId: id,
    roundIndex: 0,
    first: 0,
    seq: 0,
    cards: [],
    current: null,
    stage: null,
    turnId: null,
    deadline: null,
    nextRoundAt: null,
    question: null,
  }
  deal(t, now, random)
}
export function reviewVote(t: Table, force = false) {
  const g = t.game
  if (g?.stage !== 'VOTE' || !g.question) return
  const q = g.question
  const voters = t.players.filter((p) => present(p) && p !== g.current)
  q.eligible = voters.length
  if (!force && voters.some((p) => online(p) && !q.votes.has(p.id))) return
  const { result, counts } = tally(q.votes.values())
  q.result = result
  q.counts = counts
  g.current!.history.push({ turnId: g.turnId!, text: q.text ?? '语音提问', result, counts })
  g.stage = 'THINK'
}
function clearTurn(g: Game) {
  g.stage = null
  g.turnId = null
  g.deadline = null
  g.current = null
  g.question = null
  g.nextRoundAt = null
}
function finish(t: Table, now: number) {
  const g = t.game!,
    p = g.current!
  reviewVote(t, true)
  if (p.status === 'ACTIVE' && p.turnCount >= 6) p.status = 'EXHAUSTED'
  const index = next(t, t.players.indexOf(p))
  clearTurn(g)
  if (index !== -1) return begin(t, index, now)
  if (g.roundIndex === t.settings.rounds) {
    const finishers = t.players.filter(present)
    g.finalRanks = new Map(finishers.map((a) => [a.id, rank(finishers, a)]))
    t.phase = 'MATCH_RESULT'
  } else {
    t.phase = 'ROUND_RESULT'
    g.nextRoundAt = now + 8000
  }
}
// All times are supplied by the room clock. A single deadline spans ASK / VOTE / THINK.
export function expire(t: Table, now: number, random: RandomSource) {
  const g = t.game
  if (!g || t.pausedAt !== null) return false
  if (g.nextRoundAt !== null && now >= g.nextRoundAt) {
    deal(t, now, random)
    return true
  }
  if (!g.current || g.deadline === null || now < g.deadline) return false
  const p = g.current
  p.missed = online(p) ? 0 : p.missed + 1
  if (p.missed >= 2) p.status = 'ABANDONED'
  finish(t, now)
  return true
}
export function presence(t: Table, now: number) {
  const g = t.game
  if (!t.players.some(online)) {
    t.pausedAt ??= now
    return
  }
  if (t.pausedAt !== null && g) {
    if (g.deadline !== null) g.deadline += now - t.pausedAt
    if (g.nextRoundAt !== null) g.nextRoundAt += now - t.pausedAt
  }
  t.pausedAt = null
  if (g?.current && t.settings.turnSeconds === null)
    g.deadline = online(g.current) ? null : (g.deadline ?? now + 45000)
  reviewVote(t)
}
export function leaveMatch(t: Table, p: Player, now: number) {
  const g = t.game!
  p.status = 'LEFT'
  if (t.phase !== 'PLAYING' && t.phase !== 'ROUND_RESULT') return
  if (g.stage === 'VOTE') g.question!.votes.delete(p.id)
  if (t.players.filter(present).length < 2) {
    reviewVote(t, true)
    clearTurn(g)
    t.phase = 'ABORTED'
  } else if (g.current === p) finish(t, now)
  else if (t.players.some(online)) reviewVote(t)
}
export type Play = Extract<Command, { roundIndex: number }>
export function play(t: Table, p: Player, c: Play, now: number, random: RandomSource) {
  const g = t.game
  check(g && c.matchId === g.matchId && c.roundIndex === g.roundIndex, 'STALE_ACTION')
  check(t.pausedAt === null && online(p), 'INVALID_PHASE')
  if (c.event === 'game:nextRound') {
    check(p.id === t.hostId, 'NOT_HOST')
    check(t.phase === 'ROUND_RESULT', 'INVALID_PHASE')
    return deal(t, now, random)
  }
  if ('turnId' in c) check(g.turnId === c.turnId && (g.deadline === null || now < g.deadline), 'STALE_ACTION')
  check(t.phase === 'PLAYING', 'INVALID_PHASE')
  if ('questionId' in c) check(c.questionId === g.question?.id, 'STALE_ACTION')
  if (c.event === 'game:vote') {
    check(g.stage === 'VOTE' && g.question && p !== g.current, 'INVALID_PHASE')
    g.question.votes.set(p.id, c.vote)
    p.missed = 0
    return reviewVote(t)
  }
  check(p.status === 'ACTIVE', 'ALREADY_FINISHED')
  if ('cardId' in c) check(g.cards.includes(c.cardId), 'INVALID_CARD')
  if (c.event === 'game:setExcluded' || c.event === 'game:restoreAll') {
    if (c.event === 'game:restoreAll') p.excluded.clear()
    else if (c.excluded) p.excluded.add(c.cardId)
    else p.excluded.delete(c.cardId)
    p.missed = 0
    return
  }
  check(p === g.current, 'NOT_YOUR_TURN')
  switch (c.event) {
    case 'game:ask':
      check(g.stage === 'ASK', 'INVALID_PHASE')
      g.question = {
        id: g.turnId + ':q',
        mode: c.mode,
        text: c.mode === 'TEXT' ? c.text : undefined,
        votes: new Map(),
        eligible: 0,
      }
      g.stage = 'VOTE'
      p.missed = 0
      return reviewVote(t)
    case 'game:closeVote':
      check(g.stage === 'VOTE', 'INVALID_PHASE')
      p.missed = 0
      return reviewVote(t, true)
    case 'game:guess': {
      check(g.stage === 'ASK' || g.stage === 'THINK', 'INVALID_PHASE')
      const correct = c.cardId === p.identity
      p.status = correct ? 'CORRECT' : 'WRONG'
      p.guessed = c.cardId
      p.points = points(p.turnCount, correct)
      p.score += p.points
      if (correct) p.correctRounds++
      g.lastGuess = {
        playerId: p.id,
        guessedCardId: c.cardId,
        actualCardId: p.identity!,
        correct,
        points: p.points,
        eventId: g.turnId!,
      }
      break
    }
    case 'game:abandon':
      p.status = 'ABANDONED'
      break
    case 'game:pass':
      break
  }
  p.missed = 0
  finish(t, now)
}
