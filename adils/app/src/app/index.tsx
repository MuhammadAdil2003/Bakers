import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { useAppStore } from '@/store/useAppStore';
import { useRouter } from 'expo-router';
import WelcomeScreen from '@/screens/WelcomeScreen';
import LoginScreen from '@/screens/LoginScreen';
import SignUpScreen from '@/screens/SignUpScreen';
import DashboardScreen from '@/screens/DashboardScreen';
import { Sparkles } from 'lucide-react-native';

export default function HomeScreen() {
  const router = useRouter();
  
  // Zustand State
  const { isAuthenticated, logout, toastMessage, setToastMessage } = useAppStore();

  // Screen-specific state
  const [currentScreen, setCurrentScreen] = useState<'welcome' | 'login' | 'signup'>('welcome');

  // Auto-dismiss toast after 2.5s
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => {
        setToastMessage(null);
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const navigateToDetails = (item: any) => {
    router.push({
      pathname: '/details',
      params: item,
    });
  };

  const renderActiveScreen = () => {
    if (isAuthenticated) {
      return (
        <DashboardScreen
          onLogout={logout}
          onNavigateDetails={navigateToDetails}
        />
      );
    }

    if (currentScreen === 'welcome') {
      return (
        <WelcomeScreen
          onNavigate={(screen) => setCurrentScreen(screen)}
        />
      );
    }

    if (currentScreen === 'signup') {
      return (
        <SignUpScreen
          onNavigate={(screen) => setCurrentScreen(screen)}
        />
      );
    }

    return (
      <LoginScreen
        onNavigate={(screen) => setCurrentScreen(screen)}
      />
    );
  };

  return (
    <View style={styles.container}>
      {renderActiveScreen()}

      {/* Global Toast Message Overlay */}
      {toastMessage && (
        <View style={styles.toastContainer}>
          <Sparkles size={16} color="#ffffff" style={styles.toastIcon} fill="#ffffff" />
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  toastContainer: {
    position: 'absolute',
    top: 60,
    left: 20,
    right: 20,
    backgroundColor: '#28a745',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 6,
    zIndex: 99999,
  },
  toastIcon: {
    marginRight: 10,
  },
  toastText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
});
