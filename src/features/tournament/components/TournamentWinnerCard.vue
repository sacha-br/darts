<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/shared/i18n/useI18n'
import type { TournamentWinner } from '../domain/types'

const props = defineProps<{
  name: string
  decidedBy: TournamentWinner['decidedBy']
  finishedAt: string
  points: number | null
}>()

const { t, formatDate } = useI18n()

const meta = computed(() => {
  const date = formatDate(props.finishedAt)
  return props.decidedBy === 'standings' && props.points !== null
    ? t('winner_meta_standings', { points: props.points, date })
    : t('winner_meta_playoff', { date })
})
</script>

<template>
  <section class="winner-card card border-0 shadow-sm text-center">
    <div class="card-body py-4">
      <div class="winner-trophy" aria-hidden="true">🏆</div>
      <div class="small fw-bold text-uppercase winner-label">{{ t('winner_title') }}</div>
      <h3 class="fw-bold mb-1">{{ name }}</h3>
      <p class="small mb-0">{{ meta }}</p>
    </div>
  </section>
</template>

<style scoped>
.winner-card {
  background: #fff9e6;
  border: 1px solid #ffeeba !important;
  color: #856404;
}

.winner-trophy {
  font-size: 3rem;
  line-height: 1;
  margin-bottom: 0.5rem;
}

.winner-label {
  letter-spacing: 0.08em;
}
</style>
