import { test, expect, type Page, type Browser } from '@playwright/test'
import deck from '../../content/animals.json' with { type: 'json' }
import { mkdirSync } from 'node:fs'
const dir = 'docs/screenshots'
mkdirSync(dir, { recursive: true })
const sizes = [
  [1440, 900],
  [1280, 720],
  [844, 390],
  [667, 375],
  [932, 430],
]
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const shot = async (p: Page, name: string) => {
  await p.screenshot({ path: dir + '/' + name + '.png', animations: 'disabled' })
}
const clients: Page[] = []
const errors: string[] = []
async function make(browser: Browser) {
  const context = await browser.newContext({ hasTouch: true })
  const p = await context.newPage()
  clients.push(p)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  return p
}
test.afterEach(async () => {
  await Promise.all(clients.splice(0).map((p) => p.context().close()))
  expect(errors.splice(0)).toEqual([])
})
async function lobby(browser: Browser, n: number, rounds = 1) {
  const host = await make(browser)
  await host.goto('/')
  if (n === 2) {
    await shot(host, 'home')
    await btn(host, '开启音效').click()
    await btn(host, '关闭音效').click()
    await btn(host, '游戏规则').click()
    await btn(host, '知道了').click()
  }
  await btn(host, '创建房间').click()
  if (n === 4) await shot(host, 'create')
  await host.getByLabel('昵称').fill('一只橘子')
  await host.getByLabel('房间容量').selectOption(String(n))
  await btn(host, '确认创建').click()
  const room = await host.getByTestId('room-code').innerText()
  await host.getByLabel('游戏轮数').selectOption(String(rounds))
  await host.getByLabel('回合时间').selectOption('30')
  const names = ['一只橘子', '小雪', '竹子', '阳光', '风筝', '小满', '大树', '白云']
  for (let i = 1; i < n; i++) {
    const p = await make(browser)
    await p.goto('/?room=' + room)
    await expect(p.getByLabel('房间号')).toHaveValue(room)
    if (n === 4 && i === 1) await shot(p, 'join')
    await p.getByLabel('昵称').fill(names[i])
    await btn(p, '头像 ' + (i + 1)).click()
    await btn(p, '确认加入').click()
    await expect(btn(host, '开始游戏')).toBeDisabled()
    await btn(p, '准备').click()
    await expect(btn(p, '取消准备')).toBeVisible()
  }
  if (n === 8) await shot(host, 'lobby')
  await btn(host, '开始游戏').click()
  await Promise.all(clients.map((p) => expect(p.locator('.card')).toHaveCount(24)))
  return host
}
async function active(host: Page) {
  const seat = Number(await host.locator('.current').getAttribute('data-seat'))
  return clients[seat - 1]
}
async function layout(p: Page, n: number) {
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    await p
      .locator('.card img')
      .evaluateAll((imgs) => Promise.all(imgs.map((img) => (img as HTMLImageElement).decode())))
    await shot(p, n + 'p-' + width)
    expect((await p.locator('.players article').first().boundingBox())!.height).toBeLessThanOrEqual(
      height * 0.18 + 2,
    )
    const issues = await p
      .locator('.players .animal b,.players .animal img,.card,.actions button,.tools button,.prompt,.card b')
      .evaluateAll((els) =>
        els.flatMap((el) => {
          const box = el.getBoundingClientRect()
          const visible =
            box.top >= 0 && box.left >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1
          const fits = el.clientWidth + 1 >= el.scrollWidth && el.clientHeight + 1 >= el.scrollHeight
          const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
          return visible &&
            fits &&
            (!el.matches('button') || el.contains(hit)) &&
            (!el.matches('.card') || box.height >= 40)
            ? []
            : [
                el.tagName +
                  ' ' +
                  el.className +
                  ' ' +
                  el.textContent +
                  ' ' +
                  JSON.stringify([box.x, box.y, box.width, box.height, el.scrollWidth, el.scrollHeight]),
              ]
        }),
      )
    expect.soft(issues, 'size ' + width).toEqual([])
  }
}
async function guess(host: Page, wrong = false) {
  const a = await active(host),
    observer = clients.find((p) => p !== a)!
  await expect(observer.locator('.current')).toHaveAttribute('data-seat', String(clients.indexOf(a) + 1))
  const id = await observer.locator('.current .animal').getAttribute('data-card')
  const card = deck.cards.find((c) => c.id === id)!
  await btn(a, '猜测答案').click()
  const choice = wrong
    ? a.locator('.card:not(:has([data-card="' + id + '"]))').first()
    : btn(a, '选择' + card.name)
  await choice.click()
  if (clients.length === 4 && !wrong && (await a.locator('.players article').count()) === 4)
    await shot(a, 'confirm')
  await btn(a, '确认猜测').click()
  await expect(a.locator('dialog')).toHaveCount(0)
  await expect(host.locator('.current[data-seat="' + (clients.indexOf(a) + 1) + '"]')).toHaveCount(0)
}
for (const n of [2, 4, 8])
  test(n + ' seats, voting, responsive layout and scoring', async ({ browser }) => {
    const host = await lobby(browser, n)
    const a = await active(host),
      others = clients.filter((p) => p !== a)
    await expect(a.locator('.own .animal')).toHaveText('？')
    await expect(a.locator('.players img[alt="未知身份"]')).toHaveCount(1)
    await layout(a, n)
    if (n === 8) await a.setViewportSize({ width: 667, height: 375 })
    await a.locator('.card').first().tap()
    await expect(a.locator('.excluded')).toHaveCount(1)
    await expect(others[0].locator('.excluded')).toHaveCount(0)
    await btn(a, '提问').click()
    if (n === 2) {
      await a.getByLabel('文字问题').fill('我会飞吗？')
      await shot(a, 'ask')
      await a.getByLabel('文字问题').fill('<b>我会飞吗？</b>')
      await btn(a, '发送问题').click()
      await expect(others[0].locator('.question span')).toHaveText('<b>我会飞吗？</b>')
    } else await btn(a, '已提问').click()
    if (n === 8) {
      await others[0].setViewportSize({ width: 667, height: 375 })
      await shot(others[0], 'voting')
    }
    for (const o of others) await btn(o, '是').tap()
    await expect(a.locator('.question')).toContainText('→ 是')
    if (n === 2) {
      await a.reload()
      await expect(a.locator('.excluded')).toHaveCount(1)
      await expect(a.locator('.own .animal')).toHaveText('？')
      await btn(a, '提问记录').click()
      await expect(a.locator('dialog')).toContainText('我会飞吗')
      await btn(a, '关闭').click()
      await btn(a, '全部恢复').click()
      await expect(a.locator('.excluded')).toHaveCount(0)
    }
    await guess(host)
    for (let i = 1; i < n; i++) await guess(host, i === n - 1)
    await Promise.all(clients.map((p) => expect(p.getByRole('heading', { name: '最终排名' })).toBeVisible()))
    await expect(host.locator('.winner')).toHaveCount(n - 1)
    await expect(host.locator('.winner').first()).toContainText('200 分')
    if (n === 4) await shot(host, 'ranking')
    await btn(host, '返回房间').click()
    await expect(btn(host, '开始游戏')).toBeDisabled()
    if (n === 2) {
      await btn(clients[1], '准备').click()
      await btn(host, '开始游戏').click()
      await expect(host.locator('.players')).not.toContainText('200分')
      await btn(clients[1], '退出房间').click()
      await btn(clients[1], '确认退出').click()
      await expect(host.getByText('对局已中止')).toBeVisible()
      await expect(clients[1].locator('dialog')).toHaveCount(0)
    }
  })

