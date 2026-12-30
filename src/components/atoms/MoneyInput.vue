<script setup lang="ts">
/* Amounts in euros. It keeps cents, and only complains when the field is left. */
import { ref, watch } from 'vue'
import { parseMoney, typeMoney, type Cents } from '../../domain/money'

const oModel = defineModel<Cents | null>({ required: true })
defineProps<{ label: string; hideLabel?: boolean; placeholder?: string }>()
const sText = ref(typeMoney(oModel.value))
const bWrong = ref(false)
let bTyping = false

watch(oModel, (iNew) => {
  if (!bTyping) sText.value = typeMoney(iNew === null ? null : Math.round(iNew))
})
const onInput = (): void => {
  bTyping = true
  bWrong.value = false
  oModel.value = parseMoney(sText.value)
}
const onBlur = (): void => {
  bTyping = false
  bWrong.value = !!sText.value.trim() && oModel.value === null
  if (!bWrong.value) sText.value = typeMoney(oModel.value === null ? null : Math.round(oModel.value))
}
</script>

<template>
  <label class="field">
    <span :class="{ 'sr-only': hideLabel }">{{ label }}</span>
    <span class="money"><input v-model="sText" class="input figure" inputmode="decimal" autocomplete="off" enterkeyhint="done" :placeholder="placeholder ?? '0'" :aria-invalid="bWrong" @input="onInput" @blur="onBlur" @focus="($event.target as HTMLInputElement).select()" /><i aria-hidden="true">€</i></span>
  </label>
</template>

<style scoped>
.money { position: relative; display: block; color: var(--ink); font-weight: 400; }
.money .input { padding-right: 30px; font-size: 1.375rem; padding-top: 2px; }
.money i { position: absolute; right: 13px; top: 50%; translate: 0 -50%; font-style: normal; color: var(--ink-soft); pointer-events: none; }
</style>
