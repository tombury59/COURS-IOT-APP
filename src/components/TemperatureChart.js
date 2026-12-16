import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { COLORS, TYPE } from '../theme/tokens';
import { fmtTemp, fmtTime } from '../utils/format';

// Smooth SVG path (Catmull-Rom converted to cubic Bezier).
function buildSmoothPath(coords) {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

// Temperature curve with the allowed range as a band. Screen readers get a
// one-sentence summary instead of the drawing.
export default function TemperatureChart({ points = [], min, max, height = 180, title = 'Évolution' }) {
  const [w, setW] = useState(0);
  const padL = 34;
  const padR = 8;
  const padT = 8;
  const padB = 22;

  const valid = points.filter((p) => typeof p.value === 'number' && !Number.isNaN(p.value));
  const values = valid.map((p) => p.value);
  const n = values.length;
  const dataMin = n ? Math.min(...values) : min;
  const dataMax = n ? Math.max(...values) : max;

  const yMin = Math.min(dataMin, min) - 1;
  const yMax = Math.max(dataMax, max) + 1;
  const innerW = Math.max(0, w - padL - padR);
  const innerH = height - padT - padB;
  const xOf = (i) => padL + (n <= 1 ? innerW : (i / (n - 1)) * innerW);
  const yOf = (v) => padT + (1 - (v - yMin) / (yMax - yMin)) * innerH;

  const coords = valid.map((p, i) => ({ x: xOf(i), y: yOf(p.value) }));
  const last = valid[n - 1];
  const lastOk = last && last.value >= min && last.value <= max;
  const stroke = lastOk ? COLORS.accent : COLORS.danger;
  const outCount = values.filter((v) => v < min || v > max).length;
  // Measures replayed by the device queue after an outage: drawn as distinct dots.
  const replayCoords = coords.filter((_, i) => valid[i].replay);
  const replayCount = replayCoords.length;

  const summary = n
    ? `${title} : ${n} mesures de ${fmtTime(valid[0].at)} à ${fmtTime(last.at)}, minimum ${fmtTemp(dataMin)} degrés, maximum ${fmtTemp(dataMax)} degrés, ${outCount} hors plage${replayCount ? `, dont ${replayCount} rattrapées après une coupure` : ''}.`
    : `${title} : aucune mesure pour le moment.`;

  return (
    <View style={styles.wrap} accessible accessibilityRole="image" accessibilityLabel={summary}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {n > 0 && (
          <Text style={styles.range}>
            {`de ${fmtTemp(dataMin)} à ${fmtTemp(dataMax)} °C`}
          </Text>
        )}
      </View>

      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}>
        {w > 0 && n > 0 && (
          <Svg width={w} height={height}>
            <Rect x={padL} y={yOf(max)} width={innerW} height={Math.max(0, yOf(min) - yOf(max))} fill={COLORS.okSoft} />
            <Line x1={padL} x2={padL + innerW} y1={yOf(max)} y2={yOf(max)} stroke={COLORS.ok} strokeWidth={1} />
            <Line x1={padL} x2={padL + innerW} y1={yOf(min)} y2={yOf(min)} stroke={COLORS.ok} strokeWidth={1} />
            <Line x1={padL} x2={padL + innerW} y1={padT + innerH} y2={padT + innerH} stroke={COLORS.line} strokeWidth={1} />
            <SvgText x={0} y={yOf(max) + 4} fontSize={12} fill={COLORS.ok}>{`${max}°`}</SvgText>
            <SvgText x={0} y={yOf(min) + 4} fontSize={12} fill={COLORS.ok}>{`${min}°`}</SvgText>
            {n >= 2 && (
              <Path d={buildSmoothPath(coords)} fill="none" stroke={stroke} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            )}
            {replayCoords.map((c, i) => (
              <Circle key={i} cx={c.x} cy={c.y} r={3.5} fill={COLORS.warn} stroke={COLORS.card} strokeWidth={1} />
            ))}
            <Circle cx={coords[n - 1].x} cy={coords[n - 1].y} r={4} fill={stroke} stroke={COLORS.card} strokeWidth={2} />
            {n >= 2 && (
              <SvgText x={padL} y={height - 4} fontSize={12} fill={COLORS.inkSoft}>{fmtTime(valid[0].at)}</SvgText>
            )}
            <SvgText x={padL + innerW} y={height - 4} fontSize={12} fill={COLORS.inkSoft} textAnchor="end">
              {fmtTime(last.at)}
            </SvgText>
          </Svg>
        )}
        {n === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>La courbe apparaîtra dès la première mesure.</Text>
          </View>
        )}
      </View>
      {replayCount > 0 && (
        <View style={styles.legend} importantForAccessibility="no-hide-descendants">
          <View style={styles.legendDot} />
          <Text style={styles.legendText}>Mesures rattrapées après une coupure</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {},
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, gap: 8 },
  title: { ...TYPE.section, color: COLORS.ink },
  range: { ...TYPE.caption, color: COLORS.inkSoft, fontVariant: ['tabular-nums'] },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { ...TYPE.caption, color: COLORS.inkSoft },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  legendDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.warn },
  legendText: { ...TYPE.caption, color: COLORS.inkSoft },
});
