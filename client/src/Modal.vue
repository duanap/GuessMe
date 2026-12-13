<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { X } from '@lucide/vue'
import { useRoom } from './store'
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const room = useRoom()
onMounted(() => {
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
