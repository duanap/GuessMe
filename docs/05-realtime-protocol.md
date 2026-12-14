# 实时联机协议 V1（Socket.IO）

## 连接及消息约定

所有操作由socket绑定身份授权（create/join/resume之前除外）；服务端以当前会话而非请求里自报玩家作为执行者。客户端每个可重试动作生成唯一 `actionId`，服务端按会话+actionId 做有限缓存（仅在房间有效期内、最近256条；拒绝同ID不同payload）。即使缓存淘汰，状态机仍能阻止重复猜测、投票结算和开局。非修改查询不需actionId。参数字段可按实际代码收敛，但下面业务语义必须落地。

```ts
type Ack<T> = { ok: true; data: T; revision: number } |
  { ok: false; code: ErrorCode; message: string; revision?: number }
type MatchRef = { matchId: string; roundIndex: number }
type TurnRef = MatchRef & { turnId: string }
type Vote = 'YES' | 'NO' | 'UNSURE'
type Settings = { capacity: number; rounds: 1|3|5; turnSeconds: 30|45|60|null }
```

roomCode始终6位字符串；roundIndex 从1开始；座号稳定；时间Unix毫秒。`turnSeconds:null` 表示不限时。请求不包含权威 score/identity/actorId。成功/失败响应使用ACK，文字由前端统一映射；服务端更新后分别发送每位在线成员的完整专属 `room:snapshot`（小房间无需增量同步复杂化）。提交猜测后结果与新回合快照可在同一事件中返回，客户端按revision/事件ID去重。断线期间漏掉事件可依靠快照恢复。

| 客户端事件 | 请求（除 create/join/resume，均加 actionId） | 权限与条件 |
|---|---|---|
| room:create | nickname, avatarId, settings, actionId | 未绑定；返回 roomCode,playerId,resumeToken,snapshot |
| room:join | roomCode,nickname,avatarId,actionId | 未绑定；仅LOBBY、有空位 |
| room:resume | roomCode,resumeToken | 凭证有效，替换旧socket绑定，返回新快照 |
| room:get | 无 | 已绑定，获取专属快照 |
| room:settings | settings | 房主，LOBBY |
| room:ready | lobbyVersion, ready:boolean | 非房主，LOBBY，设定目标值 |
| room:avatar | avatarId | LOBBY，本人 |
| room:removeOffline | targetPlayerId | 房主，LOBBY，仅离线非本人 |
| room:leave | 无 | 当前成员，永久退出/撤销凭证 |
| game:start | lobbyVersion | 房主，LOBBY，全部准备且在线，2～8人 |
| game:ask | TurnRef, mode:'VOICE' 或 'TEXT', text? | 当前玩家，ASK，文字模式必填 |
| game:vote | TurnRef,questionId,vote | 有资格非当前玩家，VOTE |
| game:closeVote | TurnRef,questionId | 当前玩家，VOTE；结算已有票 |
| game:setExcluded | MatchRef,cardId,excluded:boolean | 本人ACTIVE；幂等目标状态，非本人回合可操作 |
| game:restoreAll | MatchRef | 本人ACTIVE |
| game:guess | TurnRef,cardId | 当前玩家，ASK/THINK，cardId属于候选 |
| game:pass | TurnRef | 当前玩家，ASK/VOTE/THINK |
| game:abandon | TurnRef | 当前玩家，ASK/VOTE/THINK |
| game:nextRound | MatchRef | 房主，ROUND_RESULT |
| game:returnLobby | matchId | 房主，MATCH_RESULT/ABORTED |

建议 ACK 成功后不在客户端先行扣分/推进回合。排除操作可乐观显示，但必须可回滚或被快照覆盖；猜测/投票/开局必须等待权威结果。

## 服务端快照

```ts
type PlayerView = {
 id: string; seat: number; nickname: string; avatarId: string;
 online: boolean; ready: boolean; score: number; status: PlayerStatus;
 turnCount: number; correctRounds: number;
 identityCardId: string | null; // 自己ACTIVE恒为null，其他玩家真实；大厅恒null
};
type Snapshot = {
  lobbyVersion: number; // 初始 0，修改设置或返回大厅递增。准备和开始须携带对应值，缺省按 0 处理。
 roomCode: string; revision: number; serverNow: number;
 phase: 'LOBBY'|'PLAYING'|'ROUND_RESULT'|'MATCH_RESULT'|'ABORTED';
 selfId: string; hostId: string; settings: Settings; players: PlayerView[];
 game: null | {
  matchId: string; roundIndex: number; totalRounds: number;
  candidateIds: string[]; currentPlayerId: string|null;
  turnId: string|null; stage: 'ASK'|'VOTE'|'THINK'|null;
  deadline: number|null; paused: boolean; offlineProtection: boolean;
  question: null | { questionId:string; askerId:string; mode:'VOICE'|'TEXT'; text?:string;
    result?:Vote; responded:number; eligible:number; myVote?:Vote };
  myExcludedIds: string[];
  myQuestionHistory: Array<{ turnId:string; text:string; result:Vote }>;
  lastGuess?: { playerId:string; guessedCardId:string; actualCardId:string; correct:boolean; points:number; eventId:string };
  roundResult?: RoundResult;
  matchResult?: MatchResult;
  nextRoundAt?: number|null;
 };
};
```

`RoundResult/MatchResult`仅在对应阶段或已完成历史轮次提供，严禁包含当前仍ACTIVE玩家的真实身份；公开lastGuess只属于已结算玩家且清空跨轮旧事件。玩家本人的身份一旦本轮结束可显示。`myExcludedIds/myVote/myQuestionHistory`只属于当前会话。对当前轮其他人的历史问题不必存为公共可查日志；当前问题与最终回答全房可见。未知身份不使用 `undefined` 或真实ID加CSS；显式null，客户端渲染问号。候选静态JSON全员可获取并不等于身份泄露。大厅、返回大厅、轮切换等快照清理无关旧字段。无完整内部状态、token、随机种子、其他人的排除集合或个人投票记录。使用枚举和独立投影函数防止误广播。

服务端事件：`room:snapshot`（上述状态），`room:closed`（关闭原因），`session:replaced`（旧连接凭证失效）。其他视觉效果从权威结果推导，非必须增加事件。错误码：`INVALID_PAYLOAD`, `NOT_AUTHENTICATED`, `INVALID_SESSION`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `ROOM_IN_PROGRESS`, `NOT_HOST`, `NOT_READY`, `INVALID_PHASE`, `NOT_YOUR_TURN`, `STALE_ACTION`, `DUPLICATE_ACTION`, `INVALID_CARD`, `ALREADY_FINISHED`, `RATE_LIMITED`, `ROOM_CLOSED`, `INTERNAL_ERROR`。错误不返回隐私数据；客户端显示中文可恢复提示。

## 竞争条件

- 使用独立的 turnId 和 questionId 抵抗上一回合延迟包，matchId 防止重开旧请求，roundIndex 防止旧候选操作。定时器到期与猜测同时到达按服务端接收/校验顺序及截止时间裁定。
- 不信任socket.id作为永久用户身份。重连后同一playerId/token绑定新socket；旧socket的断开事件不能把新连接置离线。被替换的旧连接只收到session:replaced。
- 快照按玩家发送而非全房广播；允许广播无私密内容的通知，但默认统一专属快照即可。传输错误时仍以服务端已提交状态为准，客户端可查询/恢复。
