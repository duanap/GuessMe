# Guess Me 1.0.0 本地验收

2026-12-14，Windows，Node 22.23.3、npm 10.9.9、TypeScript 5.9.3、Vue 3.5.47、Socket.IO 4.8.4、Vitest 4.1.12、Playwright 1.65.0，Chromium 158.0.8127.18。分支 `codex/guessme-v1-release-audit`。详见 [命令输出](verification.txt) 和 [复现步骤](../README.md)。

## 最终结果

干净安装、类型检查、ESLint、生产构建、启动及健康检查全部通过。Vitest 4 个文件共 74 项全部通过，Playwright 14 项全部通过，另有本地生产入口冒烟验证。npm audit 在本次锁定的版本中报告 0 项已知漏洞。PM2 配置通过 Node 语法检查。

详见 [此次发布前审阅与回归](RELEASE_AUDIT.md) 和 [本次修复前重跑的基线](baseline.txt)。新增截图见 [创建](screenshots/create.png)、[加入](screenshots/join.png)、[提问](screenshots/ask.png)、[确认猜测](screenshots/confirm.png)。

## 初版分阶段实现记录

| 阶段 | 交付和证据 |
| --- | --- |
| T01 | npm workspaces、单锁文件、开发 / 生产启动、题库与素材复制校验。原始素材、公用目录、生产构建的 74 个运行文件逐一比对 SHA-256，差异 0。 |
| T02 | [规则内核](../server/src/game/rules.ts) 通过注入时刻和随机源控制发牌与状态。覆盖提供的分数、票型、名次、设置向量。 |
| T03 | [私有投影](../server/src/game/projection.ts) 与 [输入约束](../shared/src/protocol.ts)。每个接收者独立构造快照，活跃本人身份为 null。投票汇总、私人问答、排除列表分别校验。 |
| T04 | [房间服务](../server/src/room/rooms.ts) 实现六位房号、容量、准备、主机迁移、成员和限流。实测两个客户端同时竞争最后一个座位，仅一个成功。 |
| T05 | [Socket.IO](../server/src/socket/server.ts) 绑定独立凭证、ACK 去重、版本检查、服务端计时。对实际入站快照做逐人断言，检查旧连接、跨域、过期操作与截止时间。 |
| T06 | 首页、建房和加入、规则、头像、邀请和大厅。手输六位房号和邀请链接均实测，配置变化重置准备。 |
| T07 | [对局页](../client/src/Board.vue) 有 24 张固定牌、排除与恢复、语音辅助或文字、回答、历史、二次确认猜测和放弃。 |
| T08 | 服务端时间驱动回合，轮结算和最终名次、重开、动画和静音。完整 1 / 3 / 5 轮，实等 8 秒自动继续及 30 秒超时。 |
| T09 | 桌面和横屏 15 组视口组合。检测关键内容边界、按钮中心命中和牌面高度，验证键盘焦点及触控。 |
| T10 | 全离线暂停、超时、恢复、旧定时器、离线移除和永久离开。客户端主动关闭底层 WebSocket 后自动重连，另测新标签页替换原连接和刷新。 |
| T11 | 检查静态目录边界、Origin、严格消息校验、错误及私有投影、无外部资源请求。提供 [PM2](../deploy/ecosystem.config.cjs) 与 [Nginx](../deploy/nginx.conf) 示例。 |
| T12 | 见最终执行记录。Playwright 启动 `npm start` 访问生产构建。另行启动 `npm run dev`，经 Vite 代理实测手输房号、复制、头像、准备和不限时开局。 |

## 验收证据

- R01～R12 对应 [规则测试](../tests/unit/rules.test.ts)、[素材检查](../scripts/validate_kit.py) 和 [构建检查](../scripts/validate.ts)。素材检查需要 Python 3 和 Pillow，构建和运行不依赖 Python。
- S01～S06 对应 [投影及输入测试](../tests/unit/projection.test.ts) 与 [Socket.IO 多端测试](../tests/integration/socket.test.ts)。猜测测试从另一个玩家合法可见的牌面取得答案，不设线上测试接口。生产按来源限制每分钟创建 5 次、加入 20 次，浏览器测试因同机密集开房提高至 20 / 50，独立验证限流。
- N01～N08 对应 [房间测试](../tests/unit/rooms.test.ts)、联机及浏览器用例。45 秒保护、60 秒迁移、10 分钟离线清理和 30 分钟大厅空闲使用可控时钟，测试到期后无残留房间定时器。
- U01～U06、P01 对应 [Playwright 脚本](../tests/e2e/game.spec.ts) 与执行日志。独立浏览器上下文模拟玩家。浏览器解码 48 张动物图和 6 段音频，实际触发点击音效并检查播放音量 0.32，关闭后刷新保持静音。模拟图片失败时检查文字占位。直接请求本地首页和 /healthz 均为 200，健康响应为 `{"ok":true,"version":"1.0.0"}`。

| 玩家数 | 1440×900 | 1280×720 | 844×390 | 667×375 | 932×430 |
| --- | --- | --- | --- | --- | --- |
| 2 人 | [查看](screenshots/2p-1440.png) | [查看](screenshots/2p-1280.png) | [查看](screenshots/2p-844.png) | [查看](screenshots/2p-667.png) | [查看](screenshots/2p-932.png) |
| 4 人 | [查看](screenshots/4p-1440.png) | [查看](screenshots/4p-1280.png) | [查看](screenshots/4p-844.png) | [查看](screenshots/4p-667.png) | [查看](screenshots/4p-932.png) |
| 8 人 | [查看](screenshots/8p-1440.png) | [查看](screenshots/8p-1280.png) | [查看](screenshots/8p-844.png) | [查看](screenshots/8p-667.png) | [查看](screenshots/8p-932.png) |

其他截图见 [首页](screenshots/home.png)、[竖屏首页](screenshots/portrait-home.png)、[大厅](screenshots/lobby.png)、[手机投票](screenshots/voting.png)、[轮间](screenshots/round.png)、[最终结算](screenshots/ranking.png)。

初版回归期间修复了小屏玩家栏覆盖回合提示、切换标签页后凭证被误清理、格式化后首页模板编译失败等问题。调整浏览器断言，在确认服务端完成轮转后再操作，并允许最终结算清除行动者。

## 此次专项回归

- 2 至 8 人逐个容量实测，2、4、8 人完成联机对局。核对每个分数档、完成后投票、终局退出锁榜、三次连续重开、旧设置请求失效。
- 非房主权限、造假字段、过期问题、跨房凭证、旧传输恢复和代理地址检查通过。浏览器断线与页面恢复、失效房间提示、长问题与取消猜测通过。
- 新增缩高窗口和音效调用检查。静态资源逐字节比对，48 张牌和 8 张头像解码。实际访问本地构建服务，校验健康响应、全部静态文件、WebSocket 和模拟终止。

## 已知边界

- Chromium 同机多会话、模拟触控和网络断开。未做真人朋友联机、iOS / Android 真机、多浏览器兼容、微信或 QQ 通话中切后台、真实弱网、长时压力或音效人工试听。极窄视口可滚动卡区，长昵称在牌桌缩略显示，以座号区分。
- 沿用准备包的 24 张手绘牌、24 张简化矢量牌和 8 张简化头像。素材可按同名路径替换，未新增美术。
- 单进程内存，重启会清空所有房间。需要通畅的同源 WebSocket。未安装服务器软件、配置域名、操作宝塔、合并或部署。未对真实服务器执行 Nginx 语法测试、PM2 拉起或 HTTPS 验收。


