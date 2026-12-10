import { StyleSheet, Text, View } from 'react-native'

import { RankDelta } from '@/components/leagues/RankDelta'
import { Colors } from '@/theme/colors'
import { Fonts } from '@/theme/typography'
import type { IndividualStandingRow } from '@/utils/leagueIndividualStandings'

type IndividualStandingsTableProps = {
  rows: IndividualStandingRow[]
  emptyLabel?: string
  /** Weekly position change per player id (see useLeagueRankingHistory). */
  deltas?: Record<string, number | null>
}

const STAT_COLUMNS = ['PJ', 'PG', 'Pts'] as const

/** Individual league ranking: points first; matches played and wins shown for context. */
export function IndividualStandingsTable({
  rows,
  emptyLabel = 'Aún no hay jugadores',
  deltas,
}: IndividualStandingsTableProps) {
  if (rows.length === 0) {
    return <Text style={styles.empty}>{emptyLabel}</Text>
  }

  return (
    <View style={styles.list}>
      <View style={styles.headerRow}>
        <Text style={[styles.headerCell, styles.rankCell]}>#</Text>
        {deltas ? <Text style={[styles.headerCell, styles.deltaCell]}> </Text> : null}
        <Text style={[styles.headerCell, styles.nameCell]}>Jugador</Text>
        {STAT_COLUMNS.map((label) => (
          <Text key={label} style={[styles.headerCell, styles.statCell]}>
            {label}
          </Text>
        ))}
      </View>

      {rows.map((row) => {
        const isPodium = row.rank <= 3 && row.played > 0
        return (
          <View key={row.playerId} style={[styles.row, isPodium && styles.rowPodium]}>
            <Text
              style={[
                styles.cell,
                styles.rankCell,
                styles.rankText,
                isPodium && styles.rankPodium,
              ]}>
              {row.rank}
            </Text>
            {deltas ? (
              <View style={styles.deltaCell}>
                <RankDelta delta={deltas[row.playerId]} />
              </View>
            ) : null}
            <Text style={[styles.cell, styles.nameCell]} numberOfLines={1}>
              {row.name}
            </Text>
            <Text style={[styles.cell, styles.statCell]}>{row.played}</Text>
            <Text style={[styles.cell, styles.statCell, styles.wins]}>{row.wins}</Text>
            <Text style={[styles.cell, styles.statCell, styles.points]}>{row.points}</Text>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  empty: {
    color: Colors.textSecondary,
    fontStyle: 'italic',
    paddingVertical: 12,
    textAlign: 'center',
  },
  list: { gap: 6 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  headerCell: {
    fontSize: 11,
    fontFamily: Fonts.bold,
    color: Colors.textSecondary,
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  rowPodium: { borderColor: Colors.primary, borderWidth: 1 },
  cell: {
    fontSize: 14,
    color: Colors.textPrimary,
    fontFamily: Fonts.regular,
    textAlign: 'center',
  },
  rankCell: { width: 28 },
  deltaCell: { width: 34, alignItems: 'center', justifyContent: 'center' },
  statCell: { width: 36 },
  rankText: { fontFamily: Fonts.bold, color: Colors.textSecondary },
  rankPodium: { color: Colors.primary, fontSize: 16 },
  nameCell: {
    flex: 1,
    minWidth: 0,
    textAlign: 'left',
    paddingHorizontal: 8,
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  wins: { color: Colors.primary, fontFamily: Fonts.semiBold },
  points: { color: Colors.primary, fontFamily: Fonts.bold },
})
