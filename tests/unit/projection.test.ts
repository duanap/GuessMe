import { it, expect } from 'vitest'
import { createPlayer, start, reviewVote } from '../../server/src/game/rules.js'
import { project, type RoomState } from '../../server/src/game/projection.js'
import { defaults, parse } from '../../shared/src/protocol.js'
it('whitelists public and private fields on every projection', () => {
  const t: RoomState = {
    roomCode: '012345',
    revision: 2,
    players: ['a', 'b', 'c'].map((id) => ({ ...createPlayer(id, id, 'avatar-01'), ready: true })),
    settings: defaults,
    hostId: 'a',
    phase: 'LOBBY',
    pausedAt: null,
    game: null,
  }
  expect(project(t, 'b', 0).game).toBeNull()
  start(t, 'match', 0, () => 0)
  const [a, b] = t.players,
    g = t.game!
  a.identity = 'secret-marker'
  a.excluded.add('private-a')
  Object.assign(t, { token: 'marker', seed: 'marker' })
  Object.assign(b, { hash: 'marker' })
  g.stage = 'VOTE'
  g.question = { mode: 'VOICE', id: 'q', eligible: 2, votes: new Map([['b', 'YES']]) }
  const s = project(t, 'a', 1)
  expect(JSON.stringify(s)).not.toMatch(/marker|YES|votes|history"|offlineSince/)
  expect(s.game?.myExcludedIds).toEqual(['private-a'])
  expect(s.players[0].identityCardId).toBeNull()
  expect(project(t, 'b', 1).game?.question?.myVote).toBe('YES')
  reviewVote(t, true)
  expect(project(t, 'a', 2).game?.myQuestionHistory.length).toBe(1)
  expect(project(t, 'b', 2).game?.myQuestionHistory).toEqual([])
  expect(project(t, 'b', 2).game?.myExcludedIds).toEqual([])
  expect(() => project(t, 'x', 2)).toThrow()
})
it('accepts Unicode by code point and rejects spoofing and malformed inputs', () => {
  const payload = {
    actionId: 'id',
    roomCode: '000001',
    nickname: ' 😸 '.trim().repeat(16),
    avatarId: 'avatar-01',
  }
  expect(parse('room:join', payload)).toMatchObject(payload)
  for (const bad of [
    { nickname: ' ' },
    { nickname: 'a'.repeat(17) },
    { roomCode: '00001' },
    { roomCode: 123456 },
    { avatarId: '../x' },
    { playerId: 'b' },
    { score: 999 },
    { identity: 'cat' },
  ])
    expect(() => parse('room:join', { ...payload, ...bad })).toThrow()
  const ask = {
    actionId: '1',
    matchId: 'm',
    roundIndex: 1,
    turnId: 't',
    mode: 'TEXT',
    text: '🐈'.repeat(120),
  }
  expect(parse('game:ask', ask)).toMatchObject(ask)
  for (const bad of [{ text: ask.text + '?' }, { text: ' ' }, { mode: 'VOICE' }])
    expect(() => parse('game:ask', { ...ask, ...bad })).toThrow()
})
