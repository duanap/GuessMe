import { it, expect } from 'vitest'
import { project } from '../../server/src/game/projection.js'
import vectors from '../rule-cases.json'
import { settingsSchema, parse, type Settings, type EventName } from '../../shared/src/protocol.js'
import {
  createPlayer,
  start,
  tally,
  rank,
  points,
  play,
  expire,
  presence,
  leaveMatch,
  type Table,
  type Play,
} from '../../server/src/game/rules.js'
const zero = () => 0
function setup(n = 4, rounds: Settings['rounds'] = 1) {
  const t: Table = {
    settings: { capacity: n, rounds, turnSeconds: 30 },
    phase: 'LOBBY',
    hostId: '0',
    game: null,
    pausedAt: null,
    players: Array.from({ length: n }, (_, i) => ({
      ...createPlayer(String(i), '同名', 'avatar-01'),
      ready: true,
    })),
  }
  start(t, 'm', 0, zero)
  const g = t.game!
  function act(event: EventName, i = t.players.indexOf(g.current!), extra = {}, now = 0) {
    const cmd: Record<string, unknown> = { matchId: 'm', roundIndex: g.roundIndex, actionId: 'a' }
    if (!['game:setExcluded', 'game:restoreAll', 'game:nextRound'].includes(event)) cmd.turnId = g.turnId
    if (['game:vote', 'game:closeVote'].includes(event)) cmd.questionId = g.question?.id
    play(t, t.players[i], parse(event, { ...cmd, ...extra }) as Play, now, zero)
  }
  return { t, g, act, p: t.players }
}
it.each(vectors.score)('score $turn $correct', (v) => expect(points(v.turn, v.correct)).toBe(v.expected))
it.each(vectors.votes)('vote $votes', (v) =>
  expect(tally(v.votes as ('YES' | 'NO' | 'UNSURE')[]).result).toBe(v.expected),
)
it.each(vectors.rankings)('rank $players', (v) => {
  for (const p of v.players) expect(rank(v.players, p)).toBe(Reflect.get(v.expectedRanks, p.id))
})
it('validates all settings vectors', () => {
  for (const value of vectors.settings.valid) expect(settingsSchema.safeParse(value).success).toBe(true)
  for (const value of vectors.settings.invalid) expect(settingsSchema.safeParse(value).success).toBe(false)
})
it.each([2, 4, 8])('plays five rounds with %i, repeated identities and rotation', (n) => {
  const { t, g, act, p } = setup(n, 5)
  for (let r = 1; r <= 5; r++) {
    expect(new Set(g.cards).size).toBe(24)
    expect(g.current).toBe(p[(r - 1) % n])
    expect(g.lastGuess).toBeUndefined()
    for (const a of p) {
      expect(a.identity).toBe(g.cards[0])
      expect(a.history).toHaveLength(0)
      expect(a.excluded.size).toBe(0)
    }
    for (let i = 0; i < n; i++) act('game:guess', undefined, { cardId: g.cards[0] })
    expect(p.every((a) => a.score === 200 * r)).toBe(true)
    if (r < 5) {
      expect(t.phase).toBe('ROUND_RESULT')
      expect(expire(t, 7999, zero)).toBe(false)
      if (r % 2) expire(t, 8000, zero)
      else act('game:nextRound', 0)
    }
  }
  expect(t.phase).toBe('MATCH_RESULT')
})
it('counts only last votes and allows a finished player to answer; closes once', () => {
  const { g, act, p } = setup()
  act('game:guess', 0, { cardId: g.cards[1] })
  expect(p[0].status).toBe('WRONG')
  act('game:ask', 1, { mode: 'TEXT', text: '会飞吗' })
  expect(() => act('game:ask', 1, { mode: 'VOICE' })).toThrow()
  expect(() => act('game:vote', 1, { vote: 'YES' })).toThrow()
  expect(() => act('game:guess', 1, { cardId: g.cards[0] })).toThrow()
  for (const [i, vote] of ['NO', 'YES', 'NO', 'UNSURE'].entries()) act('game:vote', i === 1 ? 0 : i, { vote })
  expect(g.stage).toBe('THINK')
  expect(g.deadline).toBe(30000)
  expect(p[1].history).toMatchObject([
    { text: '会飞吗', result: 'UNSURE', counts: { YES: 1, NO: 1, UNSURE: 1 } },
  ])
  expect(() => act('game:vote', 0, { vote: 'NO' })).toThrow()
  act('game:guess', 1, { cardId: g.cards[0] })
  expect(p[1].score).toBe(200)
})
it.each(['game:closeVote', 'game:pass', 'game:abandon', 'timeout'] as const)('closes vote on %s', (e) => {
  const { act, t, p } = setup()
  act('game:ask', 0, { mode: 'VOICE' })
  act('game:vote', 1, { vote: 'NO' })
  if (e === 'timeout') expire(t, 30000, zero)
  else act(e)
  expect(p[0].history).toMatchObject([{ text: '语音提问', result: 'NO' }])
})
it('handles no voters, all excluded, restore, six turns, exhaustion', () => {
  const { act, g, p, t } = setup(2)
  p[1].offlineSince = 0
  presence(t, 0)
  act('game:ask', 0, { mode: 'VOICE' })
  expect(g.question?.result).toBe('UNSURE')
  p[1].offlineSince = null
  presence(t, 1)
  for (let i = 0; i < 10; i++) act('game:pass')
  for (const cardId of g.cards) act('game:setExcluded', 1, { cardId, excluded: true })
  expect(p[1].excluded.size).toBe(24)
  act('game:restoreAll', 1)
  expect(p[1].excluded.size).toBe(0)
  act('game:pass')
  expect(p[0].status).toBe('EXHAUSTED')
  for (const cardId of g.cards) act('game:setExcluded', 1, { cardId, excluded: true })
  act('game:guess', 1, { cardId: g.cards[0] })
  expect(p[1].score).toBe(100)
})
it('skips departed seats, no double credit', () => {
  const { act, t, p, g } = setup(4, 3)
  act('game:guess', 0, { cardId: g.cards[0] })
  leaveMatch(t, p[0], 1)
  leaveMatch(t, p[1], 2)
  expect(p[0].score).toBe(200)
  expect(g.current).toBe(p[2])
  act('game:abandon')
  act('game:abandon')
  expire(t, 8000, zero)
  expect(g.current).toBe(p[2])
  expect(p[0].identity).toBeNull()
})

