import { z } from 'zod'
export const settingsSchema = z.strictObject({
  capacity: z.int().min(2).max(8),
  rounds: z.union([z.literal(1), z.literal(3), z.literal(5)]),
  turnSeconds: z.union([z.literal(30), z.literal(45), z.literal(60), z.null()]),
})
export type Settings = z.infer<typeof settingsSchema>
import { errors } from './messages.js'
export { errors, defaults } from './messages.js'
export type ErrorCode = keyof typeof errors
export class Rejection extends Error {
  constructor(public code: ErrorCode) {
    super(code)
  }
}
export function check(condition: unknown, code: ErrorCode): asserts condition {
  if (!condition) throw new Rejection(code)
}
const id = z.string().min(1).max(100)
const line = (n: number) =>
  z
    .string()
    .trim()
    .refine((s) => s.length > 0 && Array.from(s).length <= n && !/[\p{Cc}\p{Cs}]/u.test(s))
const roomCode = z.string().regex(/^[0-9]{6}$/)
const avatarId = z.string().regex(/^avatar-0[1-8]$/)
const person = { nickname: line(16), avatarId }
const action = { actionId: id }
const lobby = { ...action, lobbyVersion: z.int().nonnegative().default(0) }
const match = { ...action, matchId: id, roundIndex: z.int().min(1).max(5) }
const turn = { ...match, turnId: id }
const vote = z.enum(['YES', 'NO', 'UNSURE'])
export type Vote = z.infer<typeof vote>
export const schemas = {
  'room:create': z.strictObject({ ...action, ...person, settings: settingsSchema }),
  'room:join': z.strictObject({ ...action, ...person, roomCode }),
  'room:resume': z.strictObject({ roomCode, resumeToken: z.string().regex(/^[0-9a-f]{64}$/) }),
  'room:get': z.strictObject({}),
  'room:settings': z.strictObject({ ...action, settings: settingsSchema }),
  'room:ready': z.strictObject({ ...lobby, ready: z.boolean() }),
  'room:avatar': z.strictObject({ ...action, avatarId }),
  'room:removeOffline': z.strictObject({ ...action, targetPlayerId: id }),
  'room:leave': z.strictObject(action),
  'game:start': z.strictObject(lobby),
  'game:ask': z.discriminatedUnion('mode', [
    z.strictObject({ ...turn, mode: z.literal('VOICE') }),
    z.strictObject({ ...turn, mode: z.literal('TEXT'), text: line(120) }),
  ]),
  'game:vote': z.strictObject({ ...turn, questionId: id, vote }),
  'game:closeVote': z.strictObject({ ...turn, questionId: id }),
  'game:setExcluded': z.strictObject({ ...match, cardId: id, excluded: z.boolean() }),
  'game:restoreAll': z.strictObject(match),
  'game:guess': z.strictObject({ ...turn, cardId: id }),
  'game:pass': z.strictObject(turn),
  'game:abandon': z.strictObject(turn),
  'game:nextRound': z.strictObject(match),
  'game:returnLobby': z.strictObject({ ...action, matchId: id }),
}
export type EventName = keyof typeof schemas
export type Payload<E extends EventName> = z.infer<(typeof schemas)[E]>
export type Command = { [E in EventName]: Payload<E> & { event: E } }[EventName]
export function parse(event: EventName, raw: unknown): Command {
  const parsed = schemas[event].safeParse(raw)
  check(parsed.success, 'INVALID_PAYLOAD')
  return { ...parsed.data, event } as Command
}
export type Phase = 'LOBBY' | 'PLAYING' | 'ROUND_RESULT' | 'MATCH_RESULT' | 'ABORTED'
export type Status = 'ACTIVE' | 'CORRECT' | 'WRONG' | 'ABANDONED' | 'EXHAUSTED' | 'LEFT'
export type Stage = 'ASK' | 'VOTE' | 'THINK'
export type Counts = Record<Vote, number>
export interface History {
  turnId: string
  text: string
  result: Vote
  counts: Counts
}
export interface Guess {
  playerId: string
  guessedCardId: string
  actualCardId: string
  correct: boolean
  points: number
  eventId: string
}
export interface PlayerView {
  id: string
  seat: number
  nickname: string
  avatarId: string
  online: boolean
  ready: boolean
  score: number
  status: Status
  turnCount: number
  correctRounds: number
  identityCardId: string | null
  points: number
  guessedCardId: string | null
  rank: number | null
}
export interface GameView {
  matchId: string
  roundIndex: number
  totalRounds: number
  candidateIds: string[]
  currentPlayerId: string | null
  turnId: string | null
  stage: Stage | null
  deadline: number | null
  paused: boolean
  offlineProtection: boolean
  nextRoundAt: number | null
  question: null | {
    questionId: string
    askerId: string
    mode: 'VOICE' | 'TEXT'
    text?: string
    result?: Vote
    counts?: Counts
    responded: number
    eligible: number
    myVote?: Vote
  }
  myExcludedIds: string[]
  myQuestionHistory: History[]
  lastGuess?: Guess
}
export interface Snapshot {
  lobbyVersion: number
  roomCode: string
  revision: number
  serverNow: number
  phase: Phase
  selfId: string
  hostId: string
  settings: Settings
  players: PlayerView[]
  game: GameView | null
}
export interface Session {
  roomCode: string
  playerId: string
  resumeToken: string
}
export type Ack =
  | { ok: true; revision: number; data: { snapshot?: Snapshot; session?: Session } }
  | { ok: false; code: ErrorCode; message: string }
