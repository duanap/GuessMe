<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { X } from '@lucide/vue'
import { useRoom } from './store'
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const room = useRoom()
const viewport = window.visualViewport
function resize() {
  if (!viewport || !dialog.value) return
  dialog.value.style.setProperty('--visible-height', Math.floor(viewport.height * 0.9) + 'px')
  dialog.value.style.top = viewport.offsetTop + 'px'
  dialog.value.style.bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px'
}
onUnmounted(() => {
  viewport?.removeEventListener('resize', resize)
  viewport?.removeEventListener('scroll', resize)
})
onMounted(() => {
  viewport?.addEventListener('resize', resize)
  viewport?.addEventListener('scroll', resize)
  resize()
  room.error = ''
  dialog.value?.showModal()
})
</script>
<template>
  <dialog ref="dialog" :aria-label="title" @cancel.prevent="emit('close')">
    <header>
      <h2>{{ title }}</h2>
      <button class="plain" aria-label="关闭" @click="emit('close')"><X /></button>
    </header>
    <slot />
    <p v-if="room.error" class="error" role="alert">{{ room.error }}</p>
    <p v-if="!room.ready">正在重新连接…</p>
  </dialog>
</template>
