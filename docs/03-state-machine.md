# 服务端状态机、时序及不变量

## 房间状态

```mermaid
stateDiagram-v2
  [*] --> LOBBY
  LOBBY --> PLAYING: start
  PLAYING --> ROUND_RESULT: 非末轮全部结束
  ROUND_RESULT --> PLAYING: 房主继续或8秒到时
  PLAYING --> MATCH_RESULT: 末轮全部结束
  PLAYING --> ABORTED: 永久剩余人数<2
  ROUND_RESULT --> ABORTED: 永久剩余人数<2
  MATCH_RESULT --> LOBBY: 房主返回
  ABORTED --> LOBBY: 房主返回
  LOBBY --> CLOSED: 清理
  PLAYING --> CLOSED: 全员离线超10分钟
  ROUND_RESULT --> CLOSED: 全员离线超10分钟
```

全员离线暂停是 `pausedAt` 状态字段而非可并行进入的新业务阶段。暂停 PLAYING/ROUND_RESULT 的当前定时器，保存剩余时间；任一有效成员重连恢复原阶段，恢复截止时间=当前时刻+剩余时间；离线保护也按剩余时间恢复。无时限回合用 deadline=null。全员离线满10分钟（包含等待/结算中无连接房间）清理；等待大厅在线但30分钟无有效房间操作可清理，提示房间已失效。正在进行且有人在线的对局不因静默直接清理。主动离开最后一位玩家立即释放房间。所有TTL使用服务端时间。

## 回合阶段

```mermaid
flowchart LR
 ASK -->|ask| VOTE
 VOTE -->|投票完毕或结束收集| THINK
 ASK -->|guess| FINISH
 THINK -->|guess| FINISH
 ASK -->|pass / abandon / deadline| FINISH
 VOTE -->|pass / abandon / deadline, 先结票| FINISH
 THINK -->|pass / abandon / deadline| FINISH
 FINISH -->|尚有未结束玩家| ASK
 FINISH -->|全部结束| RESULT
```

`FINISH`、发牌及轮结算计算为原子内核转换，不是可接受外部动作的长期阶段。正常阶段 ASK/VOTE/THINK 共享同一个 turnId 和 deadline。每个新回合生成唯一 turnId（matchId + roundIndex + 单调 turnSeq），每个问题生成 questionId。仅 `PLAYING` 且未暂停的当前阶段接受对应回合动作。候选修改不依赖当前回合，但必须携带当前 matchId/roundIndex。

## 玩家状态

`ACTIVE | CORRECT | WRONG | ABANDONED | EXHAUSTED | LEFT`；离线是独立连接状态 `online`。CORRECT/WRONG/ABANDONED/EXHAUSTED 为当前轮终态，LEFT 跨轮永久终态。每个回合开始 turnCount++；第6次结束且 ACTIVE 则 EXHAUSTED；CORRECT/WRONG 不额外回合。主动退出不重复加分，已结束者的本轮分仍保留。房主离开立即选最早加入的在线成员；无在线成员时选未退出成员。房主断线60秒且房内有其他在线成员时转移给最早加入的在线成员；重连不会抢回。全员断线的暂停期间不重复迁移。房主权限只用于大厅配置/开局/提前下一轮/返回大厅等，不可查看自己的答案。

## 核心不变量

1. 24个候选ID唯一且有效；所有非退出身份必在集合中，允许重复。每一轮玩家状态、候选和问答属于同一个 roundIndex。
2. 只有一个当前行动者；只有 ACTIVE 且 turnCount=1..6 的玩家可以行动。投票者永不为当前行动者。
3. 任何 playerId 只能有一个已确认猜测/本轮积分事件；每轮最多一次结算；总分等于各轮已记分数之和。分数在猜对时写入轮记录，轮结算不再加一次。
4. 规则内核输入输出可测试，Socket 和定时器不直接绕过规则内核。每房间操作串行（单Node事件循环、同步原子变更，禁止在变更中间 await）；timer 回调携带期望 match/round/turn，过期回调直接忽略。
5. 定时到达边界 `now >= deadline` 时先执行超时，再校验请求所属回合，拒绝已过期猜测。动画结束信号不可作为规则触发依据。倒计时由 serverNow/deadline 计算，不以浏览器setInterval为权威。
6. 公开视图、私有视图与完整 GameState 使用不同类型；禁止 `...gameState` 发送客户端。任何房间事件、错误、快照、日志不泄露尚在猜测的本人答案或随机源。
7. 房间版本 revision 单调递增；有效业务变更+1；客户端丢弃旧快照，重连以新快照为准。答复重复操作只返回之前的受理结果，不重放业务变更；历史回合不能用新操作ID重复提交。

## 时序测试可控

用注入的 `Clock` 与 `RandomSource` 测试核心规则；生产随机使用服务端安全随机。定时器集中管理并清理；房间只维护一个活动回合/轮间计时器和必要的离线、TTL定时器。测试支持 fake timers，避免实际等待数分钟。
