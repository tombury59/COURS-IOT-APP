import Svg, { Circle, G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { COLORS } from '../theme/tokens';

// Pharmacy fridge drawing that mirrors the real state: the top display shows the
// current reading in the status colour, and the glass door swings open when the
// door sensor reports it open. Decorative: the parent card already reads the
// state out loud for screen readers.
const GLASS = '#E6F2F8';
const GLASS_EDGE = '#9FC3D6';
const BODY_EDGE = '#C9D3DD';
// The display is dark: status colours are lightened so they stay readable on it.
const DISPLAY_COLOR = {
  [COLORS.ok]: '#7EE2A8',
  [COLORS.warn]: '#FFD27A',
  [COLORS.danger]: '#FF8A80',
};

function Shelf({ y }) {
  return <Line x1={14} y1={y} x2={86} y2={y} stroke={GLASS_EDGE} strokeWidth={1.5} />;
}

// Medicine on the shelves: vials (rounded, coloured cap) and boxes (label stripe).
function Vial({ x, y, cap }) {
  return (
    <G>
      <Rect x={x} y={y - 14} width={7} height={14} rx={2} fill="#FFFFFF" stroke={BODY_EDGE} strokeWidth={0.8} />
      <Rect x={x} y={y - 17} width={7} height={4} rx={1} fill={cap} />
    </G>
  );
}
function Box({ x, y, w = 14, h = 11, label }) {
  return (
    <G>
      <Rect x={x} y={y - h} width={w} height={h} rx={1.5} fill="#FFFFFF" stroke={BODY_EDGE} strokeWidth={0.8} />
      <Rect x={x} y={y - h + 3} width={w} height={3} fill={label} />
    </G>
  );
}

export function FridgeIllustration({ width = 84, temp, tone = COLORS.accent, doorOpen = false }) {
  const height = (width * 152) / 112;
  const display = typeof temp === 'number' ? `${temp.toFixed(1).replace('.', ',')}°` : '--';
  return (
    <Svg width={width} height={height} viewBox="0 0 112 152" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* body */}
      <Rect x={4} y={4} width={92} height={140} rx={10} fill="#FFFFFF" stroke={BODY_EDGE} strokeWidth={2} />
      {/* top panel: green pharmacy cross + temperature display */}
      <Rect x={4} y={4} width={92} height={24} rx={10} fill="#EEF1F4" />
      <Rect x={4} y={18} width={92} height={10} fill="#EEF1F4" />
      <Rect x={13} y={13} width={10} height={4} rx={1} fill={COLORS.ok} />
      <Rect x={16} y={10} width={4} height={10} rx={1} fill={COLORS.ok} />
      <Rect x={50} y={9} width={38} height={15} rx={3} fill={COLORS.ink} />
      <SvgText x={69} y={20.5} fontSize={10} fontWeight="700" fill={DISPLAY_COLOR[tone] ?? '#FFFFFF'} textAnchor="middle">
        {display}
      </SvgText>

      {/* interior */}
      <Rect x={10} y={32} width={80} height={106} rx={5} fill={doorOpen ? '#F7FAFC' : GLASS} stroke={GLASS_EDGE} strokeWidth={1.5} />
      <Shelf y={60} />
      <Shelf y={86} />
      <Shelf y={112} />
      <Vial x={16} y={60} cap={COLORS.accent} />
      <Vial x={26} y={60} cap={COLORS.accent} />
      <Box x={38} y={60} label={COLORS.ok} />
      <Vial x={58} y={60} cap={COLORS.danger} />
      <Box x={68} y={60} w={14} label={COLORS.accent} />
      <Box x={16} y={86} w={18} h={13} label={COLORS.warn} />
      <Box x={38} y={86} label={COLORS.ok} />
      <Vial x={58} y={86} cap={COLORS.ok} />
      <Vial x={68} y={86} cap={COLORS.ok} />
      <Vial x={78} y={86} cap={COLORS.ok} />
      <Box x={16} y={112} w={22} h={12} label={COLORS.accent} />
      <Vial x={44} y={112} cap={COLORS.warn} />
      <Box x={56} y={112} w={18} label={COLORS.danger} />
      <Box x={16} y={134} w={30} h={14} label={COLORS.ok} />
      <Box x={52} y={134} w={30} h={14} label={COLORS.accent} />

      {doorOpen ? (
        // door swung open towards the viewer, hinged on the right edge
        <G>
          <Polygon points="96,30 108,24 108,146 96,140" fill={GLASS} stroke={GLASS_EDGE} strokeWidth={1.5} />
          <Rect x={103} y={66} width={2.5} height={26} rx={1.2} fill="#8296A8" />
        </G>
      ) : (
        <G>
          {/* reflection on the closed glass door */}
          <Line x1={20} y1={128} x2={44} y2={40} stroke="#FFFFFF" strokeWidth={3} strokeOpacity={0.7} />
          <Rect x={84} y={70} width={3} height={28} rx={1.5} fill="#8296A8" />
        </G>
      )}
      {/* feet */}
      <Rect x={14} y={144} width={10} height={5} rx={1.5} fill={BODY_EDGE} />
      <Rect x={76} y={144} width={10} height={5} rx={1.5} fill={BODY_EDGE} />
      {doorOpen && <Circle cx={100} cy={14} r={5} fill={COLORS.danger} />}
    </Svg>
  );
}
