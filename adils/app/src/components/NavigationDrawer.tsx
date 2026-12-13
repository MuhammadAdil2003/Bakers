import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlertTriangle,
  Cake,
  ChefHat,
  ChevronRight,
  MapPin,
  Sparkles,
  Tag,
  Truck,
  X,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiClient } from '@/services/apiClient';
import { useAppStore } from '@/store/useAppStore';

export type DrawerRouteKey =
  | 'offers'
  | 'custom-cakes'
  | 'bakers'
  | 'track-orders'
  | 'complaints';

interface NavigationDrawerProps {
  visible: boolean;
  activeKey?: DrawerRouteKey | null;
  onClose: () => void;
  onSelectRoute: (route: DrawerRouteKey) => void;
  onOpenProducts?: () => void;
}

const DRAWER_ITEMS: {
  key: DrawerRouteKey;
  title: string;
  subtitle: string;
  badge?: string;
  Icon: typeof Tag;
}[] = [
  {
    key: 'offers',
    title: 'Offers & Deals',
    subtitle: 'Special discounts and promotional offers',
    badge: '20% OFF',
    Icon: Tag,
  },
  {
    key: 'custom-cakes',
    title: 'Custom Cakes',
    subtitle: 'Personalized cake ordering',
    Icon: Cake,
  },
  {
    key: 'bakers',
    title: 'Find Bakers',
    subtitle: 'Discover nearby home bakers',
    Icon: MapPin,
  },
  {
    key: 'track-orders',
    title: 'Track Orders',
    subtitle: 'View order progress and delivery status',
    Icon: Truck,
  },
  {
    key: 'complaints',
    title: 'Complaints',
    subtitle: 'Report shop issues to Main Admin',
    Icon: AlertTriangle,
  },
];