test('unconfirmed guess closes at real 30s deadline', async ({ browser }) => {
  const host = await lobby(browser, 2)
  const a = await active(host)
  await btn(a, '猜测答案').click()
  await a.locator('.card').first().click()
  await expect(btn(a, '确认猜测')).toBeVisible()
  await expect(a.locator('dialog')).toHaveCount(0, { timeout: 36000 })
  await expect(a.locator('.own .animal')).toHaveText('？')
  await expect(a.locator('.current.own')).toHaveCount(0)
})
test('three rounds, quick continue, 8s auto continuation, offline recovery and voice vote', async ({
  browser,
}) => {
  const host = await lobby(browser, 2, 3)
  const a = await active(host),
    b = clients.find((p) => p !== a)!
  await a.locator('.card').first().click()
  await expect(a.locator('.excluded')).toHaveCount(1)
  await a.context().setOffline(true)
  await a.goto('about:blank')
  await expect(b.locator('.players')).toContainText('离线', { timeout: 30000 })
  await a.context().setOffline(false)
  await a.goto('/')
  await expect(b.locator('.players')).not.toContainText('离线', { timeout: 15000 })
  await a.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await expect(a.locator('.excluded')).toHaveCount(1)
  await btn(a, '提问').click()
  await btn(a, '已提问').click()
  await btn(a, '结束收集').click()
  await expect(a.locator('.question')).toContainText('不确定')
  await btn(a, '结束回合').click()
  await btn(b, '更多操作').click()
  await btn(b, '放弃本轮').click()
  await btn(b, '确认放弃').click()
  await expect(a.locator('.current.own')).toBeVisible()
  await expect(b.locator('.current.own')).toHaveCount(0)
  await guess(host)
  await expect(host.getByText('本轮结算')).toBeVisible()
  await expect(host.locator('.results')).toContainText('180 分')
  await shot(host, 'round')
  await btn(host, '提前继续').click()
  await expect(b.locator('.current.own')).toBeVisible()
  await expect(a.locator('.excluded')).toHaveCount(0)
  await guess(host)
  await guess(host)
  await expect(host.getByText('本轮结算')).toBeVisible()
  await expect(a.locator('.current.own')).toBeVisible({ timeout: 11000 })
  await guess(host)
  await guess(host)
  await expect(host.locator('.winner')).toContainText('580 分')
})
test('portrait, reduced motion, keyboard, audio toggle and assets', async ({ browser }) => {
  const p = await make(browser)
  await p.setViewportSize({ width: 390, height: 844 })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.goto('/')
  await p.keyboard.press('Tab')
  await expect(btn(p, '游戏规则')).toBeFocused()
  await shot(p, 'portrait-home')
  await p.evaluate(() => {
    const orig = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      this.addEventListener('playing', () => {
        document.body.dataset.playing = String(this.volume)
      })
      return orig.call(this)
    }
  })
  await btn(p, '开启音效').click()
  await expect(p.locator('body')).toHaveAttribute('data-playing', '0.32')
  await btn(p, '关闭音效').click()
  await p.reload()
  await expect(btn(p, '开启音效')).toBeVisible()
  await p.evaluate(
    async (paths) => {
      for (const src of paths) {
        const image = new Image()
        image.src = src
        await image.decode()
        if (image.width !== 256 || image.height !== 256) throw Error(src)
      }
      for (const name of ['click', 'flip', 'turn', 'correct', 'wrong', 'round-end']) {
        const audio = new AudioContext()
        const result = await audio.decodeAudioData(
          await (await fetch('/assets/audio/' + name + '.mp3')).arrayBuffer(),
        )
        if (!result.duration) throw Error(name)
        await audio.close()
      }
    },
    [
      ...deck.cards.map((c) => c.image),
      ...Array.from({ length: 8 }, (_, i) => '/assets/avatars/avatar-0' + (i + 1) + '.webp'),
    ],
  )
  await btn(p, '加入房间').click()
  await p.getByLabel('房间号').fill('000000')
  await p.getByLabel('昵称').fill('测试')
  await btn(p, '确认加入').click()
  await expect(p.getByRole('alert')).toContainText('房间不存在')
})
test('fallback preserves animal labels when image unavailable', async ({ browser }) => {
  const p = await lobby(browser, 2)
  await p.route('**/assets/cards/animals/*.webp', (r) => r.abort())
  await p.reload()
  await expect(p.locator('.card .missing')).toHaveCount(24)
  await expect(p.locator('.card b').first()).toHaveText(/\p{Script=Han}/u)
})

