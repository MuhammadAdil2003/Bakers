import { LinearGradient } from 'expo-linear-gradient';
import { ChefHat } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** Shared palette matching the Home & Products screens. */
export const Bakery = {
  plumDark: '#3A275C',
  plum: '#7046A5',
  accent: '#9E55E8',
  ink: '#292536',
  muted: '#756390',
  subtle: '#817B8D',
  lilac: '#EEE8F5',
  border: '#F1ECF5',
  divider: '#E4D9EA',
  watermark: '#B5A2CC',
  background: '#FAF8FC',
  card: '#FFFFFF',
  danger: '#E5484D',
  success: '#2E9E5B',
  serif: 'serif',
} as const;

export const bakeryCardShadow = {
  shadowColor: '#3B2952',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 3,
} as const;

interface BakeryHeaderProps {
  title: string;
  subtitle?: string;
  /** Small text shown above the title (like the Home greeting). */
  eyebrow?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Colour of the wave — should match the page background below the header. */
  waveColor?: string;
}

export function BakeryHeader({
  title,
  subtitle,
  eyebrow,
  left,
  right,
  children,
  style,
  waveColor = Bakery.background,
}: BakeryHeaderProps) {
  return (
    <LinearGradient
      colors={[Bakery.plumDark, Bakery.plum]}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={[styles.header, style]}
    >
      <ChefHat size={160} color={Bakery.watermark} strokeWidth={1.1} style={styles.watermark} />
      <View style={styles.row}>
        {left}
        <View style={styles.titleWrap}>
          {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children ? <View style={styles.children}>{children}</View> : null}
      <Svg width="100%" height={30} viewBox="0 0 400 30" preserveAspectRatio="none" style={styles.wave}>
        <Path d="M0 2 C54 38 102 23 157 16 C220 8 284 31 342 27 C366 26 387 17 400 6 L400 30 L0 30 Z" fill={waveColor} />
      </Svg>
    </LinearGradient>
  );
}

/** Round translucent icon button used inside the header. */
export function HeaderIconButton({ children }: { children: React.ReactNode }) {
  return <View style={styles.iconCircle}>{children}</View>;
}

export const headerIconStyle: ViewStyle = {
  width: 40,
  height: 40,
  borderRadius: 20,
  backgroundColor: 'rgba(255,255,255,0.14)',
  alignItems: 'center',
  justifyContent: 'center',
};

/** Section title with the purple accent bar, as on Home. */
export function BakerySectionTitle({ title, right, style }: { title: string; right?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.sectionRow, style]}>
      <View style={styles.sectionGroup}>
        <View style={styles.sectionAccent} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 16,
    paddingBottom: 34,
    position: 'relative',
    overflow: 'hidden',
  },
  watermark: {
    position: 'absolute',
    top: -22,
    right: 30,
    opacity: 0.2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
    gap: 12,
  },
  titleWrap: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 14,
    color: '#EEE8F5',
    fontFamily: 'serif',
    marginBottom: 2,
  },
  title: {
    fontSize: 23,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'serif',
  },
  subtitle: {
    fontSize: 13,
    color: '#E4D9EE',
    fontFamily: 'serif',
    marginTop: 4,
  },
  children: {
    paddingHorizontal: 18,
    marginTop: 14,
  },
  wave: {
    position: 'absolute',
    left: 0,
    bottom: -1,
  },
  iconCircle: headerIconStyle,
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  sectionAccent: {
    width: 4,
    height: 24,
    borderRadius: 2,
    backgroundColor: '#9E55E8',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
  },
});

