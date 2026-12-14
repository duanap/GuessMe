<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue'
import { MessageCircle, ScanSearch, Flag, RotateCcw, List, Ellipsis, Check, Undo2, Layers } from '@lucide/vue'
import { useRoom, useUi, useGame, animals, statuses, votes } from './store'
import Animal from './Animal.vue'
import Modal from './Modal.vue'
const r = useRoom(),
  game = useGame(),
  ui = useUi()
const g = computed(() => game.g),
  me = computed(() => r.me!),
  s = computed(() => r.s!)
const actor = computed(() => game.actor!)
const q = computed(() => g.value.question)
const modal = ref(''),
  question = ref(''),
  choosing = ref(false),
  chosen = ref('')
const disabled = computed(() => !r.ready || r.busy)
const feedback = ref('')
let timer: number
game.now = Date.now()
const tick = setInterval(() => (game.now = Date.now()), 200)
onUnmounted(() => {
  clearInterval(tick)
  clearTimeout(timer)
})
watch(
  () => g.value?.turnId,
  () => {
    modal.value = ''
    question.value = ''
    choosing.value = false
    chosen.value = ''
    if (g.value?.currentPlayerId === me.value?.id) ui.play('turn')
  },
)
watch(
  () => g.value?.lastGuess?.eventId,
  () => {
    const last = g.value?.lastGuess
    if (!last) return
    const p = s.value.players.find((p) => p.id === last.playerId)!
    feedback.value =
      (p.id === me.value.id ? '你' : p.seat + ' 号') +
      (last.correct
        ? '猜对了！ +' + last.points + ' 分'
        : '猜了' + animals[last.guessedCardId].name + '，答案是' + animals[last.actualCardId].name)
    ui.play(last.correct ? 'correct' : 'wrong', last.eventId)
    clearTimeout(timer)
    timer = window.setTimeout(() => (feedback.value = ''), 2300)
  },
)
watch(
  () => g.value?.stage,
  (stage) => {
    if (stage === 'VOTE' && modal.value === 'history') modal.value = ''
  },
)
function select(id: string) {
  if (choosing.value) {
    chosen.value = id
    modal.value = 'guess'
    return
  }
  const excluded = !g.value.myExcludedIds.includes(id)
  game.action('game:setExcluded', { cardId: id, excluded }).then((ok) => {
    if (ok) ui.play('flip')
  })
}
async function ask(mode: 'VOICE' | 'TEXT') {
  if (await game.action('game:ask', mode === 'VOICE' ? { mode } : { mode, text: question.value }))
    modal.value = ''
}
const prompt = computed(() => {
  const who = game.mine ? '你' : actor.value.seat + ' 号'
  if (choosing.value) return '请选择一张动物牌'
  if (g.value.stage === 'VOTE') return '收票 ' + q.value!.responded + '/' + q.value!.eligible
  if (g.value.stage === 'THINK') return who + '正在思考'
  return '轮到' + who + '提问'
})
</script>
<template>
  <main class="board">
    <section class="players" :style="{ '--n': s.players.length }">
      <article
        v-for="p in s.players"
        :key="p.id"
        :class="{ current: p.id === actor.id, own: p.id === me.id }"
        :data-seat="p.seat"
      >
        <img class="avatar" :src="'/assets/avatars/' + p.avatarId + '.webp'" alt="" />
        <div class="info">
          <b :title="p.nickname"
            ><em>{{ p.seat }}·</em>{{ p.id === me.id ? '我' : p.nickname }}</b
          ><span>{{ p.score }}分</span>
          <small>{{
            p.status === 'LEFT'
              ? '已退出'
              : !p.online
                ? '离线'
                : p.status !== 'ACTIVE'
                  ? statuses[p.status]
                  : p.id === actor.id
                    ? '行动中'
                    : '等待'
          }}</small>
        </div>
        <Animal v-if="p.identityCardId || p.status !== 'LEFT'" :id="p.identityCardId" />
      </article>
    </section>
    <div class="prompt" aria-live="polite">
      <b
        >{{ prompt }} <span>· {{ actor.turnCount }}/6</span></b
      >
      <strong :class="{ hurry: game.seconds !== null && game.seconds <= 8 }"
        >{{ g.offlineProtection ? '离线保护 ' : ''
        }}{{ game.seconds === null ? '不限时' : game.seconds + '秒' }}</strong
      >
      <button v-if="q" class="question" @click="modal = 'question'">
        <span>{{ q.text || '语音提问' }}</span><b v-if="q.result"
          >→ {{ votes[q.result] }} (是{{ q.counts!.YES }} 否{{ q.counts!.NO }} ？{{ q.counts!.UNSURE }})</b
        >
      </button>
    </div>
    <section class="deck" :class="{ choosing }" aria-label="候选动物">
      <button
        v-for="id in g.candidateIds"
        :key="id"
        class="card"
        :class="{ excluded: !choosing && g.myExcludedIds.includes(id) }"
        :aria-label="(choosing ? '选择' : g.myExcludedIds.includes(id) ? '恢复' : '排除') + animals[id].name"
        :disabled="disabled || me.status !== 'ACTIVE'"
        @click="select(id)"
      >
        <Animal :id="id" />
      </button>
    </section>
    <div class="tools">
      <b><Layers />剩余候选 {{ 24 - g.myExcludedIds.length }} 张</b>
      <span v-if="feedback" class="feedback" role="status">{{ feedback }}</span><span v-else class="hint">{{
        choosing
          ? '已排除的牌也能猜'
          : me.status === 'ACTIVE'
            ? '点牌排除，再点恢复'
            : '你的身份是' + animals[me.identityCardId!].name + '，仍可回答'
      }}</span>
      <button
        class="plain"
        :disabled="disabled || me.status !== 'ACTIVE' || !g.myExcludedIds.length || choosing"
        @click="game.action('game:restoreAll')"
      >
        <RotateCcw />全部恢复
      </button>
      <button class="plain" @click="modal = 'history'"><List />提问记录</button>
      <small class="portrait">建议横屏</small>
    </div>
    <footer class="actions">
      <template v-if="game.mine">
        <button v-if="choosing" @click="choosing = false"><Undo2 />取消选择</button>
        <template v-else>
          <button v-if="g.stage === 'ASK'" class="green" :disabled="disabled" @click="modal = 'ask'">
            <MessageCircle />提问
          </button>
          <button v-if="g.stage !== 'VOTE'" class="gold" :disabled="disabled" @click="choosing = true">
            <ScanSearch />猜测答案
          </button>
          <button v-else class="green" :disabled="disabled" @click="game.action('game:closeVote')">
            结束收集
          </button>
          <button class="coral" :disabled="disabled" @click="game.action('game:pass')">
            <Flag />结束回合
          </button>
          <button class="more" aria-label="更多操作" @click="modal = 'more'"><Ellipsis /></button>
        </template>
      </template>
      <template v-else-if="g.stage === 'VOTE'">
        <button
          v-for="(text, v) in votes"
          :key="v"
          :disabled="disabled"
          :class="{ green: v === 'YES', gold: v === 'UNSURE', coral: v === 'NO' }"
          :aria-pressed="q?.myVote === v"
          @click="game.action('game:vote', { vote: v })"
        >
          <Check v-if="q?.myVote === v" />{{ text }}
        </button>
      </template>
      <span v-else-if="me.status !== 'ACTIVE'"
        >{{ statuses[me.status] }} · 本轮 +{{ me.points }} 分{{
          me.guessedCardId ? ' · 你猜的是' + animals[me.guessedCardId].name : ''
        }}</span
      >
      <span v-else>等待 {{ actor.seat }} 号行动 · 你可以继续排除候选牌</span>
    </footer>

    <Modal v-if="modal === 'ask'" title="提一个是非题" @close="modal = ''">
      <small
        >{{ game.seconds === null ? '不限时' : '剩余 ' + game.seconds + ' 秒' }} · 本回合只能问一次</small
      >
      <form @submit.prevent="ask('TEXT')">
        <label>文字问题<input v-model="question" placeholder="例如，我会飞吗？" required /></label>
        <button
          class="green wide"
          :disabled="disabled || !question.trim() || Array.from(question.trim()).length > 120"
        >
          发送问题
        </button>
        <small>{{ Array.from(question.trim()).length }} / 120</small>
      </form>
      <p>已在微信或 QQ 通话里问过？</p>
      <button class="gold wide" :disabled="disabled" @click="ask('VOICE')">已提问</button>
    </Modal>
    <Modal v-if="modal === 'guess'" title="确认你的身份" @close="modal = ''">
      <Animal :id="chosen" />
      <p>
        每轮只有一次机会，确认后不能撤销。剩余 {{ game.seconds === null ? '不限时' : game.seconds + ' 秒' }}。
      </p>
      <div class="row">
        <button @click="modal = ''">重新选</button
        ><button class="gold" :disabled="disabled" @click="game.action('game:guess', { cardId: chosen })">
          确认猜测
        </button>
      </div>
    </Modal>
    <Modal v-if="modal === 'more'" title="更多操作" @close="modal = ''"
      ><button class="wide" @click="modal = 'giveup'">放弃本轮</button></Modal
    >
    <Modal v-if="modal === 'giveup'" title="放弃本轮？" @close="modal = ''"
      ><p>本轮得 0 分，仍可为其他玩家投票。</p>
      <button class="coral wide" :disabled="disabled" @click="game.action('game:abandon')">
        确认放弃
      </button></Modal
    >
    <Modal v-if="modal === 'history'" title="我的提问记录" @close="modal = ''"
      ><p v-if="!g.myQuestionHistory.length">本轮还没有已结束的问题。</p>
      <p v-for="h in g.myQuestionHistory" :key="h.turnId">
        {{ h.text }}　<b>{{ votes[h.result] }}</b
        ><br />是 {{ h.counts.YES }} · 否 {{ h.counts.NO }} · 不确定 {{ h.counts.UNSURE }}
      </p></Modal
    >
    <Modal v-if="modal === 'question' && q" title="当前问题" @close="modal = ''"
      ><p>{{ q.text || '语音提问' }}</p>
      <p v-if="q.result">
        结果为{{ votes[q.result] }}　是 {{ q.counts!.YES }} · 否 {{ q.counts!.NO }} · 不确定
        {{ q.counts!.UNSURE }}
      </p>
      <button class="wide green" @click="modal = ''">返回牌桌</button></Modal
    >
  </main>
</template>
