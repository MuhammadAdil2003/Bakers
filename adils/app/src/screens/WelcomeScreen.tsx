import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight } from 'lucide-react-native';
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { AuthScreenLayout } from '@/components/AuthScreenLayout';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface WelcomeScreenProps {
  onNavigate: (screen: 'login' | 'signup') => void;
}

export default function WelcomeScreen({ onNavigate }: WelcomeScreenProps) {
  const loginScale = useSharedValue(1);
  const signupScale = useSharedValue(1);
  const loginAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: loginScale.value }],
  }));
  const signupAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: signupScale.value }],
  }));

  const handlePressIn = (scale: SharedValue<number>) => {
    scale.value = withSpring(0.98, { damping: 10, stiffness: 200 });
  };

  const handlePressOut = (scale: SharedValue<number>) => {
    scale.value = withSpring(1, { damping: 10, stiffness: 200 });
  };

  return (
    <AuthScreenLayout
      title="Welcome to BakeCraft"
      subtitle="Artisan bakery at your fingertips"
      fillCard
    >
      <View style={styles.intro}>
        <Text style={styles.title}>Welcome!</Text>
        <Text style={styles.description}>
          Discover handcrafted baked goods from verified home bakers near you.
        </Text>
      </View>

      <AnimatedPressable
        onPress={() => onNavigate('login')}
        onPressIn={() => handlePressIn(loginScale)}
        onPressOut={() => handlePressOut(loginScale)}
        accessibilityRole="button"
        style={[styles.loginButton, loginAnimatedStyle]}
      >
        <LinearGradient
          colors={['#7046A5', '#5A3788']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.loginButtonGradient}
        >
          <Text style={styles.loginButtonText}>Log In</Text>
          <View style={styles.loginArrow}>
            <ArrowRight size={22} color="#ffffff" strokeWidth={2.2} />
          </View>
        </LinearGradient>
      </AnimatedPressable>

      <AnimatedPressable
        onPress={() => onNavigate('signup')}
        onPressIn={() => handlePressIn(signupScale)}
        onPressOut={() => handlePressOut(signupScale)}
        accessibilityRole="button"
        style={[styles.signUpButton, signupAnimatedStyle]}
      >
        <Text style={styles.signUpButtonText}>Sign Up</Text>
      </AnimatedPressable>

      <Text style={styles.disclaimer}>
        By continuing, you agree to our{' '}
        <Text style={styles.disclaimerLink}>Terms of Service</Text> and{' '}
        <Text style={styles.disclaimerLink}>Privacy Policy</Text>
      </Text>
    </AuthScreenLayout>
  );
}

const styles = StyleSheet.create({
  intro: {
    alignItems: 'center',
    marginBottom: 19,
  },
  title: {
    color: '#28153e',
    fontSize: 23,
    lineHeight: 29,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 7,
  },
  description: {
    color: '#78678a',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  loginButton: {
    height: 48,
    borderRadius: 28,
    overflow: 'hidden',
    marginBottom: 11,
    shadowColor: '#4A3260',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  loginButtonGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  loginButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  loginArrow: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  signUpButton: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#D8C8E5',
    backgroundColor: '#FFFFFF',
    marginBottom: 16,
  },
  signUpButtonText: {
    color: '#7046A5',
    fontSize: 15,
    fontWeight: '700',
  },
  disclaimer: {
    color: '#756390',
    fontSize: 10,
    lineHeight: 15,
    textAlign: 'center',
  },
  disclaimerLink: {
    color: '#7046A5',
    fontWeight: '600',
  },
});
