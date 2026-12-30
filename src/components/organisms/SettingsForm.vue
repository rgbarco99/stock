<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { DATA_REPO, GITHUB_OWNER, MIN_PASSWORD_LENGTH } from '../../config'
import { today } from '../../domain/dates'
import { plural, type Cents } from '../../domain/money'
import { notify } from '../../lib/notice'
import { session } from '../../lib/session'
import { store } from '../../lib/store'
import { applyTheme, sTheme, type Theme } from '../../lib/theme'
import AppIcon from '../atoms/AppIcon.vue'
import HoldButton from '../atoms/HoldButton.vue'
import MoneyInput from '../atoms/MoneyInput.vue'
import SegmentedControl from '../molecules/SegmentedControl.vue'

const oEmit = defineEmits<{ done: [] }>()
const bDemo = session.sState.value === 'demo'
const { oSettings, oTrial } = store

/* --- Bizum --------------------------------------------------------------------------------------- */
const iExtra = computed<Cents | null>({ get: () => oSettings.value.bizumExtra, set: (iNew) => iNew !== null && void store.changeSettings((oDraft) => (oDraft.bizumExtra = iNew)) })
const sPer = computed({ get: () => oSettings.value.bizumPer, set: (sNew) => void store.changeSettings((oDraft) => (oDraft.bizumPer = sNew)) })
const aPer: { value: 'unit' | 'sale'; label: string }[] = [{ value: 'unit', label: 'Por unidad' }, { value: 'sale', label: 'Por venta' }]

