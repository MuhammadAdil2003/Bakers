import type { ReactNode } from 'react';
import {
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { ChefHat, Wheat } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';

interface AuthScreenLayoutProps {
  title: string;
  subtitle: string;
  fillCard?: boolean;
  children: ReactNode;
}

export function AuthScreenLayout({
  title,
  subtitle,
  fillCard = false,
  children,
}: AuthScreenLayoutProps) {
  const { height } = useWindowDimensions();
  const heroHeight = Math.max(252, Math.min(height * 0.38, 370));

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        bounces={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.hero, { height: heroHeight }]}>
          <View style={styles.heroBackground} />
          <Image
            source={require('../../assets/images/login-cake-hero.png')}
            style={styles.heroCake}
            resizeMode="cover"
            accessibilityLabel="Chocolate cake topped with berries"
          />
          <LinearGradient
            colors={['#FAF8FC', 'rgba(250,248,252,0.82)', 'rgba(250,248,252,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.heroPhotoBlend}
            pointerEvents="none"
          />

          <View style={styles.brandLockup}>
            <View style={styles.brandMark}>
              <ChefHat size={66} color="#32164e" strokeWidth={1.8} />
              <Wheat size={30} color="#dc913a" strokeWidth={1.8} style={styles.brandWheat} />
            </View>
            <Text style={styles.brandWordmark}>
              <Text style={styles.brandBake}>Bake</Text>
              <Text style={styles.brandCraft}>Craft</Text>
            </Text>
            <Text style={styles.brandTagline}>Bake • Learn • Order • Grow</Text>
          </View>

          <View style={styles.welcomeBlock}>
            <Text style={styles.welcomeTitle}>{title}</Text>
            <Text style={styles.welcomeSubtitle}>{subtitle}</Text>
          </View>

          <Svg
            width="100%"
            height={44}
            viewBox="0 0 390 44"
            preserveAspectRatio="none"
            style={styles.heroWave}
            pointerEvents="none"
          >
            <Path
              d="M0 10 C52 5 88 30 145 34 C204 39 252 8 309 11 C343 13 367 25 390 27 L390 44 L0 44 Z"
              fill="#FFFFFF"
            />
            <Path
              d="M306 12 C340 13 368 24 390 27 L390 44 L331 44 C320 34 312 23 306 12 Z"
              fill="#D8C2E8"
              opacity={0.78}
            />
          </Svg>
        </View>

        <View style={[styles.formCard, fillCard && styles.formCardExpanded]}>{children}</View>

        <View style={[styles.bottomSpacer, fillCard && styles.bottomSpacerCollapsed]} />
        <View style={styles.bottomDecoration} pointerEvents="none">
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 390 78"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
          >
            <Path
              d="M0 19 C54 24 83 56 142 48 C203 39 252 13 309 23 C342 29 369 44 390 49 L390 78 L0 78 Z"
              fill="#EEE8F5"
            />
            <Path
              d="M0 52 C58 49 103 77 165 69 C226 61 282 37 336 50 C359 55 378 62 390 67 L390 78 L0 78 Z"
              fill="#D8C2E8"
              opacity={0.9}
            />
            <Path
              d="M31 24 C12 26 6 38 19 50 M31 24 C46 26 51 39 39 51 M31 24 L28 54 M17 33 L40 45 M14 41 L37 50 M25 53 L44 75"
              fill="none"
              stroke="#B995D7"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            <Path
              d="M350 50 C350 42 356 39 361 41 C364 31 375 32 376 41 C386 42 387 52 381 56 L381 70 L352 70 Z M352 57 L381 57 M359 57 L359 70 M369 57 L369 70 M378 57 L378 70"
              fill="none"
              stroke="#B995D7"
              strokeWidth={2.3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF8FC',
  },
  scrollContainer: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: '#FAF8FC',
  },
  hero: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#FAF8FC',
  },
  heroBackground: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#FAF8FC',
  },
  heroCake: {
    position: 'absolute',
    top: 0,
    right: -2,
    width: '64%',
    height: '100%',
  },
  heroPhotoBlend: {
    position: 'absolute',
    top: 0,
    left: '25%',
    width: '54%',
    height: '100%',
  },
  brandLockup: {
    position: 'absolute',
    top: 16,
    left: 30,
    alignItems: 'flex-start',
  },
  brandMark: {
    width: 78,
    height: 74,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 26,
  },
  brandWheat: {
    position: 'absolute',
    right: -1,
    bottom: 8,
    transform: [{ rotate: '28deg' }],
  },
  brandWordmark: {
    marginTop: 1,
    fontSize: 32,
    lineHeight: 36,
    fontWeight: '700',
    fontFamily: 'serif',
    letterSpacing: -1,
  },
  brandBake: {
    color: '#292536',
  },
  brandCraft: {
    color: '#7046A5',
  },
  brandTagline: {
    marginTop: 1,
    color: '#292536',
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  welcomeBlock: {
    position: 'absolute',
    left: 29,
    right: 12,
    bottom: 45,
  },
  welcomeTitle: {
    color: '#292536',
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  welcomeSubtitle: {
    color: '#494052',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 3,
  },
  heroWave: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -1,
  },
  formCard: {
    marginTop: -19,
    marginHorizontal: 24,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 18,
    borderRadius: 38,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEE8F5',
    shadowColor: '#38244D',
    shadowOpacity: 0.1,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 9 },
    elevation: 5,
    zIndex: 1,
  },
  formCardExpanded: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  bottomSpacer: {
    flexGrow: 1,
  },
  bottomSpacerCollapsed: {
    flexGrow: 0,
  },
  bottomDecoration: {
    height: 70,
    marginTop: -8,
    overflow: 'hidden',
    backgroundColor: '#EEE8F5',
  },
});