test('five rounds, transport reconnect, separate tabs and cumulative tie', async ({ browser }) => {
  const host = await lobby(browser, 2, 5)
  let close: () => Promise<void>
  let connections = 0
  await host.routeWebSocket('**/socket.io/**', (socket) => {
    connections++
    const server = socket.connectToServer()
    close = async () => {
      await socket.close({ code: 1001 })
      await server.close()
    }
  })
  await host.reload()
  await expect(host.locator('.players')).toBeVisible()
  await host.locator('.card').first().click()
  await expect(host.locator('.excluded')).toHaveCount(1)
  await close!()
  await expect.poll(() => connections, { timeout: 10000 }).toBeGreaterThan(1)
  await expect(host.locator('.connecting')).toHaveCount(0)
  await expect(host.locator('.excluded')).toHaveCount(1)
  for (let round = 1; round <= 5; round++) {
    await expect(host.locator('.round')).toContainText('第 ' + round + ' / 5')
    await guess(host)
    await guess(host)
    if (round < 5) await btn(host, '提前继续').click()
  }
  await expect(host.locator('.winner')).toHaveCount(2)
  await expect(host.locator('.winner').first()).toContainText('1000 分')
  const tab = await host.context().newPage()
  await tab.goto('/')
  await expect(host.getByText('此座位已在其他页面恢复')).toBeVisible()
  await expect(tab.locator('.winner')).toHaveCount(2)
  await tab.reload()
  await expect(tab.locator('.winner')).toHaveCount(2)
})

