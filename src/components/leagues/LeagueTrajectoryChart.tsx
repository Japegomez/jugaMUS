import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg'

import { Colors } from '@/theme/colors'
import { Fonts } from '@/theme/typography'
import { topEntityIds, type RankingHistory } from '@/utils/leagueRankingHistory'

const DEFAULT_VISIBLE = 10
const HEIGHT = 220
const PAD = { left: 28, right: 12, top: 12, bottom: 24 }
const PALETTE = [
  '#1A5F4A',
  '#2C5282',
  '#B00020',
  '#B7791F',
  '#6B46C1',
  '#DD6B20',
  '#0987A0',
  '#D53F8C',
  '#4A5568',
  '#38A169',
]

type LeagueTrajectoryChartProps = {
  history: RankingHistory
  /** Singular label for the legend, e.g. "parejas" or "jugadores". */
  entityLabel?: string
}

function buildPath(points: { x: number; y: number }[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
}

/**
 * Position-over-time chart (position 1 on top). X axis = weeks with activity.
 * Shows the top 10 by default; the rest can be toggled from the legend.
 */
export function LeagueTrajectoryChart({
  history,
  entityLabel = 'parejas',
}: LeagueTrajectoryChartProps) {
  const [width, setWidth] = useState(0)
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})

  const defaultTop = useMemo(() => new Set(topEntityIds(history, DEFAULT_VISIBLE)), [history])
  const colorById = useMemo(() => {
    const map = new Map<string, string>()
    history.series.forEach((s, i) => map.set(s.id, PALETTE[i % PALETTE.length]))
    return map
  }, [history])

  const legendOrder = useMemo(
    () =>
      [...history.series].sort(
        (a, b) =>
          (history.currentRanks[a.id] ?? Number.MAX_SAFE_INTEGER) -
          (history.currentRanks[b.id] ?? Number.MAX_SAFE_INTEGER)
      ),
    [history]
  )

  const isVisible = (id: string) => overrides[id] ?? defaultTop.has(id)
  const visibleCount = history.series.filter((s) => isVisible(s.id)).length

  if (history.weeks.length === 0) {
    return <Text style={styles.empty}>Aún no hay resultados para mostrar la trayectoria</Text>
  }

  const maxRank = Math.max(
    2,
    ...history.series.flatMap((s) => s.ranks.filter((r): r is number => r !== null))
  )
  const innerW = Math.max(0, width - PAD.left - PAD.right)
  const innerH = HEIGHT - PAD.top - PAD.bottom
  const n = history.weeks.length
  const xAt = (i: number) => PAD.left + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW)
  const yAt = (rank: number) => PAD.top + ((rank - 1) / (maxRank - 1)) * innerH

  const yTickStep = Math.max(1, Math.ceil(maxRank / 5))
  const yTicks: number[] = []
  for (let r = 1; r <= maxRank; r += yTickStep) yTicks.push(r)
  if (yTicks[yTicks.length - 1] !== maxRank) yTicks.push(maxRank)

  const xTickStep = Math.max(1, Math.ceil(n / 5))
  const xTicks = history.weeks.map((_, i) => i).filter((i) => i % xTickStep === 0)
  const lastTick = xTicks[xTicks.length - 1]
  if (lastTick !== n - 1 && n - 1 - lastTick > xTickStep / 2) xTicks.push(n - 1)

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Trayectoria semanal</Text>
      <Text style={styles.subtitle}>
        Posición por semana con partidos · {visibleCount} de {history.series.length} {entityLabel}
      </Text>

      <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg
            width={width}
            height={HEIGHT}
            accessibilityLabel="Gráfico de trayectoria en la tabla">
            {yTicks.map((r) => (
              <Line
                key={`y-${r}`}
                x1={PAD.left}
                x2={width - PAD.right}
                y1={yAt(r)}
                y2={yAt(r)}
                stroke={Colors.border}
                strokeWidth={1}
              />
            ))}
            {yTicks.map((r) => (
              <SvgText
                key={`yl-${r}`}
                x={PAD.left - 8}
                y={yAt(r) + 4}
                fontSize={11}
                fill={Colors.textSecondary}
                textAnchor="end">
                {r}
              </SvgText>
            ))}
            {xTicks.map((i) => (
              <SvgText
                key={`xl-${i}`}
                x={xAt(i)}
                y={HEIGHT - 6}
                fontSize={11}
                fill={Colors.textSecondary}
                textAnchor="middle">
                {history.weeks[i].label}
              </SvgText>
            ))}
            {history.series
              .filter((s) => isVisible(s.id))
              .map((s) => {
                const color = colorById.get(s.id) ?? Colors.primary
                const points = s.ranks
                  .map((rank, i) => (rank === null ? null : { x: xAt(i), y: yAt(rank) }))
                  .filter((p): p is { x: number; y: number } => p !== null)
                return (
                  <G key={s.id}>
                    {points.length > 1 ? (
                      <Path
                        d={buildPath(points)}
                        stroke={color}
                        strokeWidth={2}
                        fill="none"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    ) : null}
                    {points.map((p, i) => (
                      <Circle key={i} cx={p.x} cy={p.y} r={3} fill={color} />
                    ))}
                  </G>
                )
              })}
          </Svg>
        ) : (
          <View style={{ height: HEIGHT }} />
        )}
      </View>

      <View style={styles.legend}>
        {legendOrder.map((s) => {
          const on = isVisible(s.id)
          const color = colorById.get(s.id) ?? Colors.primary
          const rank = history.currentRanks[s.id]
          return (
            <Pressable
              key={s.id}
              onPress={() => setOverrides((prev) => ({ ...prev, [s.id]: !on }))}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${on ? 'Ocultar' : 'Mostrar'} ${s.name}`}
              style={[styles.chip, on && { borderColor: color }]}>
              <View style={[styles.dot, { backgroundColor: on ? color : Colors.border }]} />
              <Text style={[styles.chipText, !on && styles.chipTextOff]} numberOfLines={1}>
                {rank !== undefined ? `${rank}. ` : ''}
                {s.name}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { marginTop: 20 },
  title: { fontSize: 15, fontFamily: Fonts.semiBold, color: Colors.textPrimary },
  subtitle: { fontSize: 12, color: Colors.textSecondary, marginTop: 2, marginBottom: 8 },
  empty: { color: Colors.textSecondary, fontStyle: 'italic', paddingVertical: 12 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: 12, fontFamily: Fonts.medium, color: Colors.textPrimary, flexShrink: 1 },
  chipTextOff: { color: Colors.textSecondary },
})
