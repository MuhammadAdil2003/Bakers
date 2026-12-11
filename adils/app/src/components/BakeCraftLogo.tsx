import { LinearGradient } from 'expo-linear-gradient';
import { Cake, Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

interface BakeCraftLogoProps {
  size?: number;
}

export function BakeCraftLogo({ size = 64 }: BakeCraftLogoProps) {
  const radius = size * 0.3;

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: radius,
          padding: size * 0.055,
        },
      ]}
    >
      <LinearGradient
        colors={['#ffcc76', '#f28b62', '#855af2']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.mark, { borderRadius: radius * 0.78 }]}
      >
        <Cake size={size * 0.5} color="#ffffff" strokeWidth={2.2} />
        <View style={[styles.sparkle, { top: size * 0.12, right: size * 0.1 }]}>
          <Sparkles size={size * 0.21} color="#fff4d8" strokeWidth={2.4} />
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    shadowColor: '#35266e',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 7 },
    elevation: 7,
  },
  mark: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sparkle: {
    position: 'absolute',
  },
});
