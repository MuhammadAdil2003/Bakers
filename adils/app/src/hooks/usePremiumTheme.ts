import { useColorScheme } from 'react-native';
import { useAppStore } from '../store/useAppStore';
import { Theme } from '../constants/theme';

export function usePremiumTheme() {
  const storeTheme = useAppStore((state) => state.theme);
  const systemScheme = useColorScheme();

  const isDark =
    storeTheme === 'dark' ||
    (storeTheme === 'system' && systemScheme === 'dark');

  const currentColors = isDark ? Theme.colors.dark : Theme.colors.light;

  return {
    colors: currentColors,
    spacing: Theme.spacing,
    borderRadius: Theme.borderRadius,
    shadows: Theme.shadows,
    fonts: Theme.fonts,
    isDark,
  };
}
