import '@/global.css';
import { Platform } from 'react-native';

export const Theme = {
  colors: {
    primary: '#5c51f3', // BakeCraft primary purple
    secondary: '#9d94ff', // Light purple
    accent: '#5c51f3',
    
    // Status colors
    success: '#28a745',
    warning: '#f97316',
    danger: '#ef4444',
    info: '#3b82f6',

    // Themes
    light: {
      text: '#1c1b24', // Dark text
      textSecondary: '#7a798a', // Muted text
      textMuted: '#a09ebd', // Lighter muted
      background: '#f4f3ff', // Light lilac background
      card: '#ffffff',
      border: '#e2e0ff',
      input: '#eeeeff',
      notification: '#ef4444',
      primary: '#5c51f3',
      success: '#28a745',
      warning: '#f97316',
      danger: '#ef4444',
      info: '#3b82f6',
    },
    dark: {
      text: '#ffffff',
      textSecondary: '#a09ebd',
      textMuted: '#7a798a',
      background: '#12111a', // Deep dark theme matching same palette
      card: '#1c1b24',
      border: '#2c2a3d',
      input: '#222030',
      notification: '#ef4444',
      primary: '#9d94ff',
      success: '#28a745',
      warning: '#f97316',
      danger: '#ef4444',
      info: '#3b82f6',
    }
  },
  
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
  },

  borderRadius: {
    xs: 6,
    sm: 8, // Matching radius-sm
    md: 12, // Matching radius-md
    lg: 16, // Matching radius-lg
    xl: 24, // Matching radius-xl
    full: 9999,
  },

  shadows: Platform.select({
    ios: {
      sm: { shadowColor: '#5c51f3', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 4 },
      md: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 16 },
      lg: { shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 24 },
    },
    android: {
      sm: { elevation: 2 },
      md: { elevation: 6 },
      lg: { elevation: 12 },
    },
    web: {
      sm: '0 2px 4px rgba(92, 81, 243, 0.08)',
      md: '0 4px 16px rgba(0, 0, 0, 0.15)',
      lg: '0 10px 24px rgba(0, 0, 0, 0.2)',
    },
    default: {}
  }),

  fonts: Platform.select({
    ios: {
      sans: 'DM Sans',
      sansBold: 'DM Sans',
      serif: 'Georgia',
      mono: 'Courier',
    },
    default: {
      sans: 'sans-serif',
      sansBold: 'sans-serif-condensed',
      serif: 'serif',
      mono: 'monospace',
    },
    web: {
      sans: 'DM Sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      sansBold: 'DM Sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      serif: 'Georgia, serif',
      mono: 'monospace',
    },
  })
} as const;

export const Colors = {
  light: {
    text: Theme.colors.light.text,
    background: Theme.colors.light.background,
    backgroundElement: Theme.colors.light.card,
    backgroundSelected: Theme.colors.light.border,
    textSecondary: Theme.colors.light.textSecondary,
  },
  dark: {
    text: Theme.colors.dark.text,
    background: Theme.colors.dark.background,
    backgroundElement: Theme.colors.dark.card,
    backgroundSelected: Theme.colors.dark.border,
    textSecondary: Theme.colors.dark.textSecondary,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Theme.fonts;
export const Spacing = {
  half: Theme.spacing.xs,
  one: Theme.spacing.sm,
  two: Theme.spacing.md,
  three: Theme.spacing.lg,
  four: Theme.spacing.xl,
  five: Theme.spacing.xxl,
  six: Theme.spacing.xxl * 1.5,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