test('production health endpoint and public asset boundary', async ({ request }) => {
  const health = await request.get('/healthz')
  expect(health.status()).toBe(200)
  expect(await health.json()).toEqual({ ok: true, version: '1.0.0' })
  for (const path of [
    '/content/animals.json',
    '/assets/source/generated/cat.png',
    '/references/desktop/home.png',
    '/server/src/index.ts',
    '/.env',
    '/package.json',
  ])
    expect((await request.get(path)).status()).toBe(404)
  for (const file of [
    'app-icon',
    'burst',
    'card-back',
    'check',
    'cross',
    'crown',
    'identity-unknown',
    'uncertain',
  ])
    expect((await request.get('/assets/ui/' + file + '.svg')).ok()).toBe(true)
})
test('manual room number, invitation privacy, readiness reset and avatar change', async ({ browser }) => {
  const host = await make(browser)
  await host.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await host.goto('/')
  await btn(host, '创建房间').click()
  await host.getByLabel('昵称').fill('团子')
  await btn(host, '确认创建').click()
  const code = await host.getByTestId('room-code').innerText()
  await btn(host, '复制邀请').click()
  expect(await host.evaluate(() => navigator.clipboard.readText())).toBe(
    new URL(host.url()).origin + '/?room=' + code,
  )
  const b = await make(browser)
  await b.goto('/')
  await btn(b, '加入房间').click()
  await b.getByLabel('昵称').fill('团子')
  await b.getByLabel('房间号').fill(code)
  await btn(b, '确认加入').click()
  await btn(b, '更换头像').click()
  await btn(b, '头像 5').click()
  await btn(b, '确认更换').click()
  await expect(host.locator('.seats img').last()).toHaveAttribute('src', '/assets/avatars/avatar-05.webp')
  await btn(b, '准备').click()
  await expect(btn(host, '开始游戏')).toBeEnabled()
  await host.getByLabel('回合时间').selectOption('null')
  await expect(btn(b, '准备')).toBeVisible()
  await expect(btn(host, '开始游戏')).toBeDisabled()
  await btn(b, '准备').click()
  await btn(host, '开始游戏').click()
  await expect(host.locator('.prompt')).toContainText('不限时')
})

