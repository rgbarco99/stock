<script setup lang="ts">
/* Frames a photo in 9:16. One finger moves it, two make it larger; there are also buttons and
   a slider for whoever cannot drag. If it does not fill the frame, its own colours do. */
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { drawFramed, framePhoto, scalesFor, type Framing } from '../../lib/picture'
import { clamp } from '../../motion/spring'
import AppIcon from '../atoms/AppIcon.vue'

const oProps = defineProps<{ picture: ImageBitmap }>()
const oEmit = defineEmits<{ done: [oPhoto: Blob]; cancel: [] }>()
const MAX_ZOOM = 5

const oCanvas = ref<HTMLCanvasElement>()
const bBusy = ref(false)
const oFraming = reactive<Framing>({ x: 0.5, y: 0.5, zoom: 1, turns: 0 })
const oFrame = { w: 540, h: 960 }
const oSize = { w: oProps.picture.width, h: oProps.picture.height }
const fWhole = computed(() => {
  const { cover: fCover, whole: fAll } = scalesFor(oSize, oFraming.turns, oFrame)
  return fAll / fCover
})
const bFills = computed(() => oFraming.zoom >= 0.999)

let iFrame = 0
const paint = (): void => {
  cancelAnimationFrame(iFrame)
  iFrame = requestAnimationFrame(() => {
    const oPen = oCanvas.value?.getContext('2d')
    if (oPen) drawFramed(oPen, oProps.picture, oFrame, oFraming)
  })
}
/** The photo never leaves the frame half empty by accident. */
const settle = (): void => {
  oFraming.zoom = clamp(oFraming.zoom, fWhole.value, MAX_ZOOM)
  const { cover: fCover } = scalesFor(oSize, oFraming.turns, oFrame)
  const [fWide, fHigh] = oFraming.turns % 2 ? [oSize.h, oSize.w] : [oSize.w, oSize.h]
  for (const [sAxis, fLength, fRoom] of [['x', fWide, oFrame.w], ['y', fHigh, oFrame.h]] as const) {
    const fHalf = (fLength * fCover * oFraming.zoom) / fRoom / 2
    oFraming[sAxis] = clamp(oFraming[sAxis], Math.min(fHalf, 1 - fHalf), Math.max(fHalf, 1 - fHalf))
  }
  paint()
}
const zoomTo = (fZoom: number, fX = 0.5, fY = 0.5): void => {
  const fNew = clamp(fZoom, fWhole.value, MAX_ZOOM)
  const fRatio = fNew / oFraming.zoom
  oFraming.x = fX + (oFraming.x - fX) * fRatio
  oFraming.y = fY + (oFraming.y - fY) * fRatio
  oFraming.zoom = fNew
  settle()
}
const turn = (): void => {
  oFraming.turns = (oFraming.turns + 1) % 4
  Object.assign(oFraming, { x: 0.5, y: 0.5, zoom: Math.max(1, oFraming.zoom) })
  settle()
}

/* --- Fingers ----------------------------------------------------------------------------------- */
const mPointers = new Map<number, { x: number; y: number }>()
const place = (oEvent: PointerEvent): { x: number; y: number } => {
  const oBox = oCanvas.value!.getBoundingClientRect()
  return { x: (oEvent.clientX - oBox.left) / oBox.width, y: (oEvent.clientY - oBox.top) / oBox.height }
}
const onDown = (oEvent: PointerEvent): void => {
  oCanvas.value!.setPointerCapture(oEvent.pointerId)
  mPointers.set(oEvent.pointerId, place(oEvent))
}
const onMove = (oEvent: PointerEvent): void => {
  const oBefore = mPointers.get(oEvent.pointerId)
  if (!oBefore) return
  const oNow = place(oEvent)
  const oOther = [...mPointers].find(([iId]) => iId !== oEvent.pointerId)?.[1]
  mPointers.set(oEvent.pointerId, oNow)
  if (oOther) {
    const reach = (oPoint: { x: number; y: number }): number => Math.hypot((oPoint.x - oOther.x) * 9, (oPoint.y - oOther.y) * 16)
    oFraming.x += (oNow.x - oBefore.x) / 2
    oFraming.y += (oNow.y - oBefore.y) / 2
    zoomTo((oFraming.zoom * reach(oNow)) / Math.max(0.01, reach(oBefore)), (oNow.x + oOther.x) / 2, (oNow.y + oOther.y) / 2)
  } else {
    oFraming.x += oNow.x - oBefore.x
    oFraming.y += oNow.y - oBefore.y
    settle()
  }
}
const onUp = (oEvent: PointerEvent): void => void mPointers.delete(oEvent.pointerId)
const onWheel = (oEvent: WheelEvent): void => {
  const oAt = place(oEvent as unknown as PointerEvent)
  zoomTo(oFraming.zoom * Math.exp(-oEvent.deltaY * 0.0016), oAt.x, oAt.y)
}
const onKey = (oEvent: KeyboardEvent): void => {
  const oStep = ({ ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] } as Record<string, number[]>)[oEvent.key]
  if (oStep) {
    oFraming.x += oStep[0]
    oFraming.y += oStep[1]
    settle()
  } else if (oEvent.key === '+') zoomTo(oFraming.zoom * 1.1)
  else if (oEvent.key === '-') zoomTo(oFraming.zoom / 1.1)
  else return
  oEvent.preventDefault()
}

const use = async (): Promise<void> => {
  bBusy.value = true
  try {
    oEmit('done', await framePhoto(oProps.picture, { ...oFraming }))
  } finally {
    bBusy.value = false
  }
}
onMounted(settle)
onBeforeUnmount(() => cancelAnimationFrame(iFrame))
</script>

<template>
  <div class="crop">
    <canvas
      ref="oCanvas" class="crop-frame" :width="oFrame.w" :height="oFrame.h" tabindex="0" role="img" aria-label="Encuadre de la foto. Muévela con las flechas y cambia el tamaño con más y menos"
      @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp" @wheel.prevent.stop="onWheel" @keydown="onKey"
    ></canvas>
    <div class="crop-tools">
      <label class="crop-zoom"><span class="sr-only">Tamaño</span><input type="range" :min="fWhole" :max="MAX_ZOOM" step="0.01" :value="oFraming.zoom" @input="zoomTo(Number(($event.target as HTMLInputElement).value))" /></label>
      <button type="button" class="button button--line" @click="zoomTo(bFills ? fWhole : 1)">{{ bFills ? 'Entera' : 'Llenar' }}</button>
      <button type="button" class="icon-button" aria-label="Girar la foto" @click="turn"><AppIcon name="turn" /></button>
    </div>
    <div class="crop-end">
      <button type="button" class="button button--plain" @click="oEmit('cancel')">Cancelar</button>
      <button type="button" class="button button--main" :class="{ 'is-loading': bBusy }" @click="use">Usar foto</button>
    </div>
  </div>
</template>

<style scoped>
.crop { display: grid; gap: var(--s-2); justify-items: center; }
.crop-frame { height: min(56dvh, 560px); aspect-ratio: 9 / 16; border-radius: var(--r-photo); touch-action: none; cursor: grab; background: var(--well); }
.crop-frame:active { cursor: grabbing; }
.crop-tools { display: flex; align-items: center; gap: var(--s-1); width: 100%; max-width: 420px; }
.crop-zoom { flex: 1; min-width: 0; }
.crop-zoom input { width: 100%; height: var(--touch); margin: 0; accent-color: var(--ink); }
.crop-end { display: grid; grid-template-columns: auto 1fr; gap: var(--s-1); width: 100%; }
</style>
