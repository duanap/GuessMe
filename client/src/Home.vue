<script setup lang="ts">
import { ref } from 'vue'
import { CirclePlus, UsersRound, MessagesSquare, Layers, PawPrint } from '@lucide/vue'
import { useRoom, avatar } from './store'
import { defaults } from '../../shared/src/messages'
import Modal from './Modal.vue'
import Avatars from './Avatars.vue'
const r = useRoom(),
  mode = ref(r.invited ? 'join' : ''),
  name = ref(''),
  face = ref(avatar(1)),
  code = ref(r.invited ?? ''),
  capacity = ref(4)
function closeDialog() {
  mode.value = ''
  r.error = ''
}
function submit() {
  const info = { nickname: name.value, avatarId: face.value }
  if (mode.value === 'create')
    void r.send('room:create', { ...info, settings: { ...defaults, capacity: capacity.value } })
  else void r.send('room:join', { ...info, roomCode: code.value.trim() })
}
</script>
<template>
  <main class="home">
    <section class="hero">
      <div class="intro">
        <h1><img src="/assets/logo/logo.webp" alt="我是谁呀 Guess Me" /></h1>
        <p>和朋友一起，猜出自己头上的动物牌！</p>
        <div class="row">
          <button class="green big" @click="mode = 'create'"><CirclePlus />创建房间</button
          ><button class="gold big" @click="mode = 'join'"><UsersRound />加入房间</button>
        </div>
        <p v-if="r.error && !mode" class="error" role="alert">{{ r.error }}</p>
      </div>
      <div class="fan" aria-hidden="true">
        <div class="print left"><img src="/assets/cards/animals/rabbit.webp" alt="" /><b>兔子</b></div>
        <div class="print right"><img src="/assets/cards/animals/panda.webp" alt="" /><b>熊猫</b></div>
        <div class="print center">
          <img src="/assets/cards/animals/cat.webp" alt="" /><b>我是谁？</b><i>?</i>
        </div>
        <PawPrint class="paw" /><span>✦</span>
      </div>
    </section>
    <footer class="features">
      <div><UsersRound /><b>2–8 人联机</b><small>分享房号，好友入座</small></div>
      <div><Layers /><b>48 种动物</b><small>每轮随机抽取 24 张</small></div>
      <div><MessagesSquare /><b>语音或文字</b><small>可搭配微信、QQ 通话</small></div>
    </footer>
    <Modal v-if="mode" :title="mode === 'create' ? '创建房间' : '加入房间'" @close="closeDialog">
      <form @submit.prevent="submit">
        <label v-if="mode === 'join'"
          >房间号<input
            v-model="code"
            required
            inputmode="numeric"
            placeholder="6 位数字"
            pattern="[0-9]{6}"
            maxlength="6"
        /></label>
        <label
          >昵称<input v-model="name" autofocus required autocomplete="nickname" placeholder="1～16 个字符"
        /></label>
        <small v-if="Array.from(name.trim()).length > 16" class="error">昵称最多 16 个字符</small>
        <b>选择头像</b><Avatars v-model="face" />
        <label v-if="mode === 'create'"
          >房间容量<select v-model="capacity">
            <option v-for="n in 7" :key="n" :value="n + 1">{{ n + 1 }} 人</option>
          </select></label
        >
        <button
          type="submit"
          class="green wide"
          :disabled="!r.ready || r.busy || !name.trim() || Array.from(name.trim()).length > 16"
        >
          {{ r.busy ? '正在进入…' : mode === 'create' ? '确认创建' : '确认加入' }}
        </button>
      </form></Modal
    >
  </main>
</template>