test('mobile toolbar resize, keyboard-height dialog, long question, cancelled guess and new vote', async ({
  browser,
}) => {
  const host = await lobby(browser, 2)
  const a = await active(host),
    b = clients.find((p) => p !== a)!
  for (const p of clients) await p.setViewportSize({ width: 667, height: 320 })
  await btn(a, '猜测答案').tap()
  await a.locator('.card').first().tap()
  await btn(a, '重新选').tap()
  await btn(a, '取消选择').tap()
  await btn(b, '提问记录').tap()
  await btn(a, '提问').tap()
  await a.setViewportSize({ width: 667, height: 220 })
  const input = a.getByLabel('文字问题')
  await input.fill('我会飞吗'.repeat(30))
  await expect(input).toBeInViewport()
  await btn(a, '发送问题').tap()
  await expect(b.locator('dialog')).toHaveCount(0)
  await btn(b, '不确定').tap()
  await expect(a.locator('.question')).toContainText('不确定')
  await a.setViewportSize({ width: 667, height: 375 })
  await a.locator('.question').tap()
  await expect(a.getByText('我会飞吗'.repeat(30), { exact: true }).last()).toBeVisible()
  await btn(a, '返回牌桌').tap()
  await expect(btn(a, '猜测答案')).toBeEnabled()
})
test('lost in-memory room clears recovery and explains restart', async ({ browser }) => {
  const p = await make(browser)
  await p.goto('/')
  await p.evaluate(() =>
    localStorage.setItem(
      'guessme',
      JSON.stringify({ roomCode: '000000', playerId: 'expired', resumeToken: '0'.repeat(64) }),
    ),
  )
  await p.reload()
  await expect(p.locator('.error')).toContainText('服务重启')
  expect(await p.evaluate(() => localStorage.getItem('guessme'))).toBeNull()
  await expect(btn(p, '创建房间')).toBeEnabled()
})

test('audio events never overlap, do not replay on refresh and obey mute', async ({ browser }) => {
  const host = await lobby(browser, 2)
  for (const p of clients) {
    await p.evaluate(() => {
      const orig = HTMLMediaElement.prototype.play
      const media = new Set<HTMLMediaElement>()
      HTMLMediaElement.prototype.play = function () {
        if ([...media].some((m) => !m.paused && !m.ended)) document.body.dataset.overlap = 'yes'
        media.add(this)
        document.body.dataset.cues = (document.body.dataset.cues || '') + this.src.split('/').pop() + ','
        return orig.call(this)
      }
    })
    await btn(p, '开启音效').click()
  }
  await host.locator('.card').first().click()
  await expect(host.locator('body')).toHaveAttribute('data-cues', /flip/)
  await guess(host)
  await expect(host.locator('body')).toHaveAttribute('data-cues', /correct/)
  const second = await active(host)
  await expect(second.locator('body')).toHaveAttribute('data-cues', /turn/)
  await guess(host, true)
  for (const p of clients) {
    await expect(p.locator('body')).toHaveAttribute('data-cues', /round-end/)
    await expect(p.locator('body')).not.toHaveAttribute('data-overlap', 'yes')
  }
  await host.reload()
  await expect(host.locator('.results')).toBeVisible()
  expect(
    await host.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.endsWith('.mp3'))),
  ).toBe(false)
  await btn(host, '关闭音效').click()
})

test('wrong answer cue is sent before play continues', async ({ browser }) => {
  const host = await lobby(browser, 2)
  await btn(host, '开启音效').click()
  const requested = host.waitForRequest('**/wrong.mp3')
  await guess(host, true)
  await requested
  await expect(host.locator('.current')).toHaveCount(1)
})
