import type { Snapshot, PlayerView, GameView } from '../../../shared/src/protocol.js'
import { check } from '../../../shared/src/protocol.js'
import { online, present, type Table } from './rules.js'
export type RoomState = Table & { roomCode: string; revision: number; lobbyVersion?: number }
export function project(t: RoomState, selfId: string, serverNow: number): Snapshot {
  const self = t.players.find((p) => p.id === selfId && present(p))
  check(self, 'INVALID_SESSION')
  const g = t.game,
    q = g?.question
  const players = t.players.map((p, i): PlayerView => ({
    id: p.id,
    seat: i + 1,
    nickname: p.nickname,
    avatarId: p.avatarId,
    ready: p.ready,
    online: online(p),
    status: p.status,
    score: p.score,
    points: p.points,
    correctRounds: p.correctRounds,
    turnCount: p.turnCount,
    identityCardId: !g || (self === p && p.status === 'ACTIVE') ? null : p.identity,
    guessedCardId: p.guessed,
    rank: t.phase === 'MATCH_RESULT' ? (g?.finalRanks?.get(p.id) ?? null) : null,
  }))
  const game: GameView | null = g
    ? {
        matchId: g.matchId,
        roundIndex: g.roundIndex,
        totalRounds: t.settings.rounds,
        candidateIds: [...g.cards],
        currentPlayerId: g.current?.id ?? null,
        turnId: g.turnId,
        stage: g.stage,
        deadline: g.deadline,
        paused: t.pausedAt !== null,
        offlineProtection: t.settings.turnSeconds === null && g.deadline !== null,
        nextRoundAt: g.nextRoundAt,
        question:
          q && g.current
            ? {
                questionId: q.id,
                askerId: g.current.id,
                mode: q.mode,
                text: q.text,
                result: q.result,
                counts: q.counts ? { ...q.counts } : undefined,
                responded: q.votes.size,
                eligible: q.eligible,
                myVote: q.votes.get(selfId),
              }
            : null,
        myExcludedIds: [...self.excluded],
        myQuestionHistory: self.history.map((h) => ({
          turnId: h.turnId,
          text: h.text,
          result: h.result,
          counts: { ...h.counts },
        })),
        lastGuess: g.lastGuess
          ? {
              playerId: g.lastGuess.playerId,
              guessedCardId: g.lastGuess.guessedCardId,
              actualCardId: g.lastGuess.actualCardId,
              correct: g.lastGuess.correct,
              points: g.lastGuess.points,
              eventId: g.lastGuess.eventId,
            }
          : undefined,
      }
    : null
  return {
    roomCode: t.roomCode,
    revision: t.revision,
    lobbyVersion: t.lobbyVersion ?? 0,
    serverNow,
    phase: t.phase,
    selfId,
    hostId: t.hostId,
    settings: {
      capacity: t.settings.capacity,
      rounds: t.settings.rounds,
      turnSeconds: t.settings.turnSeconds,
    },
    players,
    game,
  }
}
