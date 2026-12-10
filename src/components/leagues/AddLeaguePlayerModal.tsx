import { useState } from 'react'
import { Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native'

import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { ScrollableModalBody } from '@/components/ui/ScrollableModalBody'
import { Colors } from '@/theme/colors'
import { Fonts } from '@/theme/typography'

type AddLeaguePlayerModalProps = {
  visible: boolean
  onClose: () => void
  loading?: boolean
  /** Adds a guest (a player without an account). Only the organizer can do this. */
  onSubmit: (name: string) => Promise<void>
}

export function AddLeaguePlayerModal({
  visible,
  onClose,
  loading,
  onSubmit,
}: AddLeaguePlayerModalProps) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Escribe el nombre del jugador')
      return
    }
    if (trimmed.length > 60) {
      setError('El nombre es demasiado largo (máx. 60)')
      return
    }
    setError(null)
    try {
      await onSubmit(trimmed)
      setName('')
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo añadir el jugador')
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onShow={() => {
        setError(null)
        setName('')
      }}
      onRequestClose={onClose}>
      <SafeAreaView style={styles.wrap}>
        <View style={styles.header}>
          <Text style={styles.title}>Añadir jugador</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar">
            <Text style={styles.close}>✕</Text>
          </Pressable>
        </View>
        <ScrollableModalBody>
          <Text style={styles.hint}>
            Para jugadores sin cuenta en la app. Los que tengan cuenta pueden apuntarse solos desde
            la liga.
          </Text>
          <Input
            label="Nombre"
            placeholder="Nombre del jugador"
            value={name}
            onChangeText={setName}
            error={error ?? undefined}
            autoCapitalize="words"
            maxLength={60}
          />
          <Button
            title="Añadir"
            onPress={() => void handleSubmit()}
            loading={loading}
            disabled={!name.trim()}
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
  hint: { fontSize: 14, color: Colors.textSecondary, marginBottom: 12 },
})
