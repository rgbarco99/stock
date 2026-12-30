<script setup lang="ts">
/* The picture for the chat. When it opens it is already made and copied: what is here is for
   changing it. Every change draws it again. */
import { computed } from 'vue'
import { plural } from '../../domain/money'
import { studio } from '../../lib/studio'
import AppIcon from '../atoms/AppIcon.vue'
import ProductPhoto from '../atoms/ProductPhoto.vue'

const { sUrl, oShape, bDrawing, sCopy, sError, oOptions, aCandidates, aChosen, iSoldOut } = studio
const bShare = studio.canShare()
const bAll = computed(() => aChosen.value.length === aCandidates.value.length)
</script>

<template>
  <div class="studio">
    <div class="preview" :class="{ 'is-drawing': bDrawing }">
      <img v-if="sUrl && aChosen.length" :src="sUrl" :width="oShape.w" :height="oShape.h" :alt="`Foto con ${plural(aChosen.length, 'producto')}`" />
      <p v-else class="hint">{{ aCandidates.length ? 'Elige abajo lo que quieres enseñar.' : 'Añade productos en Stock y aquí saldrá su foto.' }}</p>
    </div>

    <div class="controls">
      <div class="copy">
        <button type="button" class="button copy-main" :class="sCopy === 'copied' ? 'is-copied' : 'button--main'" :disabled="!aChosen.length" @click="studio.copy()">
          <Transition name="swap" mode="out-in"><span :key="sCopy === 'copied' ? 'yes' : 'no'"><AppIcon :name="sCopy === 'copied' ? 'check' : 'copy'" />{{ sCopy === 'copied' ? 'Copiada' : sCopy === 'copying' ? 'Copiando…' : 'Copiar foto' }}</span></Transition>
        </button>
        <button v-if="bShare" type="button" class="button button--line" :disabled="!aChosen.length || bDrawing" @click="studio.share"><AppIcon name="share" />Compartir</button>
        <button v-else type="button" class="button button--line" :disabled="!aChosen.length || bDrawing" @click="studio.download"><AppIcon name="download" />Descargar</button>
      </div>
      <p class="hint copy-say" role="status">{{ sCopy === 'copied' ? 'Pégala en el chat. Si cambias algo, vuelve a copiarla.' : sCopy === 'failed' ? sError : '' }}</p>

      <fieldset class="options">
        <legend class="sr-only">Qué sale en la foto</legend>
        <label class="switch"><span>Agotados <span v-if="iSoldOut" class="figure">{{ iSoldOut }}</span></span><input type="checkbox" role="switch" :checked="oOptions.soldOut" @change="studio.change((oPhoto) => (oPhoto.soldOut = !oPhoto.soldOut))" /></label>
        <label class="switch"><span>Precio</span><input type="checkbox" role="switch" :checked="oOptions.prices" @change="studio.change((oPhoto) => (oPhoto.prices = !oPhoto.prices))" /></label>
        <label class="switch"><span>Nombre</span><input type="checkbox" role="switch" :checked="oOptions.names" @change="studio.change((oPhoto) => (oPhoto.names = !oPhoto.names))" /></label>
      </fieldset>

      <div class="choose">
        <p><b>{{ bAll ? 'Salen todos' : `Salen ${aChosen.length} de ${aCandidates.length}` }}</b></p>
        <button type="button" class="button button--plain" @click="studio.all(!bAll)">{{ bAll ? 'Quitar todos' : 'Poner todos' }}</button>
      </div>
      <ul class="grid">
        <li v-for="oProduct in aCandidates" :key="oProduct.id">
          <button type="button" class="pick" role="switch" :aria-checked="studio.isIn(oProduct.id)" :aria-label="`${oProduct.name}${studio.units(oProduct) <= 0 ? ', agotado' : ''}`" @click="studio.toggle(oProduct.id)">
            <ProductPhoto :photo="oProduct.photo" :name="oProduct.name" :class="{ 'is-out': studio.units(oProduct) <= 0 }" />
            <span class="pick-mark"><AppIcon name="check" :size="16" /></span>
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.studio { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-2); }
.preview { display: grid; place-items: center; min-height: 160px; padding: var(--s-1); border-radius: var(--r-panel); background: var(--well); overflow: hidden; }
.preview img { max-width: 100%; max-height: 42dvh; width: auto; height: auto; border-radius: 4px; transition: opacity 200ms, filter 200ms; -webkit-touch-callout: default; }
.preview.is-drawing img { opacity: 0.55; filter: saturate(0.6); }
.controls { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-content: start; }
.copy { display: grid; grid-template-columns: 1fr auto; gap: var(--s-1); }
.copy .button { min-height: 56px; }
.copy-main { font-size: 1.1875rem; }
.copy-main > span { display: inline-flex; align-items: center; gap: var(--s-1); }
.is-copied { background: var(--cash); color: #fff; }
:root[data-theme='dark'] .is-copied { color: var(--on-ink); }
@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) .is-copied { color: var(--on-ink); } }
.swap-enter-active { transition: transform 260ms var(--ease-snappy), opacity 120ms; }
.swap-leave-active { transition: transform 90ms ease-in, opacity 90ms; }
.swap-enter-from { transform: translateY(12px); opacity: 0; }
.swap-leave-to { transform: translateY(-10px); opacity: 0; }
.copy-say { min-height: 1.4em; }
.options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s-1); }
.switch { display: grid; gap: 8px; justify-items: start; padding: 12px; border-radius: var(--r-control); box-shadow: inset 0 0 0 1.5px var(--line); font-weight: 620; cursor: pointer; }
.switch .figure { color: var(--ink-soft); font-size: 1.125rem; }
.switch input { appearance: none; width: 48px; height: 28px; margin: 0; border-radius: 14px; background: var(--line-strong); cursor: pointer; transition: background-color var(--time-touch); }
.switch input::before { content: ''; display: block; width: 22px; height: 22px; margin: 3px; border-radius: 50%; background: var(--paper); transition: transform var(--time-snappy) var(--ease-snappy); }
.switch input:checked { background: var(--ink); }
.switch input:checked::before { transform: translateX(20px); }
.choose { display: flex; align-items: center; justify-content: space-between; margin-bottom: -8px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(58px, 1fr)); gap: var(--s-1); }
.pick { position: relative; display: block; width: 100%; border-radius: var(--r-photo); transition: transform var(--time-touch) var(--ease-soft); }
.pick:active { transform: scale(0.94); }
.pick > :first-child { transition: opacity var(--time-touch), filter var(--time-touch); }
.pick[aria-checked='false'] > :first-child { opacity: 0.32; }
.is-out { filter: grayscale(1); }
.pick-mark { position: absolute; right: 4px; bottom: 4px; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--ink); color: var(--on-ink); box-shadow: 0 0 0 2px var(--paper); transition: transform var(--time-snappy) var(--ease-snappy); }
.pick[aria-checked='false'] .pick-mark { transform: scale(0); }
@media (min-width: 720px) {
  .studio { grid-template-columns: minmax(0, 1fr) minmax(0, 400px); gap: var(--s-4); }
  .preview { min-height: 480px; position: sticky; top: 0; align-self: start; }
  .preview img { max-height: calc(92dvh - 160px); }
}
</style>
