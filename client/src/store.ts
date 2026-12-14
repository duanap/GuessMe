import { io } from 'socket.io-client'
import { computed, ref, shallowRef, onScopeDispose } from 'vue'
import { defineStore } from 'pinia'
import { errors } from '../../shared/src/messages'
import { type Ack, type EventName, type Session, type Snapshot } from '../../shared/src/protocol'
import deck from '../../content/animals.json'
export const animals = Object.fromEntries(deck.cards.map((c) => [c.id, c]))
export const avatar = (i: number) => 'avatar-0' + i
export const votes = { YES: '是', NO: '否', UNSURE: '不确定' }
export const statuses = {
  ACTIVE: '思考中',
  CORRECT: '猜对',
  WRONG: '猜错',
  EXHAUSTED: '用尽回合',
  ABANDONED: '放弃',
  LEFT: '已退出',
}
const storage = {
  get(key: string) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string) {
    try {
      if (value) localStorage.setItem(key, value)
      else localStorage.removeItem(key)
    } catch {
      /* private browsing */
    }
  },
}
export const useUi = defineStore('ui', () => {
  const sound = ref(storage.get('sound') === 'on'),
    notice = ref('')
  let timer: number
  let current: HTMLAudioElement | undefined
  function stop() {
    current?.pause()
    current = undefined
  }
  onScopeDispose(() => {
    clearTimeout(timer)
    stop()
  })
  function notify(text: string) {
    notice.value = text
    clearTimeout(timer)
    timer = window.setTimeout(() => (notice.value = ''), 3500)
  }
  function play(name: 'click' | 'correct' | 'wrong' | 'turn' | 'round-end' | 'flip', eventId?: string) {
    if (eventId) {
      if (storage.get('lastSound:' + name) === eventId) return
      storage.set('lastSound:' + name, eventId)
    }
    if (!sound.value) return
    stop()
    const audio = new Audio('/assets/audio/' + name + '.mp3')
    audio.volume = 0.32
    current = audio
    const release = () => {
      if (current === audio) current = undefined
    }
    audio.onended = release
    audio.play().catch(release)
  }
  function toggle() {
    sound.value = !sound.value
    storage.set('sound', sound.value ? 'on' : 'off')
    if (!sound.value) stop()
    else play('click')
  }
  return { notify, sound, play, toggle, notice }
})
function id() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join(
    '',
  )
}
export const useRoom = defineStore('room', () => {
  const ui = useUi(),
    socket = io({ autoConnect: false, transports: ['websocket'] })
  const s = shallowRef<Snapshot>(),
    ready = ref(false),
    busy = ref(false),
    offset = ref(0),
    error = ref('')
  const me = computed(() => s.value?.players.find((p) => p.id === s.value!.selfId))
  const host = computed(() => !!s.value && s.value.hostId === s.value.selfId)
  const invited = ref(new URLSearchParams(location.search).get('room'))
  let session: Session | undefined
  try {
    session = JSON.parse(storage.get('guessme') || 'null') ?? undefined
  } catch {
    storage.set('guessme', '')
  }
  function forget(reason = '', preserve = false) {
    if (!preserve && storage.get('guessme') === JSON.stringify(session)) storage.set('guessme', '')
    s.value = undefined
    session = undefined
    error.value = reason
    history.replaceState(null, '', location.pathname)
    ready.value = socket.connected
  }
  function receive(next: Snapshot) {
    if (
      !session ||
      session.playerId !== next.selfId ||
      session.roomCode !== next.roomCode ||
      next.revision < (s.value?.revision ?? 0)
    )
      return
    offset.value = next.serverNow - Date.now()
    s.value = next
  }
  let generation = 0
  function reconnect() {
    ready.value = false
    socket.disconnect().connect()
  }
  async function send(event: EventName, params: object = {}, sync = false): Promise<boolean> {
    if (!socket.connected || (!sync && (!ready.value || busy.value))) return false
    const seq = generation
    if (!sync) {
      busy.value = true
      error.value = ''
    }
    const payload = sync ? params : { ...params, actionId: id() }
    try {
      const ack: Ack = await socket.timeout(6000).emitWithAck(event, payload)
      if (seq !== generation) return false
      if (!ack.ok) {
        if (sync) {
          if (ack.code === 'RATE_LIMITED') {
            window.setTimeout(() => {
              if (seq === generation) reconnect()
            }, 5000)
            return false
          }
          forget(ack.message)
        }
        error.value = errors[ack.code]
        ui.notify(ack.message)
        return false
      }
      if (ack.data.session) {
        invited.value = null
        session = ack.data.session
        storage.set('guessme', JSON.stringify(session))
        history.replaceState(null, '', location.pathname)
      }
      if (ack.data.snapshot) receive(ack.data.snapshot)
      if (event === 'room:leave') forget()
      if (sync) ready.value = true
      return true
    } catch {
      if (seq === generation) {
        ui.notify('连接超时，正在同步房间')
        reconnect()
      }
      return false
    } finally {
      if (seq === generation && !sync) busy.value = false
    }
  }
  socket.on('disconnect', () => {
    generation++
    ready.value = false
    busy.value = false
  })
  socket.on('connect', () => {
    if (session)
      void send('room:resume', { roomCode: session.roomCode, resumeToken: session.resumeToken }, true)
    else ready.value = true
  })
  socket.on('room:snapshot', receive)
  socket.on('room:closed', (message: string) => forget(message))
  socket.on('session:replaced', () => forget('此座位已在其他页面恢复', true))
  const refresh = () => {
    if (document.hidden) return
    if (!socket.connected) socket.connect()
    else if (ready.value && session) {
      ready.value = false
      void send('room:get', {}, true)
    }
  }
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('pageshow', refresh)
  onScopeDispose(() => {
    document.removeEventListener('visibilitychange', refresh)
    window.removeEventListener('pageshow', refresh)
    socket.off()
    socket.disconnect()
    generation++
  })
  socket.connect()
  return { s, me, host, ready, busy, error, send, offset, invited, reconnect }
})
export const useGame = defineStore('game', () => {
  const room = useRoom()
  const g = computed(() => room.s!.game!)
  const actor = computed(() => room.s!.players.find((p) => p.id === g.value.currentPlayerId))
  const mine = computed(() => actor.value?.id === room.me?.id)
  const now = ref(Date.now())
  function action(event: EventName, extra: object = {}) {
    const { matchId, roundIndex, turnId, question } = g.value
    const params: Record<string, unknown> = { matchId }
    if (event !== 'game:returnLobby') params.roundIndex = roundIndex
    if (!['game:returnLobby', 'game:setExcluded', 'game:restoreAll', 'game:nextRound'].includes(event))
      params.turnId = turnId
    if (event === 'game:closeVote' || event === 'game:vote') params.questionId = question?.questionId
    return room.send(event, { ...params, ...extra })
  }
  const seconds = computed(() => {
    const end = g.value.deadline ?? g.value.nextRoundAt
    return end === null ? null : Math.max(0, Math.ceil((end - now.value - room.offset) / 1000))
  })
  return { g, actor, mine, action, now, seconds }
})
