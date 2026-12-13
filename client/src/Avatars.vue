<script setup lang="ts">
import { avatar } from './store'
const value = defineModel<string>()
</script>
<template>
  <div class="avatars">
    <button
      v-for="i in 8"
      :key="i"
      type="button"
      :aria-pressed="value === avatar(i)"
      :aria-label="'头像 ' + i"
      @click="value = avatar(i)"
    >
      <img :src="'/assets/avatars/' + avatar(i) + '.webp'" alt="" />
    </button>
  </div>
</template>
