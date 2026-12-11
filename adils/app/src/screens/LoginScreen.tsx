import { useState } from 'react';
import {
  Alert,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Apple,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { apiClient } from '@/services/apiClient';
import { useAppStore } from '@/store/useAppStore';
import { AuthScreenLayout } from '@/components/AuthScreenLayout';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface LoginScreenProps {
  onNavigate: (screen: 'welcome' | 'signup') => void;
}

export default function LoginScreen({ onNavigate }: LoginScreenProps) {
  const { setUser, setToken } = useAppStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const logInScale = useSharedValue(1);
  const logInAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logInScale.value }],
  }));
  const handlePressIn = (scale: SharedValue<number>) => {
    scale.value = withSpring(0.98, { damping: 10, stiffness: 200 });
  };

  const handlePressOut = (scale: SharedValue<number>) => {
    scale.value = withSpring(1, { damping: 10, stiffness: 200 });
  };

  const handleLoginSubmit = async () => {
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Enter your email address and password to continue.');
      return;
    }

    setLoading(true);
    try {
      const response = await apiClient.post('/auth/login', {
        email: email.trim(),
        password,
      });

      const { user, token } = response.data.data;
      setToken(token);
      setUser({
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
      });
      await useAppStore.getState().fetchBackendCart();
    } catch (err: any) {
      console.warn('Backend login failed', err?.response?.data || err?.message);
      const errorData = err?.response?.data;
      const fallbackMsg =
        errorData?.message ||
        errorData?.error ||
        err.message ||
        'Invalid credentials or server unavailable';
      setErrorMsg(fallbackMsg);
    } finally {
      setLoading(false);
    }
  };

  const showUnavailableMessage = (provider: string) => {
    Alert.alert(
      `${provider} sign-in unavailable`,
      'This sign-in option is not set up yet. Please use your email and password.',
    );
  };

  return (
    <AuthScreenLayout
      title="Welcome back!"
      subtitle="Sign in to your BakeCraft account"
    >
          <View style={styles.inputGroup}>
            <View style={styles.inputLabelRow}>
              <Mail size={20} color="#7046A5" strokeWidth={2.2} />
              <Text style={styles.inputLabel}>Email Address</Text>
            </View>
            <TextInput
              style={styles.textInput}
              placeholder="you@example.com"
              placeholderTextColor="#9b84b2"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              editable={!loading}
              returnKeyType="next"
            />
          </View>

          <View style={styles.passwordGroup}>
            <View style={styles.inputLabelRow}>
              <Lock size={20} color="#7046A5" strokeWidth={2.2} />
              <Text style={styles.inputLabel}>Password</Text>
            </View>
            <View style={styles.passwordInput}>
              <TextInput
                style={styles.passwordTextInput}
                placeholder="Enter your password"
                placeholderTextColor="#9b84b2"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!passwordVisible}
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                editable={!loading}
                returnKeyType="go"
                onSubmitEditing={handleLoginSubmit}
              />
              <Pressable
                onPress={() => setPasswordVisible((visible) => !visible)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
              >
                {passwordVisible ? (
                  <Eye size={21} color="#52305f" />
                ) : (
                  <EyeOff size={21} color="#52305f" />
                )}
              </Pressable>
            </View>
          </View>

          <View style={styles.optionsRow}>
            <Pressable
              style={styles.rememberMe}
              onPress={() => setRememberMe((checked) => !checked)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: rememberMe }}
            >
              <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
                {rememberMe && <Check size={15} color="#ffffff" strokeWidth={3} />}
              </View>
              <Text style={styles.optionsText}>Remember me</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                Alert.alert(
                  'Password reset',
                  'Password reset is not set up yet. Please contact support for help.',
                )
              }
              accessibilityRole="button"
            >
              <Text style={styles.forgotPassword}>Forgot Password?</Text>
            </Pressable>
          </View>

          {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

          <AnimatedPressable
            onPress={handleLoginSubmit}
            onPressIn={() => handlePressIn(logInScale)}
            onPressOut={() => handlePressOut(logInScale)}
            disabled={loading}
            accessibilityRole="button"
            style={[styles.loginButton, logInAnimatedStyle]}
          >
            <LinearGradient
              colors={['#7046A5', '#5A3788']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.loginButtonGradient}
            >
              {loading ? (
                <>
                  <ActivityIndicator size="small" color="#ffffff" />
                  <Text style={styles.loginButtonText}>Signing in…</Text>
                </>
              ) : (
                <>
                  <Text style={styles.loginButtonText}>Log In</Text>
                  <View style={styles.loginArrow}>
                    <ArrowRight size={22} color="#ffffff" strokeWidth={2.2} />
                  </View>
                </>
              )}
            </LinearGradient>
          </AnimatedPressable>

          <View style={styles.separator}>
            <View style={styles.separatorLine} />
            <Text style={styles.separatorText}>or</Text>
            <View style={styles.separatorLine} />
          </View>

          <View style={styles.socialButtons}>
            <Pressable
              style={styles.socialButton}
              onPress={() => showUnavailableMessage('Google')}
              accessibilityRole="button"
            >
              <Svg width={18} height={18} viewBox="0 0 48 48">
                <Path
                  fill="#4285f4"
                  d="M43.6 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11c-.5 2.7-2.1 4.9-4.4 6.4l7.1 5.5c4.2-3.9 6.6-9.6 6.6-15.9Z"
                />
                <Path
                  fill="#34a853"
                  d="M24 44c5.5 0 10.1-1.8 13.4-4.9l-7.1-5.5c-1.9 1.3-4.4 2.1-7.3 2.1-5.6 0-10.4-3.8-12.1-8.9l-7.3 5.6C6.9 39.5 14.8 44 24 44Z"
                />
                <Path
                  fill="#fbbc05"
                  d="M10.9 26.8c-.4-1.3-.6-2.6-.6-4s.2-2.7.6-4l-7.3-5.6C2.2 16.4 1 19.5 1 22.8s1.2 6.4 2.6 9.6Z"
                />
                <Path
                  fill="#ea4335"
                  d="M24 9.4c3 0 5.7 1 7.8 3l6.3-6.3C34.1 2.3 29.5 0 24 0 14.8 0 6.9 4.5 2.6 12.2l7.3 5.6c1.7-5.1 6.5-8.4 12.1-8.4Z"
                />
              </Svg>
              <Text style={styles.socialButtonText}>Continue with Google</Text>
            </Pressable>
            <Pressable
              style={styles.socialButton}
              onPress={() => showUnavailableMessage('Apple')}
              accessibilityRole="button"
            >
              <Apple size={20} color="#111111" fill="#111111" strokeWidth={1.5} />
              <Text style={styles.socialButtonText}>Continue with Apple</Text>
            </Pressable>
          </View>

          <View style={styles.secureNote}>
            <ShieldCheck size={20} color="#7046A5" strokeWidth={2.2} />
            <Text style={styles.secureNoteText}>Your account details are protected</Text>
          </View>

          <View style={styles.footerContainer}>
            <Text style={styles.footerText}>Don’t have an account? </Text>
            <Pressable onPress={() => onNavigate('signup')} accessibilityRole="button">
              <Text style={styles.signUpLink}>Sign Up</Text>
            </Pressable>
            <ArrowRight size={15} color="#7046A5" style={styles.footerArrow} />
          </View>
    </AuthScreenLayout>
  );
}

