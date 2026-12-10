import { StyleSheet, Text } from 'react-native'

import { Colors } from '@/theme/colors'
import { Fonts } from '@/theme/typography'

type RankDeltaProps = {
  /** Positions gained (+) or lost (-); null/undefined renders nothing (no comparison yet). */
  delta: number | null | undefined
}

export function rankDeltaLabel(delta: number): string {
  if (delta === 0) return 'Mantiene su posición'
  const places = Math.abs(delta)
  const noun = places === 1 ? 'puesto' : 'puestos'
  return `${delta > 0 ? 'Sube' : 'Baja'} ${places} ${noun}`
}

/** ▲n / ▼n / – indicator of weekly position change. */
export function RankDelta({ delta }: RankDeltaProps) {
  if (delta === null || delta === undefined) return null

  const color = delta > 0 ? Colors.primary : delta < 0 ? Colors.danger : Colors.textSecondary
  const text = delta > 0 ? `▲${delta}` : delta < 0 ? `▼${Math.abs(delta)}` : '–'

  return (
    <Text style={[styles.text, { color }]} accessibilityLabel={rankDeltaLabel(delta)}>
      {text}
    </Text>
  )
}

const styles = StyleSheet.create({
  text: { fontSize: 12, fontFamily: Fonts.semiBold, textAlign: 'center' },
})