export function NavigationDrawer({
  visible,
  activeKey = null,
  onClose,
  onSelectRoute,
  onOpenProducts,
}: NavigationDrawerProps) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { user } = useAppStore();

  const drawerWidth = Math.min(Math.round(screenWidth * 0.82), 330);
  const [slideAnim] = useState(() => new Animated.Value(-360));
  const [fadeAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(-drawerWidth);
      fadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, drawerWidth, slideAnim, fadeAnim]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -drawerWidth,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 170,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  };

  const userName = user?.name?.trim() || 'BakeHouse Guest';
  const userEmail = user?.email?.trim() || 'Fresh artisan bakes near you';
  const userAvatar = user?.avatarUrl?.startsWith('/')
    ? `${apiClient.defaults.baseURL?.replace(/\/api\/v1\/?$/, '') || ''}${user.avatarUrl}`
    : user?.avatarUrl;
  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
          <Pressable style={styles.backdropPressable} onPress={handleClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawer,
            {
              width: drawerWidth,
              transform: [{ translateX: slideAnim }],
            },
          ]}
        >
          <LinearGradient
            colors={['#FAF6FF', '#F3EAFB', '#ECE0FA']}
            style={styles.drawerBg}
          >
            {/* Header */}
            <LinearGradient
              colors={['#4D1F86', '#7A3CC0', '#6029A4']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.drawerHeader, { paddingTop: Math.max(insets.top + 16, 26) }]}
            >
              <ChefHat
                size={120}
                color="rgba(255,255,255,0.14)"
                strokeWidth={1.2}
                style={styles.headerWatermark}
              />

              <View style={styles.headerTopRow}>
                <View style={styles.brandBadge}>
                  <Sparkles size={13} color="#FFFFFF" />
                  <Text style={styles.brandBadgeText}>BakeHouse</Text>
                </View>
                <Pressable
                  onPress={handleClose}
                  style={styles.closeBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Close navigation menu"
                >
                  <X size={18} color="#FFFFFF" />
                </Pressable>
              </View>

              <View style={styles.userRow}>
                <View style={styles.avatarRing}>
                  {userAvatar ? (
                    <Image source={{ uri: userAvatar }} style={styles.avatar} contentFit="cover" />
                  ) : (
                    <View style={[styles.avatar, styles.avatarFallback]}>
                      <Text style={styles.avatarInitials}>{initials || 'BH'}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.userMeta}>
                  <Text style={styles.userName} numberOfLines={1}>{userName}</Text>
                  <Text style={styles.userEmail} numberOfLines={1}>{userEmail}</Text>
                </View>
              </View>
            </LinearGradient>

            {/* Drawer Options */}
            <ScrollView
              contentContainerStyle={styles.menuScroll}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.sectionLabel}>EXPLORE BAKEHOUSE</Text>

              {DRAWER_ITEMS.map(({ key, title, subtitle, badge, Icon }) => {
                const isActive = activeKey === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      onClose();
                      onSelectRoute(key);
                    }}
                    style={[styles.navCard, isActive && styles.navCardActive]}
                    accessibilityRole="button"
                    accessibilityLabel={title}
                  >
                    <View style={[styles.navIconCircle, isActive && styles.navIconCircleActive]}>
                      <Icon size={20} color={isActive ? '#FFFFFF' : '#6B35A6'} strokeWidth={2} />
                    </View>
                    <View style={styles.navTextWrap}>
                      <View style={styles.navTitleRow}>
                        <Text style={[styles.navTitle, isActive && styles.navTitleActive]}>
                          {title}
                        </Text>
                        {badge ? (
                          <View style={styles.navBadge}>
                            <Text style={styles.navBadgeText}>{badge}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.navSubtitle} numberOfLines={2}>
                        {subtitle}
                      </Text>
                    </View>
                    <ChevronRight size={17} color={isActive ? '#6B35A6' : '#8A7DA3'} />
                  </Pressable>
                );
              })}

              {onOpenProducts ? (
                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenProducts();
                  }}
                  style={styles.browseAllPill}
                >
                  <Text style={styles.browseAllText}>Browse Full Bakery Menu</Text>
                  <ChevronRight size={16} color="#5D3296" />
                </Pressable>
              ) : null}
            </ScrollView>

            {/* Footer */}
            <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 14, 18) }]}>
              <Text style={styles.footerText}>BakeHouse · Fresh Home Baker Hub</Text>
            </View>
          </LinearGradient>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(22, 10, 42, 0.5)',
  },
  backdropPressable: {
    flex: 1,
  },
  drawer: {
    height: '100%',
    borderTopRightRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
    shadowColor: '#2B1152',
    shadowOffset: { width: 8, height: 0 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 16,
  },
  drawerBg: {
    flex: 1,
  },
  drawerHeader: {
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomRightRadius: 28,
    position: 'relative',
    overflow: 'hidden',
  },
  headerWatermark: {
    position: 'absolute',
    right: -18,
    bottom: -24,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  brandBadgeText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarRing: {
    width: 54,
    height: 54,
    borderRadius: 27,
    padding: 2,
    backgroundColor: 'rgba(255,255,255,0.35)',
    marginRight: 12,
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 25,
  },
  avatarFallback: {
    backgroundColor: '#3A1969',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  userMeta: {
    flex: 1,
  },
  userName: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  userEmail: {
    color: '#E7D9FA',
    fontSize: 12,
    fontFamily: 'serif',
    marginTop: 2,
  },
  menuScroll: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 20,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: '#7C699A',
    marginBottom: 12,
    paddingLeft: 4,
    fontFamily: 'serif',
  },
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginBottom: 11,
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 2,
  },
  navCardActive: {
    backgroundColor: '#F5ECFF',
    borderColor: '#9E55E8',
  },
  navIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#EFE4FC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },
  navIconCircleActive: {
    backgroundColor: '#7046A5',
  },
  navTextWrap: {
    flex: 1,
    paddingRight: 6,
  },
  navTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  navTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
  },
  navTitleActive: {
    color: '#5B2D90',
  },
  navBadge: {
    backgroundColor: '#A13DB5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  navBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  navSubtitle: {
    fontSize: 11.5,
    color: '#6E6782',
    fontFamily: 'serif',
    marginTop: 2,
    lineHeight: 15,
  },
  browseAllPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1,
    borderColor: '#DFCCF7',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 6,
  },
  browseAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#5D3296',
    fontFamily: 'serif',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#E8DCF7',
    paddingHorizontal: 20,
    paddingTop: 12,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 11.5,
    color: '#7C699A',
    fontFamily: 'serif',
  },
});
