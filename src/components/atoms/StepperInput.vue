<script setup lang="ts">
/* A quantity, with a thumb or typed. The figure slides towards the side it changes to. */
import { ref, watch } from 'vue'
import { tick } from '../../motion/spring'
import AppIcon from './AppIcon.vue'

const iModel = defineModel<number>({ required: true })
const oProps = withDefaults(defineProps<{ label: string; min?: number; max?: number; small?: boolean }>(), { min: 1, max: 9999 })
const oInput = ref<HTMLInputElement>()
const bRefused = ref(false)

const clampUnits = (iUnits: number): number => Math.min(oProps.max, Math.max(oProps.min, Math.round(iUnits)))
const step = (iBy: number): void => {
  const iNext = clampUnits(iModel.value + iBy)
  if (iNext === iModel.value) {
    bRefused.value = true
    setTimeout(() => (bRefused.value = false), 320)
    return
  }
  tick(5)
  iModel.value = iNext
  oInput.value?.animate([{ transform: `translateY(${iBy > 0 ? 9 : -9}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' })
}
const onChange = (oEvent: Event): void => {
  const oField = oEvent.target as HTMLInputElement
  const iTyped = Number(oField.value.replace(/[^\d-]/g, ''))
  iModel.value = oField.value.trim() && Number.isFinite(iTyped) ? clampUnits(iTyped) : iModel.value
  oField.value = String(iModel.value)
}
watch(() => oProps.max, () => iModel.value > oProps.max && oProps.max >= oProps.min && (iModel.value = oProps.max))
</script>

<template>
  <span class="stepper" :class="{ 'stepper--small': small, 'is-refused': bRefused }" role="group" :aria-label="label">
    <button type="button" :aria-label="`Una menos, ${label}`" :aria-disabled="iModel <= min" @click="step(-1)"><AppIcon name="minus" :size="20" /></button>
    <input ref="oInput" class="figure" :value="iModel" inputmode="numeric" autocomplete="off" :aria-label="label" @change="onChange" @focus="($event.target as HTMLInputElement).select()" />
    <button type="button" :aria-label="`Una más, ${label}`" :aria-disabled="iModel >= max" @click="step(1)"><AppIcon name="plus" :size="20" /></button>
  </span>
</template>

<style scoped>
.stepper { display: inline-grid; grid-template-columns: 48px minmax(36px, 1fr) 48px; align-items: center; border-radius: var(--r-control); background: var(--paper); box-shadow: inset 0 0 0 1.5px var(--line-strong); }
.stepper button { display: grid; place-items: center; height: var(--touch); border-radius: var(--r-control); transition: transform var(--time-touch) var(--ease-soft), background-color var(--time-touch), opacity var(--time-touch); }
.stepper button:active { transform: scale(0.88); }
.stepper button[aria-disabled='true'] { opacity: 0.35; }
.stepper input { width: 100%; min-width: 0; padding: 2px 0 0; border: 0; background: none; font-size: 1.5rem; text-align: center; outline-offset: -2px; border-radius: 6px; }
.stepper--small { grid-template-columns: 40px 30px 40px; }
.stepper--small button { height: 40px; }
.stepper--small input { font-size: 1.375rem; }
.is-refused { animation: refuse 300ms ease-out; }
@keyframes refuse { 25% { transform: translateX(-4px); } 60% { transform: translateX(3px); } }
@media (hover: hover) and (pointer: fine) { .stepper button:hover:not([aria-disabled='true']) { background: color-mix(in srgb, var(--ink) 7%, transparent); } }
</style>
