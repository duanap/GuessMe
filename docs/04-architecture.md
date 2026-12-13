# 技术架构与工程组织

## 轻量技术栈

npm workspaces（或等价单一锁文件 monorepo）；Node.js 选择开发时仍受支持的LTS，锁定实际验证版本并记入 `.nvmrc`/engines；Vue3 + TS + Vite + Pinia；Node TS + Socket.IO；Vitest；Playwright（浏览器多context）；Nginx + PM2 单实例。无数据库、Docker、Redis、3D、WebRTC、付费服务。依赖选稳定可用版本并提交 lockfile，不要求固定历史版本。

```text
 guessme/
   client/
     public/assets/{logo,cards/animals,avatars,ui,audio}/
     src/{components,pages,stores,composables,styles}/
   server/src/{game,room,session,socket,config}/
   shared/src/{types,protocol,validation}/
   content/animals.json
   tests/{unit,integration,e2e}/
   docs/
   package.json, package-lock.json, AGENTS.md, README.md
```

准备包的 `assets/` 复制至 `client/public/assets/`，`data/animals.json` 复制至 `content/`；路径 `/assets/cards/animals/*.webp` 不改；`assets/source` 仅保留开发原稿，不放进公开运行目录（不需要向玩家加载原始大图）。`data/asset-manifest.json` 是美术状态清单，不影响游戏逻辑。题库启动校验：theme、id唯一、name非空、至少24个有效条目，第一版必须48条且素材存在，错误阻止构建或启动。后续扩展卡包时可增加独立JSON，不需要改规则代码。暂不引入AI属性或题库后台。

## 模块职责

| 模块 | 职责 |
|---|---|
| game/rules | 抽卡、身份、轮转、投票、候选、猜测、计分、结算纯逻辑 |
| game/projection | 从完整状态按 playerId 显式投影视图、隐藏信息 |
| room | 房间索引、成员、准备、配置、房主、生命周期、定时器 |
| session | 服务端随机恢复凭证、socket绑定、离线及重连 |
| socket | 运行时schema验证、身份/权限检查、限流、ACK、快照发送 |
| client | 只消费专属状态，倒计时展示、操作请求、动画及错误处理 |
| shared | 可序列化类型、枚举、事件契约、运行时参数约束 |

核心规则内核不得 import Socket.IO、DOM、文件系统、网络；每个成功操作生成新状态/明确事件。UI不自行决定输赢/计分/身份分配。选择可测试的轻量设计，不引入事件溯源、复杂状态机框架或微服务。Pinia按房间、对局、UI偏好分域，避免把会话token放到调试日志或渲染数据中。

## 部署与安全

- `npm ci` 后提供 `dev`、`typecheck`、`lint`、`test`、`test:e2e`、`build`、`start`。开发可使用Vite代理；生产同源静态文件+Socket.IO `/socket.io/` + `GET /healthz`（只返回健康状态/版本，不返回房间数据）。支持 `PORT`、`HOST`、`ALLOWED_ORIGIN` 等最少配置；默认监听本机反代，HTTPS交给Nginx。生产启用WebSocket Upgrade、长连接读取超时、适当请求体大小限制。PM2单实例 fork，避免未共享内存多进程。提供可复制的配置模板及启停、重启会中断对局的说明。
- 用安全随机生成6位房间号（允许首位0，字符串），避免碰撞；独立高熵随机会话凭证（>=128 bit），与 room/player 绑定，不能用房号/昵称/座号恢复他人身份。服务端可只存凭证哈希；客户端仅通过HTTPS发给服务端，放本机持久化存储以刷新恢复；不写邀请URL、控制台、公开快照。建立新恢复连接时旧socket失效，主动退出/房间销毁后撤销凭证。不要相信客户端传入playerId、score或身份。
- 校验 Origin、所有输入、事件阶段和权限；文字用文本渲染（不用v-html）。昵称1～16字符，问题1～120字符，限制消息大小；对创建/加入及一般操作按会话/合理来源做轻量限流，拒绝恶意枚举和刷屏；限流参数可调（建议创建5/分钟、加入20/分钟、普通操作20/秒短突发，防止快速排牌误限）。同房号并发创建必须不碰撞。记录必要错误码和房间计数，不记录真实隐藏身份、token、完整消息或聊天文本。
- 浏览器重连触发恢复与权威快照；visibilitychange/pageshow 触发检查，不能假定后台计时器正常运行。网络失败时显示重连中，避免操作重复提交。静态资源本地化，无第三方CDN或运行时依赖。