/* --- Look and copies ------------------------------------------------------------------------------ */
const aThemes: { value: Theme; label: string }[] = [{ value: 'auto', label: 'Automático' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }]
const sModelTheme = computed({ get: () => sTheme.value, set: (sValue: Theme) => applyTheme(sValue) })
const oFile = ref<HTMLInputElement>()
const sError = ref('')
const bWorking = ref(false)
const save = async (): Promise<void> => {
  bWorking.value = true
  try {
    const sUrl = URL.createObjectURL(await store.exportAll())
    Object.assign(document.createElement('a'), { href: sUrl, download: `stock-${today()}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(sUrl), 4000)
  } finally {
    bWorking.value = false
  }
}
const load = async (oEvent: Event): Promise<void> => {
  const oInput = oEvent.target as HTMLInputElement
  const oChosen = oInput.files?.[0]
  oInput.value = ''
  if (!oChosen) return
  sError.value = ''
  try {
    const oResult = await store.importFile(await oChosen.text())
    notify(`Añadidos ${plural(oResult.products, 'producto')} y ${plural(oResult.movements, 'movimiento')}`)
    oEmit('done')
  } catch {
    sError.value = 'Ese fichero no es una copia de Stock.'
  }
}
const dropTrial = async (): Promise<void> => {
  await store.dropTrial()
  notify('Quitado lo que venía de Notion')
}

/* --- Access --------------------------------------------------------------------------------------- */
const oAccess = reactive({ current: '', next: '', token: '', expires: '' })
const sOpen = ref<'' | 'password' | 'token' | 'code'>('')
const sCode = ref('')
const sAccessError = ref('')
const bBusy = ref(false)
const show = (sWhich: 'password' | 'token' | 'code'): void => {
  sOpen.value = sOpen.value === sWhich ? '' : sWhich
  sCode.value = sAccessError.value = ''
}
const attempt = async (fnTask: () => Promise<string>): Promise<void> => {
  sAccessError.value = ''
  bBusy.value = true
  try {
    const sDone = await fnTask()
    Object.assign(oAccess, { current: '', next: '', token: '', expires: '' })
    if (sOpen.value !== 'code') sOpen.value = ''
    notify(sDone)
  } catch (oError) {
    sAccessError.value = oError instanceof TypeError ? 'Sin conexión con GitHub.' : oError instanceof Error ? oError.message : String(oError)
  } finally {
    bBusy.value = false
  }
}
const savePassword = () =>
  attempt(async () => {
    if (oAccess.next.length < MIN_PASSWORD_LENGTH) throw new Error(`La contraseña nueva necesita ${MIN_PASSWORD_LENGTH} caracteres o más.`)
    if (!(await session.changePassword({ password: oAccess.current }, oAccess.next))) throw new Error('La contraseña actual no es correcta.')
    return 'Contraseña cambiada'
  })
const saveToken = () =>
  attempt(async () => {
    await session.replaceToken(oAccess.token.trim(), oAccess.expires || null)
    void store.sync()
    return 'Token cambiado'
  })
const renewCode = () =>
  attempt(async () => {
    const sNew = await session.newCode(oAccess.current)
    if (!sNew) throw new Error('La contraseña no es correcta.')
    sCode.value = sNew
    return 'Código nuevo. El anterior ya no sirve'
  })
const leave = async (): Promise<void> => {
  oEmit('done')
  if (bDemo) session.leaveDemo()
  else await session.logout()
}
</script>

<template>
  <div class="settings">
    <section class="stack">
      <h3>Recargo de Bizum</h3>
      <div class="pair extra">
        <MoneyInput v-model="iExtra" label="Se suma" />
        <div class="field"><span>Cómo</span><SegmentedControl v-model="sPer" :options="aPer" label="Cómo se suma" small /></div>
      </div>
    </section>

    <section v-if="oTrial.movements.length || oTrial.products.length" class="stack">
      <h3>Datos de prueba</h3>
      <p class="hint">Hay {{ plural(oTrial.products.length, 'producto') }}, {{ plural(oTrial.customers.length, 'cliente') }} y {{ plural(oTrial.movements.length, 'movimiento') }} que vienen de Notion. Al quitarlos, lo que hayas apuntado tú se queda.</p>
      <HoldButton class="alone" label="Quitar lo de Notion" @confirm="dropTrial" />
    </section>

    <section class="stack">
      <h3>Aspecto</h3>
      <SegmentedControl v-model="sModelTheme" :options="aThemes" label="Aspecto" small />
    </section>

    <section class="stack">
      <h3>Copia de tus datos</h3>
      <div class="row">
        <button type="button" class="button button--line" :class="{ 'is-loading': bWorking }" @click="save"><AppIcon name="download" :size="20" /><span>Descargar copia</span></button>
        <button type="button" class="button button--line" @click="oFile?.click()"><AppIcon name="upload" :size="20" />Añadir desde fichero</button>
      </div>
      <p class="hint">El fichero lleva también las fotos y no va cifrado.</p>
      <p v-if="sError" class="form-error" role="alert">{{ sError }}</p>
      <input ref="oFile" type="file" accept="application/json,.json" hidden @change="load" />
    </section>

    <section v-if="!bDemo" class="stack">
      <h3>Acceso</h3>
      <p class="hint">
        Los datos y las fotos están en <a :href="`https://github.com/${GITHUB_OWNER}/${DATA_REPO}`" target="_blank" rel="noopener">{{ DATA_REPO }}</a>, cifrados con AES-256.
        <template v-if="session.iTokenDaysLeft.value !== null">El token caduca en {{ session.iTokenDaysLeft.value }} días.</template>
      </p>
      <div class="row">
        <button type="button" class="button button--line" :aria-expanded="sOpen === 'password'" @click="show('password')">Contraseña</button>
        <button type="button" class="button button--line" :aria-expanded="sOpen === 'token'" @click="show('token')">Token</button>
        <button type="button" class="button button--line" :aria-expanded="sOpen === 'code'" @click="show('code')">Código de recuperación</button>
      </div>
      <form v-if="sOpen === 'password'" class="stack" @submit.prevent="savePassword">
        <label class="field"><span>Contraseña actual</span><input v-model="oAccess.current" class="input" type="password" autocomplete="current-password" /></label>
        <label class="field"><span>Contraseña nueva</span><input v-model="oAccess.next" class="input" type="password" autocomplete="new-password" /></label>
        <button type="submit" class="button button--main" :class="{ 'is-loading': bBusy }">Cambiar contraseña</button>
      </form>
      <form v-else-if="sOpen === 'token'" class="stack" @submit.prevent="saveToken">
        <label class="field"><span>Token nuevo</span><input v-model="oAccess.token" class="input" type="password" autocomplete="off" placeholder="github_pat_…" /></label>
        <label class="field"><span>Caduca el (opcional)</span><input v-model="oAccess.expires" class="input" type="date" /></label>
        <button type="submit" class="button button--main" :class="{ 'is-loading': bBusy }" :disabled="!oAccess.token">Cambiar token</button>
      </form>
      <template v-else-if="sOpen === 'code'">
        <p v-if="sCode" class="code" translate="no">{{ sCode }}</p>
        <form v-else class="stack" @submit.prevent="renewCode">
          <p class="hint">Crea un código nuevo. El que guardaste dejará de servir.</p>
          <label class="field"><span>Contraseña</span><input v-model="oAccess.current" class="input" type="password" autocomplete="current-password" /></label>
          <button type="submit" class="button button--main" :class="{ 'is-loading': bBusy }">Crear código nuevo</button>
        </form>
      </template>
      <p v-if="sAccessError" class="form-error" role="alert">{{ sAccessError }}</p>
    </section>

    <button type="button" class="button button--plain leave" @click="leave">{{ bDemo ? 'Salir del ejemplo' : 'Cerrar sesión en este dispositivo' }}</button>
  </div>
</template>

<style scoped>
.settings { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-4); }
.stack { gap: 12px; }
.extra { grid-template-columns: 2fr 3fr; }
.row .button { padding: 0 var(--s-2); }
.stack > .button { justify-self: start; }
.alone { justify-self: start; }
.button[aria-expanded='true'] { background: var(--paper-hover); }
.code { font-weight: 660; font-size: 1.1875rem; padding: 14px 16px; border-radius: var(--r-control); background: var(--ink); color: var(--on-ink); overflow-wrap: anywhere; user-select: all; }
.leave { justify-self: start; margin-left: -8px; }
</style>