it('a live timeout or action breaks the chain of offline timeouts', () => {
  const { p, t, g, act } = setup(2)
  p[0].offlineSince = 1
  presence(t, 1)
  expire(t, 30000, zero)
  expect(p[0].missed).toBe(1)
  p[0].offlineSince = null
  presence(t, 31000)
  expire(t, 60000, zero)
  expire(t, 90000, zero)
  expect(p[0].missed).toBe(0)
  p[0].offlineSince = 90001
  presence(t, 90001)
  expire(t, 120000, zero)
  expire(t, 150000, zero)
  expect(p[0].missed).toBe(1)
  p[0].offlineSince = null
  presence(t, 150001)
  act('game:setExcluded', 0, { cardId: g.cards[0], excluded: true }, 150002)
  expect(p[0].missed).toBe(0)
})
it('pauses between rounds with exactly the time left on the intermission', () => {
  const { act, t, p, g } = setup(2, 3)
  act('game:abandon')
  act('game:abandon')
  for (const a of p) a.offlineSince = 3500
  presence(t, 3500)
  expect(expire(t, 8000, zero)).toBe(false)
  p[1].offlineSince = null
  presence(t, 20000)
  expect(g.nextRoundAt).toBe(24500)
  expire(t, 24500, zero)
  expect(g.roundIndex).toBe(2)
})
it('disconnected votes count, a permanent departure can close collection', () => {
  const { act, t, p, g } = setup(4)
  act('game:ask', 0, { mode: 'VOICE' })
  act('game:vote', 1, { vote: 'YES' })
  p[1].offlineSince = 1
  presence(t, 1)
  act('game:vote', 2, { vote: 'UNSURE' })
  leaveMatch(t, p[3], 2)
  expect(g.question?.result).toBe('YES')
  expect(p[0].history).toHaveLength(1)
})

it.each([1, 2, 3, 4, 5, 6])('scores exactly once on personal turn %i', (index) => {
  const { g, act, p } = setup(2)
  for (let i = 1; i < index; i++) {
    act('game:pass')
    act('game:pass')
  }
  act('game:guess', 0, { cardId: g.cards[0] })
  expect(p[0].score).toBe(220 - index * 20)
  act('game:ask', 1, { mode: 'VOICE' })
  act('game:vote', 0, { vote: 'YES' })
  expect(g.question?.result).toBe('YES')
  expect(() => act('game:guess', 0, { cardId: g.cards[0] })).toThrow()
  act('game:abandon')
  expect(p[0].score).toBe(220 - index * 20)
})
it('does not award a new championship when the winner closes the settled table', () => {
  const { t, g, p, act } = setup(3)
  leaveMatch(t, p[2], 0)
  act('game:guess', 0, { cardId: g.cards[0] })
  act('game:abandon')
  const read = () => project({ ...t, revision: 1, roomCode: '000001' }, p[1].id, 0).players.map((a) => a.rank)
  expect(read()).toEqual([1, 2, null])
  leaveMatch(t, p[0], 0)
  expect(read()).toEqual([1, 2, null])
})
