<script setup lang="ts">
import { ref, computed } from 'vue'
import { Check, Crown, Copy, Plus, Play, Pencil, SlidersHorizontal, House } from '@lucide/vue'
import { useRoom, useUi } from './store'
import Modal from './Modal.vue'
import Avatars from './Avatars.vue'
const r = useRoom(),
  ui = useUi(),
  s = computed(() => r.s!),
  face = ref(''),
  link = ref('')
const canStart = computed(
  () => s.value.players.length > 1 && s.value.players.every((p) => p.ready && p.online),
)
const options = [
  { key: 'capacity', label: '房间容量', values: [2, 3, 4, 5, 6, 7, 8], unit: ' 人' },
  { key: 'rounds', label: '游戏轮数', values: [1, 3, 5], unit: ' 轮' },
  { key: 'turnSeconds', label: '回合时间', values: [30, 45, 60, null], unit: ' 秒' },
] as const
function update(key: string, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  void r.send('room:settings', {
    settings: { ...s.value.settings, [key]: value === 'null' ? null : Number(value) },
  })
}
async function copy() {
  const url = location.origin + '/?room=' + s.value.roomCode
  try {
    await navigator.clipboard.writeText(url)
    ui.notify('邀请链接已复制')
  } catch {
    link.value = url
  }
}
</script>
<template>
  <main class="lobby">
    <section class="panel guests">
      <header>
        <h2>
          <House /> 房间号 <strong data-testid="room-code">{{ s.roomCode }}</strong>
        </h2>
        <button class="gold" @click="copy"><Copy />复制邀请</button>
      </header>
      <div class="seats">
        <article v-for="(p, i) in s.players" :key="p.id" :class="{ self: p.id === s.selfId }">
          <strong v-if="p.id === s.hostId" class="host"><Crown />房主</strong>
          <img :src="'/assets/avatars/' + p.avatarId + '.webp'" alt="" />
          <b>{{ i + 1 }} · {{ p.nickname }}{{ p.id === s.selfId ? '（我）' : '' }}</b>
          <button
            v-if="!p.online && r.host"
            :disabled="r.busy"
            @click="r.send('room:removeOffline', { targetPlayerId: p.id })"
          >
            移除离线
          </button>
          <span v-else>{{ !p.online ? '已离线' : p.ready ? '✓ 已准备' : '未准备' }}</span>
        </article>
        <article v-for="n in s.settings.capacity - s.players.length" :key="n" class="empty">
          <Plus />空位
        </article>
      </div>
      <footer>
        <b>已入座　{{ s.players.length }} / {{ s.settings.capacity }}</b
        ><button class="plain" @click="face = r.me!.avatarId"><Pencil />更换头像</button>
      </footer>
    </section>
    <aside class="panel settings">
      <h2><SlidersHorizontal />本局设置</h2>
      <label v-for="opt in options" :key="opt.key"
        >{{ opt.label }}
        <select
          v-if="r.host"
          :aria-label="opt.label"
          :value="String(s.settings[opt.key])"
          :disabled="r.busy || !r.ready"
          @change="update(opt.key, $event)"
        >
          <option
            v-for="n in opt.values"
            :key="String(n)"
            :value="String(n)"
            :disabled="opt.key === 'capacity' && Number(n) < s.players.length"
          >
            {{ n ? n + opt.unit : '不限时' }}
          </option>
        </select>
        <b v-else>{{ s.settings[opt.key] ? s.settings[opt.key] + opt.unit : '不限时' }}</b></label
      >
      <label>候选卡牌<b>24 张</b></label
      ><label>主题<b>常见动物</b></label
      ><label>模式<b>经典个人积分</b></label>
      <p>可配合微信或 QQ 通话，也可以直接打字提问。</p>
    </aside>
    <div class="lobby-action">
      <small v-if="r.host && !canStart">至少 2 人，等待所有人在线并准备</small>
      <button
        v-if="r.host"
        class="big coral"
        :disabled="!canStart || r.busy || !r.ready"
        @click="r.send('game:start', { lobbyVersion: s.lobbyVersion })"
      >
        <Play />开始游戏
      </button>
      <button
        v-else
        class="big gold"
        :disabled="r.busy || !r.ready"
        @click="r.send('room:ready', { ready: !r.me!.ready, lobbyVersion: s.lobbyVersion })"
      >
        <Check />{{ r.me!.ready ? '取消准备' : '准备' }}
      </button>
    </div>
    <Modal v-if="face" title="更换头像" @close="face = ''"
      ><Avatars v-model="face" /><button
        class="green wide"
        @click="
          r.send('room:avatar', { avatarId: face }).then((ok) => {
            if (ok) face = ''
          })
        "
      >
        确认更换
      </button></Modal
    >
    <Modal v-if="link" title="复制邀请链接" @close="link = ''"
      ><input readonly :value="link" @focus="($event.target as HTMLInputElement).select()"
    /></Modal>
  </main>
</template>
