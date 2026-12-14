<script setup lang="ts">
import { ref, watch } from 'vue'
import { BookOpen, Volume2, VolumeX, LogOut, PawPrint } from '@lucide/vue'
import { useRoom, useUi } from './store'
import Modal from './Modal.vue'
import Home from './Home.vue'
import Lobby from './Lobby.vue'
import Board from './Board.vue'
import Results from './Results.vue'
const r = useRoom(),
  ui = useUi()
const modal = ref('')
watch([() => r.s?.phase, () => r.s?.game?.turnId], () => (modal.value = ''))
watch(
  () => r.s?.game?.stage,
  (stage) => {
    if (stage === 'VOTE' && modal.value === 'rules') modal.value = ''
  },
)
</script>
<template>
  <div class="app" :class="{ playing: r.s?.phase === 'PLAYING' }">
    <header class="bar">
      <strong class="brand"><PawPrint fill="#f6c75d" />我是谁呀 <i>Guess Me</i></strong>
      <b v-if="r.s" class="round">{{
        r.s.game ? '第 ' + r.s.game.roundIndex + ' / ' + r.s.game.totalRounds + ' 轮' : '房间等待中'
      }}</b>
      <nav>
        <button class="plain" aria-label="游戏规则" @click="modal = 'rules'">
          <BookOpen /><span>游戏规则</span>
        </button>
        <button
          class="plain"
          :aria-label="ui.sound ? '关闭音效' : '开启音效'"
          :aria-pressed="ui.sound"
          @click="ui.toggle"
        >
          <Volume2 v-if="ui.sound" /><VolumeX v-else />
        </button>
        <button v-if="r.s" class="plain" aria-label="退出房间" @click="modal = 'leave'">
          <LogOut /><span>退出</span>
        </button>
      </nav>
    </header>
    <Home v-if="!r.s" /><Lobby v-else-if="r.s.phase === 'LOBBY'" /><Board
      v-else-if="r.s.phase === 'PLAYING'"
    /><Results v-else />
    <div v-if="!r.ready" class="toast connecting" role="status">
      正在连接，稍后自动同步… <button class="plain" @click="r.reconnect">重试</button>
    </div>
    <div v-else-if="ui.notice" role="status" class="toast" @click="ui.notice = ''">{{ ui.notice }}</div>
    <Modal v-if="modal === 'rules'" title="游戏规则" @close="modal = ''">
      <div class="rules">
        <h3>01　看看朋友的身份</h3>
        <p>每轮从 48 种动物里抽取 24 张牌。你只能看见其他人的身份，大家可能是同一种动物。</p>
        <h3>02　轮流提问，排除线索</h3>
        <p>
          每回合最多问一次。输入文字，或在微信、QQ
          通话里问完后点「已提问」。请问关于自己特征的是非题，不直接索要答案或编号。
        </p>
        <p>
          其他人如实投票，收集结束前可改票。是、否票多者胜，平票为不确定。点牌排除，再点恢复，只有你看得到。
        </p>
        <h3>03　每轮只有一次猜测</h3>
        <p>
          你可以直接猜，也能等结果后猜，排除过的牌也可选。最多 6 个个人回合，第 1 回合猜中得 200
          分，每晚一回合少 20 分。提问、投票与思考共用计时。
        </p>
        <p>猜错、放弃、耗尽或连续两次离线超时得 0 分，仍可投票。最终先比累计分，再比猜中轮数，相同则并列。</p>
      </div>
      <button class="green wide" @click="modal = ''">知道了</button>
    </Modal>
    <Modal v-if="modal === 'leave'" title="退出房间？" @close="modal = ''"
      ><p>主动退出后无法恢复原座位。对局中若只剩一人，游戏将中止。</p>
      <div class="row">
        <button @click="modal = ''">取消</button
        ><button class="coral" :disabled="r.busy || !r.ready" @click="r.send('room:leave')">确认退出</button>
      </div></Modal
    >
  </div>
</template>
