<script setup lang="ts">
const mPaths = {
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  dots: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  settings: 'M5 7.5h8M17.5 7.5H19M5 16.5h1.5M11 16.5h8M15.2 9.7a2.2 2.2 0 100-4.4 2.2 2.2 0 000 4.4zM8.8 18.7a2.2 2.2 0 100-4.4 2.2 2.2 0 000 4.4z',
  trash: 'M5 7h14M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7M10.3 10.5v5.5M13.7 10.5v5.5',
  chevron: 'M7 10l5 5 5-5',
  back: 'M14.5 6l-6 6 6 6',
  next: 'M9.5 6l6 6-6 6',
  cloud: 'M7.5 18a4 4 0 01-.4-8 5.2 5.2 0 0110-.6A4.3 4.3 0 0117 18z',
  offline: 'M7.5 18a4 4 0 01-.4-8 5.2 5.2 0 0110-.6A4.3 4.3 0 0117 18zM4 4l16 16',
  alert: 'M12 4.5l8.5 15h-17zM12 10v4.2M12 16.8v.2',
  copy: 'M9 9h10v10.5H9zM15 9V4.5H5V15h4',
  download: 'M12 4.5v10M7.8 10.6L12 14.8l4.2-4.2M5 19.5h14',
  upload: 'M12 15V5M7.8 9.2L12 5l4.2 4.2M5 19.5h14',
  share: 'M12 14.5V4M8 7.6L12 3.8l4 3.8M7.5 11H5.5v9h13v-9h-2',
  search: 'M10.8 17.1a6.3 6.3 0 100-12.6 6.3 6.3 0 000 12.6zM15.4 15.4l4.6 4.6',
  camera: 'M4 8h3.6L9.2 5.5h5.6L16.4 8H20v11H4zM12 16.6a3.4 3.4 0 100-6.8 3.4 3.4 0 000 6.8z',
  turn: 'M6.5 8.5A7 7 0 1112 19a7 7 0 01-6.3-4M6.8 4.5v4.3h4.3',
  // The four places of the app
  shelf: 'M5 4.5h5.5V11H5zM13.5 4.5H19V11h-5.5zM5 13.5h5.5V20H5zM13.5 13.5H19V20h-5.5z',
  moves: 'M7.5 19V5M4 8.4L7.5 5 11 8.4M16.5 5v14M13 15.6l3.5 3.4 3.5-3.4',
  people: 'M9.2 11.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM3.5 19.2c.3-3.4 2.4-5.2 5.7-5.2s5.4 1.8 5.7 5.2M15.6 5a3.2 3.2 0 010 6M17 14.2c2.1.5 3.3 2.2 3.5 5',
  chart: 'M5 19.5V13M10 19.5V8.5M15 19.5v-8M20 19.5V4.5',
  box: 'M4.5 8L12 4.2 19.5 8v8.2L12 20l-7.5-3.8zM4.5 8L12 11.8 19.5 8M12 11.8V20',
  cash: 'M3.5 7h17v10h-17zM12 14.4a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8zM6.4 12h.01M17.6 12h.01',
  phone: 'M7.5 3.8h9v16.4h-9zM10.8 17.4h2.4',
  gift: 'M4.5 11h15v8.5h-15zM3.5 7.5h17V11h-17zM12 7.5v12M12 7.5C10.8 4.6 9.2 3.8 7.8 4.6 6.4 5.5 7 7.5 9 7.5M12 7.5c1.2-2.9 2.8-3.7 4.2-2.9 1.4.9.8 2.9-1.2 2.9',
  clock: 'M12 20a8 8 0 100-16 8 8 0 000 16zM12 7.8V12l2.8 2',
  scale: 'M5 12h14M9 7.5L5 12l4 4.5M15 7.5l4 4.5-4 4.5',
} as const
export type IconName = keyof typeof mPaths
defineProps<{ name: IconName; size?: number }>()
</script>

<template>
  <svg :width="size ?? 24" :height="size ?? 24" viewBox="0 0 24 24" fill="none" stroke="currentColor" :stroke-width="name === 'dots' ? 3 : 1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="mPaths[name]" />
  </svg>
</template>
