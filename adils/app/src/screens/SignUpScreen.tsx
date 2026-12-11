import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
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
  User as UserIcon,
} from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { AuthScreenLayout } from '@/components/AuthScreenLayout';
import { apiClient } from '@/services/apiClient';
import { useAppStore } from '@/store/useAppStore';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface SignUpScreenProps {
  onNavigate: (screen: 'welcome' | 'login') => void;
}

export default function SignUpScreen({ onNavigate }: SignUpScreenProps) {
  const { setUser, setToken } = useAppStore();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const signUpScale = useSharedValue(1);
  const signUpAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: signUpScale.value }],
  }));

  const handlePressIn = (scale: SharedValue<number>) => {
    scale.value = withSpring(0.98, { damping: 10, stiffness: 200 });
  };

  const handlePressOut = (scale: SharedValue<number>) => {
    scale.value = withSpring(1, { damping: 10, stiffness: 200 });
  };

  const handleSignUpSubmit = async () => {
    setErrorMsg(null);
    if (!fullName.trim()) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!email.trim() || !password) {
      setErrorMsg('Enter your email address and password to continue.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMsg('Please accept the Terms & Conditions to create your account.');
      return;
    }

    setLoading(true);
    try {
      const response = await apiClient.post('/auth/register', {
        name: fullName.trim(),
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
      console.warn('Backend register failed', err?.response?.data || err?.message);
      const errorData = err?.response?.data;
      const fallbackMsg =
        errorData?.message ||
        errorData?.error ||
        err.message ||
        'Registration failed or server unavailable';
      setErrorMsg(fallbackMsg);
    } finally {
      setLoading(false);
    }
  };

  const showUnavailableMessage = (provider: string) => {
    Alert.alert(
      `${provider} sign-up unavailable`,
      'This sign-up option is not set up yet. Please create your account with email and password.',
    );
  };

  return (
    <AuthScreenLayout
      title="Create Account"
      subtitle="Sign up to start baking with BakeCraft"
    >
      <View style={styles.inputGroup}>
        <View style={styles.inputLabelRow}>
          <UserIcon size={20} color="#7046A5" strokeWidth={2.2} />
          <Text style={styles.inputLabel}>Full Name</Text>
        </View>
        <TextInput
          style={styles.textInput}
          value={fullName}
          onChangeText={setFullName}
          placeholder="Your full name"
          placeholderTextColor="#9b84b2"
          autoComplete="name"
          textContentType="name"
          editable={!loading}
          returnKeyType="next"
        />
      </View>

      <View style={styles.inputGroup}>
        <View style={styles.inputLabelRow}>
          <Mail size={20} color="#7046A5" strokeWidth={2.2} />
          <Text style={styles.inputLabel}>Email Address</Text>
        </View>
        <TextInput
          style={styles.textInput}
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          placeholderTextColor="#9b84b2"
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
            value={password}
            onChangeText={setPassword}
            placeholder="Create a password"
            placeholderTextColor="#9b84b2"
            secureTextEntry={!passwordVisible}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            editable={!loading}
            returnKeyType="go"
            onSubmitEditing={handleSignUpSubmit}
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

      <Pressable
        style={styles.termsRow}
        onPress={() => setAcceptedTerms((accepted) => !accepted)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: acceptedTerms }}
      >
        <View style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}>
          {acceptedTerms && <Check size={15} color="#ffffff" strokeWidth={3} />}
        </View>
        <Text style={styles.termsText}>I agree to the Terms &amp; Conditions</Text>
      </Pressable>

      {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

      <AnimatedPressable
        onPress={handleSignUpSubmit}
        onPressIn={() => handlePressIn(signUpScale)}
        onPressOut={() => handlePressOut(signUpScale)}
        disabled={loading}
        accessibilityRole="button"
        style={[styles.signUpButton, signUpAnimatedStyle]}
      >
        <LinearGradient
          colors={['#7046A5', '#5A3788']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.signUpButtonGradient}
        >
          {loading ? (
            <>
              <ActivityIndicator size="small" color="#ffffff" />
              <Text style={styles.signUpButtonText}>Creating account…</Text>
            </>
          ) : (
            <>
              <Text style={styles.signUpButtonText}>Sign Up</Text>
              <View style={styles.signUpArrow}>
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
        <Text style={styles.secureNoteText}>Your information stays private and secure</Text>
      </View>

      <View style={styles.footerContainer}>
        <Text style={styles.footerText}>Already have an account? </Text>
        <Pressable onPress={() => onNavigate('login')} accessibilityRole="button">
          <Text style={styles.logInLink}>Log In</Text>
        </Pressable>
        <ArrowRight size={15} color="#7046A5" style={styles.footerArrow} />
      </View>
    </AuthScreenLayout>
  );
}

const styles = StyleSheet.create({
  inputGroup: {
    marginBottom: 10,
  },
  passwordGroup: {
    marginBottom: 12,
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
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 14,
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
  termsText: {
    color: '#292536',
    fontSize: 12,
  },
  errorText: {
    color: '#b42336',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 12,
  },
  signUpButton: {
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
  signUpButtonGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  signUpButtonText: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
  },
  signUpArrow: {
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
  logInLink: {
    color: '#7046A5',
    fontSize: 12,
    fontWeight: '700',
  },
  footerArrow: {
    marginLeft: 5,
  },
});
