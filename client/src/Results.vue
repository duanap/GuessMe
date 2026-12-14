<script setup lang="ts">
import { computed, onUnmounted } from 'vue'
import { useRoom, useGame, useUi, animals, statuses } from './store'
import Animal from './Animal.vue'
const r = useRoom(),
  game = useGame()
const phase = computed(() => r.s!.phase)
const players = computed(() => [...r.s!.players].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)))
game.now = Date.now()
const timer = setInterval(() => (game.now = Date.now()), 200)
onUnmounted(() => clearInterval(timer))
useUi().play('round-end', [game.g.matchId, game.g.roundIndex, phase.value].join(':'))
</script>
<template>
  <main class="results panel">
    <template v-if="phase === 'ABORTED'"
      ><h1>对局已中止</h1>
      <p>剩余玩家不足 2 人，本局不产生冠军。</p></template
    >
    <template v-else>
      <h1>{{ phase === 'MATCH_RESULT' ? '最终排名' : '本轮结算' }}</h1>
      <article v-for="p in players" :key="p.id" :class="{ winner: p.rank === 1 }">
        <b v-if="p.rank"
          ><img v-if="p.rank === 1" class="crown" alt="冠军" src="/assets/ui/crown.svg" />{{ p.rank }}</b
        >
        <b>{{ p.seat }} · {{ p.nickname }}{{ p.id === r.me?.id ? '（我）' : '' }}</b>
        <Animal v-if="p.identityCardId" :id="p.identityCardId" />
        <span
          >{{ statuses[p.status]
          }}{{ p.status === 'WRONG' ? '（猜了' + animals[p.guessedCardId!].name + '）' : ''
          }}<small>{{ p.turnCount }} 回合 · +{{ p.points }} 分</small></span
        >
        <strong
          >{{ p.score }} 分<small>猜中 {{ p.correctRounds }} 轮</small></strong
        >
      </article>
    </template>
    <footer v-if="phase === 'ROUND_RESULT'">
      {{ game.seconds }} 秒后自动开始下一轮
      <button
        v-if="r.host"
        class="green"
        :disabled="r.busy || !r.ready"
        @click="game.action('game:nextRound')"
      >
        提前继续
      </button>
    </footer>
    <footer v-else>
      <button
        v-if="r.host"
        class="gold"
        :disabled="r.busy || !r.ready"
        @click="game.action('game:returnLobby')"
      >
        返回房间
      </button>
      <p v-else>等待房主返回房间</p>
    </footer>
  </main>
</template>
