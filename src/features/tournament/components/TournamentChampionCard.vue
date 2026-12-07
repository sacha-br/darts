<script setup lang="ts">
import { useI18n } from '@/shared/i18n/useI18n'
import { RouteName } from '@/shared/router/routeNames'
import type { Champion, Tournament } from '../domain/types'

defineProps<{
  champion: Champion | null
  tournament: Tournament | undefined
}>()

const { t, formatDate } = useI18n()
</script>

<template>
  <section class="card shadow-sm border-0">
    <div class="card-header bg-white fw-bold">{{ t('tournament_section_champion') }}</div>

    <div v-if="!champion" class="card-body small text-muted">{{ t('champion_empty') }}</div>

    <div v-else class="card-body d-flex align-items-center gap-3">
      <span class="champion-trophy" aria-hidden="true">🏆</span>
      <div class="min-w-0">
        <div class="fw-bold fs-5 text-break">{{ champion.name }}</div>
        <div class="small text-muted">
          <template v-if="tournament">
            <RouterLink
              :to="{ name: RouteName.TournamentDetails, params: { tournamentId: tournament.id } }"
              class="text-decoration-none"
            >
              {{ t('champion_source', { name: tournament.name }) }}
            </RouterLink>
          </template>
          <div>{{ t('champion_since', { date: formatDate(champion.since) }) }}</div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.champion-trophy {
  font-size: 2rem;
  line-height: 1;
}

.min-w-0 {
  min-width: 0;
}
</style>