const styles = StyleSheet.create({
  inputGroup: {
    marginBottom: 11,
  },
  passwordGroup: {
    marginBottom: 11,
  },
  inputLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 5,
    paddingHorizontal: 4,
  },
  inputLabel: {
    color: '#28153e',
    fontSize: 14,
    fontWeight: '700',
  },
  textInput: {
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#e8d9f6',
    backgroundColor: '#f8f2fb',
    color: '#29183d',
    fontSize: 14,
  },
  passwordInput: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: 16,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#e8d9f6',
    backgroundColor: '#f8f2fb',
  },
  passwordTextInput: {
    flex: 1,
    height: '100%',
    color: '#29183d',
    fontSize: 14,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  rememberMe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#d9c7e9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#7046A5',
    borderColor: '#7046A5',
  },
  optionsText: {
    color: '#292536',
    fontSize: 12,
  },
  forgotPassword: {
    color: '#7046A5',
    fontSize: 12,
    fontWeight: '600',
  },
  errorText: {
    color: '#b42336',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 12,
  },
  loginButton: {
    height: 46,
    borderRadius: 28,
    overflow: 'hidden',
    marginBottom: 10,
    shadowColor: '#4A3260',
    shadowOpacity: 0.2,
    shadowRadius: 11,
    shadowOffset: { width: 0, height: 6 },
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
    fontSize: 17,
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
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  separatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#EEE8F5',
  },
  separatorText: {
    color: '#482a63',
    fontSize: 14,
    fontWeight: '600',
  },
  socialButtons: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  socialButton: {
    flex: 1,
    height: 38,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: '#D8C8E5',
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
  },
  socialButtonText: {
    color: '#292536',
    fontSize: 10,
    fontWeight: '500',
  },
  secureNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginBottom: 12,
  },
  secureNoteText: {
    color: '#756390',
    fontSize: 12,
  },
  footerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerText: {
    color: '#292536',
    fontSize: 12,
  },
  signUpLink: {
    color: '#7046A5',
    fontSize: 12,
    fontWeight: '700',
  },
  footerArrow: {
    marginLeft: 5,
  },
});
