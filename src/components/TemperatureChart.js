import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { COLORS, RADII } from '../theme/tokens';

// Construit un chemin SVG lisse (courbe de Catmull-Rom convertie en Bezier cubique).
function buildSmoothPath(coords) {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  if (coords.length === 2) {
    return `M ${coords[0].x} ${coords[0].y} L ${coords[1].x} ${coords[1].y}`;
  }

  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function fmtShortTime(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function TemperatureChart({ points = [], min, max, height = 216, title = 'COURBE THERMIQUE' }) {
  const [w, setW] = useState(0);

  const padL = 38;
  const padR = 16;
  const padT = 16;
  const padB = 26;

  const validPoints = points.filter((p) => typeof p.value === 'number' && !Number.isNaN(p.value));
  const values = validPoints.map((p) => p.value);
  const n = values.length;

  const dataMin = n ? Math.min(...values) : min;
  const dataMax = n ? Math.max(...values) : max;
  const dataAvg = n ? values.reduce((acc, v) => acc + v, 0) / n : null;

  let yMin = Math.min(dataMin, min) - 1;
  let yMax = Math.max(dataMax, max) + 1;
  if (yMin === yMax) {
    yMin -= 1;
    yMax += 1;
  }

  const innerW = Math.max(0, w - padL - padR);
  const innerH = height - padT - padB;

  const xOf = (i) => padL + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const yOf = (v) => padT + (1 - (v - yMin) / (yMax - yMin)) * innerH;

  const coords = validPoints.map((p, i) => ({ x: xOf(i), y: yOf(p.value) }));
  const linePath = buildSmoothPath(coords);
  const areaPath =
    n >= 2
      ? `${linePath} L ${coords[n - 1].x.toFixed(2)} ${(padT + innerH).toFixed(2)} L ${coords[0].x.toFixed(2)} ${(padT + innerH).toFixed(2)} Z`
      : '';

  const last = validPoints[n - 1];
  const lastInRange = last && last.value >= min && last.value <= max;
  const strokeColor = lastInRange ? COLORS.primary : COLORS.danger;

  const firstTime = validPoints[0]?.at;
  const midTime = validPoints[Math.floor(n / 2)]?.at;
  const lastTime = last?.at;

  return (
    <View style={styles.wrap} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="pulse-outline" size={14} color={COLORS.primary} />
          <Text style={styles.headerTitle}>{title}</Text>
        </View>
        <View style={styles.legend}>
          <View style={styles.legendDot} />
          <Text style={styles.legendText}>Cible {min}–{max}°C</Text>
        </View>
      </View>

      {n > 0 && (
        <View style={styles.statsStrip}>
          <View style={styles.statChip}>
            <Text style={styles.statLabel}>MIN</Text>
            <Text style={styles.statVal}>{dataMin.toFixed(1)}°</Text>
          </View>
          <View style={styles.statChip}>
            <Text style={styles.statLabel}>MOY</Text>
            <Text style={styles.statVal}>{dataAvg.toFixed(1)}°</Text>
          </View>
          <View style={styles.statChip}>
            <Text style={styles.statLabel}>MAX</Text>
            <Text style={styles.statVal}>{dataMax.toFixed(1)}°</Text>
          </View>
        </View>
      )}

      {w > 0 && n > 0 && (
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={strokeColor} stopOpacity="0.32" />
              <Stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </LinearGradient>
            <LinearGradient id="safeZoneGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={COLORS.success} stopOpacity="0.14" />
              <Stop offset="100%" stopColor={COLORS.success} stopOpacity="0.06" />
            </LinearGradient>
          </Defs>

          {/* Grille horizontale legere */}
          <Line
            x1={padL}
            y1={padT}
            x2={padL + innerW}
            y2={padT}
            stroke="rgba(148, 163, 184, 0.08)"
            strokeWidth={1}
          />
          <Line
            x1={padL}
            y1={padT + innerH}
            x2={padL + innerW}
            y2={padT + innerH}
            stroke="rgba(148, 163, 184, 0.12)"
            strokeWidth={1}
          />

          {/* Bande de la plage metier */}
          <Rect
            x={padL}
            y={yOf(max)}
            width={innerW}
            height={Math.max(0, yOf(min) - yOf(max))}
            fill="url(#safeZoneGrad)"
            rx={4}
          />
          <Line
            x1={padL}
            y1={yOf(max)}
            x2={padL + innerW}
            y2={yOf(max)}
            stroke={COLORS.success}
            strokeOpacity={0.45}
            strokeWidth={1}
            strokeDasharray="4 4"
          />
          <Line
            x1={padL}
            y1={yOf(min)}
            x2={padL + innerW}
            y2={yOf(min)}
            stroke={COLORS.success}
            strokeOpacity={0.45}
            strokeWidth={1}
            strokeDasharray="4 4"
          />

          {/* Axes Y */}
          <SvgText x={8} y={yOf(max) + 4} fontSize={10} fontWeight="700" fill={COLORS.success}>
            {`${max}°`}
          </SvgText>
          <SvgText x={8} y={yOf(min) + 4} fontSize={10} fontWeight="700" fill={COLORS.success}>
            {`${min}°`}
          </SvgText>
          <SvgText x={8} y={padT + 8} fontSize={10} fill={COLORS.textMuted}>
            {`${yMax.toFixed(0)}°`}
          </SvgText>
          <SvgText x={8} y={padT + innerH} fontSize={10} fill={COLORS.textMuted}>
            {`${yMin.toFixed(0)}°`}
          </SvgText>

          {/* Aire degradee + Courbe lisse */}
          {n >= 2 && <Path d={areaPath} fill="url(#areaGrad)" />}
          {n >= 2 && (
            <Path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth={2.75}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Point actuel avec double halo */}
          {last && (
            <>
              <Circle
                cx={coords[n - 1].x}
                cy={coords[n - 1].y}
                r={10}
                fill={strokeColor}
                opacity={0.18}
              />
              <Circle
                cx={coords[n - 1].x}
                cy={coords[n - 1].y}
                r={4.5}
                fill={strokeColor}
                stroke={COLORS.surface}
                strokeWidth={2}
              />
            </>
          )}

          {/* Labels X temporels */}
          {n >= 2 && firstTime && (
            <SvgText x={padL} y={height - 6} fontSize={10} fill={COLORS.textMuted} textAnchor="start">
              {fmtShortTime(firstTime)}
            </SvgText>
          )}
          {n >= 5 && midTime && (
            <SvgText
              x={padL + innerW / 2}
              y={height - 6}
              fontSize={10}
              fill={COLORS.textMuted}
              textAnchor="middle"
            >
              {fmtShortTime(midTime)}
            </SvgText>
          )}
          {n >= 1 && lastTime && (
            <SvgText
              x={n === 1 ? padL + innerW / 2 : padL + innerW}
              y={height - 6}
              fontSize={10}
              fontWeight="600"
              fill={COLORS.textSecondary}
              textAnchor={n === 1 ? 'middle' : 'end'}
            >
              {fmtShortTime(lastTime)}
            </SvgText>
          )}
        </Svg>
      )}

      {n === 0 && (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIcon}>
            <Ionicons name="analytics-outline" size={22} color={COLORS.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>En attente de télémétrie</Text>
          <Text style={styles.empty}>La courbe s'affichera dès réception des premières mesures.</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingTop: 16,
    paddingBottom: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 1,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    gap: 5,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 2,
    backgroundColor: COLORS.success,
  },
  legendText: {
    fontSize: 10.5,
    color: COLORS.success,
    fontWeight: '700',
  },
  statsStrip: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 6,
  },
  statChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.08)',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  statVal: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  emptyBox: {
    paddingVertical: 40,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  empty: {
    color: COLORS.textMuted,
    fontSize: 12.5,
    textAlign: 'center',
  },
});
