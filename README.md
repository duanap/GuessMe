# 我是谁呀 · Guess Me 1.0.0

2～8 人联机的动物猜谜桌游。创建房间并复制邀请，好友输入昵称、选择头像并准备。房主可以调整人数、轮数和时限。房间是私密的，请只向朋友分享链接。

![游戏首页](docs/screenshots/home.png)

## 本地运行

在仓库根目录使用 Node.js 22.23.3、npm 10.9.9。开发模式启动 Vite 和 Node，打开终端显示的 Vite 地址。

```sh
npm ci
npm run dev
```

本地生产构建和启动使用下面的命令。默认地址为 http://127.0.0.1:3100 ，健康检查为 http://127.0.0.1:3100/healthz 。

```sh
npm run build
npm start
```

用两台设备或独立浏览器配置文件测试多人。同一浏览器的普通标签页共享恢复凭证，刷新会恢复原座位，新连接会替换旧连接。主动退出会撤销凭证。浏览器禁用本地存储时刷新无法保留凭证。**服务端只使用单进程内存，重启、升级、故障或回滚都会清空房间和对局。**

## 玩法

- 每轮随机抽取 24 张不同动物，身份独立随机，可重复。你能看到别人的牌，自己的身份在本轮结束行动后揭晓。
- 每个个人回合最多问一次。输入文字，或用微信、QQ 等外部通话说完后点「已提问」。其他人投票，已结束的玩家也能回答。是、否平票为不确定。游戏不接入麦克风。
- 点牌排除或恢复。每人每轮只有一次正式猜测，误排的牌仍可猜。第 1～6 回合猜中依次得 200、180、160、140、120、100 分。猜错、放弃或耗尽得 0 分。累计分、猜中轮数依次决定名次，可并列。
- 有时限的回合中途掉线继续计时。不限时回合有 45 秒离线保护。连续两次个人离线超时自动放弃本轮。全员离线暂停，满 10 分钟清理。房主离线满 60 秒且有人在线会转移权限。

## 本地验收

```sh
npm ci
npx playwright install chromium
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
npm start
```

浏览器测试自动构建并在 127.0.0.1:34107 启动独立服务，可用 TEST_PORT 指定空闲端口。截图写入 [docs/screenshots](docs/screenshots)。自动化会真实等待 30 秒超时和 8 秒轮间。参见 [验收与任务记录](docs/ACCEPTANCE.md)、[发布前审阅](docs/RELEASE_AUDIT.md) 和 [待统一素材](docs/ASSET_TODO.md)。

## 代码与素材

- [规则内核](server/src/game/rules.ts) 只处理状态与动作，时刻和随机源由外部提供。[专属快照](server/src/game/projection.ts) 白名单输出，结算行和排名按阶段复用 players。活跃玩家的本人身份显式为 null。
- [房间与会话](server/src/room/rooms.ts) 同步执行每个房间的操作，统一调度最近的截止时间、房主转移或清理。每会话缓存最近 256 个动作的结果。每个成员以独立随机凭证恢复。
- [协议与运行时校验](shared/src/protocol.ts)、[Socket.IO 接入](server/src/socket/server.ts)、[浏览器状态](client/src/store.ts)。连接使用同源 WebSocket。封禁 WebSocket 的网络无法连接。
- [准备包说明](docs/devkit-readme.txt)、[题库](content/animals.json)、[素材清单](data/asset-manifest.json)。运行目录只用 client/public/assets 的正式文件。替换同名素材时同步更新原 assets，改题库时同步更新 data 与 content。保留 24 张简化动物及 8 张简化头像。
- 不需要数据库、容器、GitHub Actions 或任何付费服务。

## 部署参考

以下命令供获得授权后使用。示例域名 guessme.example.com、证书路径、端口和项目路径请对应替换，确保 HTTPS Origin 不带尾斜杠。

1. 在宝塔 Node 项目列表登记 GuessMe，项目目录例如 /www/wwwroot/guessme，入口 dist/server/src/index.js。由 PM2 单实例 fork 管进程，避免同时启动宝塔内置进程或多份 PM2。两台服务器均不安装宝塔 MCP。
2. 在项目根目录安装依赖并构建。保留上个版本的代码、锁文件、构建产物与站点配置。先确认没有需要保留的进行中对局。编辑 [PM2 模板](deploy/ecosystem.config.cjs)，以同一运行用户管理进程。

```sh
npm ci
npm run build
pm2 start deploy/ecosystem.config.cjs
pm2 describe guessme
curl -fsS http://127.0.0.1:3100/healthz
pm2 save
```

3. 在宝塔登记对应域名的反向代理站点，签发并配置 HTTPS 证书。将 [Nginx 示例](deploy/nginx.conf) 的 location 配置合入该站点，已有的默认 / 代理需替换，避免重复注册。保留面板证书验证配置。只暴露 80/443，禁用对 Socket.IO 的缓存，保留 Upgrade。TRUST_PROXY=1 仅适用于绑定回环地址且受信代理覆盖 X-Real-IP 的情形。若使用 CDN，需要先配置可信来源及正确访客地址。
4. 检查并重载 Nginx。核对宝塔 Node 项目、反向代理列表、PM2 单实例、首页与健康检查。在两台设备验证 HTTPS 创建、邀请、投票、刷新恢复和 WebSocket 101。站点只代理到 Node，禁止将仓库根目录作为静态站点发布。

```sh
nginx -t && nginx -s reload
curl -fsS https://guessme.example.com/healthz
pm2 list
```

日常停止用 `pm2 stop guessme`。更新后用 `pm2 restart deploy/ecosystem.config.cjs --update-env`。回滚时恢复上个版本及配置，按对应锁文件重新安装构建并重启，再次核验。已清空的内存对局无法恢复。

| 环境变量 | 默认值 | 说明 |
|---|---|---|
| HOST / PORT | 127.0.0.1 / 3100 | 监听地址及端口 |
| ALLOWED_ORIGIN | 开发时请求同主机 | NODE_ENV=production 必须指定单一 HTTPS 来源，不带路径或尾斜杠 |
| TRUST_PROXY | 关闭 | 设为 1 且直接上游是本机回环地址才接受单个有效 X-Real-IP |
| CREATE_LIMIT / JOIN_LIMIT | 5 / 20 | 每来源每分钟创建、加入上限 |
| ACTION_LIMIT | 48 | 每会话每秒请求上限，允许快速排牌 |


### 上线检查与故障处理

- 禁止 PM2 cluster 和多实例。先核对宝塔登记的启动方式、`pm2 list`、监听端口及 Nginx 上游，防止重复进程。静态根目录只允许 client/dist。保留原站点与证书配置备份，先在独立目录构建并检查再安排停机。
- 若 shell 设置了 NODE_ENV=production，在构建前执行 `npm ci --include=dev`。生产环境变量由 PM2 模板在运行阶段提供。前端和服务端必须同步更新，旧网页在设置变更或重开后可能提示操作已过期，请刷新。
- 进程收到 SIGINT 或 SIGTERM 后清理房间、断开连接并关闭监听。4.5 秒后仍未退出会强制终止。PM2 示例预留 6 秒，异常退出后延迟 1.5 秒重启。自动重启同样会丢失内存对局。
- 用 `pm2 logs guessme --lines 100` 和站点错误日志排查，按本机日志策略轮转和限制保留期。禁止记录凭证、完整请求、快照和问答。若健康检查失败、升级连接非 101 或两个独立会话无法完成对局，恢复原版本及代理配置，按上面的回滚流程复核。
