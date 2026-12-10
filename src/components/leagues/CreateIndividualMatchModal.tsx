import { useState } from 'react'
import { Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native'

import { Button } from '@/components/ui/Button'
import { ScrollableModalBody } from '@/components/ui/ScrollableModalBody'
import { displayLeaguePlayerName, type LeaguePlayerRow } from '@/services/leagues.service'
import { Colors } from '@/theme/colors'
import { Fonts } from '@/theme/typography'
import { nextTeamAssignment, type MatchTeam as Team } from '@/utils/leagueMatchTeams'

type CreateIndividualMatchModalProps = {
  visible: boolean
  onClose: () => void
  players: LeaguePlayerRow[]
  loading?: boolean
  onSubmit: (teamA: [string, string], teamB: [string, string]) => Promise<void>
}

export function CreateIndividualMatchModal({
  visible,
  onClose,
  players,
  loading,
  onSubmit,
}: CreateIndividualMatchModalProps) {
  const [rawAssignment, setAssignment] = useState<Record<string, Team>>({})
  const [error, setError] = useState<string | null>(null)

  // Ignore players that were removed from the league while the modal was open.
  const assignment = Object.fromEntries(
    Object.entries(rawAssignment).filter(([id]) => players.some((p) => p.id === id))
  ) as Record<string, Team>

  const teamA = players.filter((p) => assignment[p.id] === 'A').map((p) => p.id)
  const teamB = players.filter((p) => assignment[p.id] === 'B').map((p) => p.id)
  const ready = teamA.length === 2 && teamB.length === 2

  const toggle = (playerId: string) => {
    setAssignment(() => {
      const prev = assignment
      const counts = {
        A: Object.entries(prev).filter(([id, t]) => t === 'A' && id !== playerId).length,
        B: Object.entries(prev).filter(([id, t]) => t === 'B' && id !== playerId).length,
      }
      const next = nextTeamAssignment(prev[playerId], counts)
      const copy = { ...prev }
      if (next) copy[playerId] = next
      else delete copy[playerId]
      return copy
    })
  }

  const handleSubmit = async () => {
    if (!ready) {
      setError('Elige 2 jugadores para cada equipo')
      return
    }
    setError(null)
    try {
      await onSubmit([teamA[0], teamA[1]], [teamB[0], teamB[1]])
      setAssignment({})
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el partido')
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onShow={() => {
        setError(null)
        setAssignment({})
      }}
      onRequestClose={onClose}>
      <SafeAreaView style={styles.wrap}>
        <View style={styles.header}>
          <Text style={styles.title}>Registrar partido</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar">
            <Text style={styles.close}>✕</Text>
          </Pressable>
        </View>
        <ScrollableModalBody>
          <Text style={styles.hint}>
            Toca a cada jugador para asignarlo al equipo A, al equipo B o quitarlo. Cada equipo
            necesita 2 jugadores.
          </Text>
          <Text style={styles.summary}>
            Equipo A: {teamA.length}/2 · Equipo B: {teamB.length}/2
          </Text>
          {players.map((player) => {
            const team = assignment[player.id]
            return (
              <Pressable
                key={player.id}
                style={[styles.option, team && styles.optionSelected]}
                onPress={() => toggle(player.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: Boolean(team) }}
                accessibilityLabel={`${displayLeaguePlayerName(player)}: ${
                  team ? `equipo ${team}` : 'sin equipo'
                }`}>
                <Text style={[styles.optionText, team && styles.optionTextSelected]}>
                  {displayLeaguePlayerName(player)}
                </Text>
                <Text style={[styles.badge, team && styles.badgeSelected]}>
                  {team ? `Equipo ${team}` : '—'}
                </Text>
              </Pressable>
            )
          })}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            title="Registrar partido"
            onPress={() => void handleSubmit()}
            loading={loading}
            disabled={!ready}
          />
        </ScrollableModalBody>
      </SafeAreaView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { fontSize: 18, fontFamily: Fonts.bold, color: Colors.textPrimary },
  close: { fontSize: 20, color: Colors.textSecondary, padding: 4 },
  hint: { fontSize: 14, color: Colors.textSecondary, marginBottom: 8 },
  summary: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    backgroundColor: Colors.surface,
  },
  optionSelected: { borderColor: Colors.primary },
  optionText: { flex: 1, fontSize: 15, fontFamily: Fonts.semiBold, color: Colors.textPrimary },
  optionTextSelected: { color: Colors.primary },
  badge: { fontSize: 12, color: Colors.textSecondary },
  badgeSelected: { color: Colors.primary, fontFamily: Fonts.semiBold },
  error: { color: Colors.danger, marginBottom: 8 },
})
