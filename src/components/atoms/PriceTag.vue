<script setup lang="ts">
/* A label from a price gun: the notches at the sides are the cuts that keep it from being peeled off. */
import { computed } from 'vue'
import { sayMoney, type Cents } from '../../domain/money'

const oProps = defineProps<{ price: Cents }>()
const aParts = computed(() => sayMoney(oProps.price).split(/\s/))
</script>

<template>
  <span class="tag figure">{{ aParts[0] }}<small>{{ aParts[1] }}</small></span>
</template>

<style scoped>
.tag {
  --notch: 3px;
  display: inline-flex; align-items: baseline; gap: 2px; padding: 5px 10px 4px; font-size: 1.5rem; background: var(--tag); color: var(--tag-ink); border-radius: 3px;
  mask: radial-gradient(circle var(--notch) at 0 50%, transparent 96%, #000) left / 51% 100% no-repeat, radial-gradient(circle var(--notch) at 100% 50%, transparent 96%, #000) right / 51% 100% no-repeat;
}
.tag small { font-size: 0.72em; }
</style>
