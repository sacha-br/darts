import type { TranslationKey } from '@/shared/i18n/locales/ru'
import type { TournamentFormat } from '../domain/types'

export const TOURNAMENT_FORMAT_TEXTS: Readonly<
  Record<TournamentFormat, { label: TranslationKey; hint: TranslationKey }>
> = {
  regular: { label: 'tournament_format_regular', hint: 'tournament_format_regular_hint' },
  regular_playoff: {
    label: 'tournament_format_regular_playoff',
    hint: 'tournament_format_regular_playoff_hint',
  },
  playoff: { label: 'tournament_format_playoff', hint: 'tournament_format_playoff_hint' },
}
