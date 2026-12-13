<script setup lang="ts">
import { ref } from 'vue'
import { animals } from './store'
defineProps<{ id: string | null }>()
const failed = ref('')
</script>
<template>
  <span class="animal" :data-card="id">
    <img v-if="!id" src="/assets/ui/identity-unknown.svg" alt="未知身份" />
    <img v-else-if="failed !== id" :src="animals[id].image" alt="" @error="failed = id" />
    <span v-else class="missing" aria-label="图片未加载">◇</span>
    <b>{{ id ? animals[id].name : '？' }}</b></span
  >
</template>
