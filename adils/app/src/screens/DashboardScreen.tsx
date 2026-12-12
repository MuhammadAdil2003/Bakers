import AICalculatorScreen from '@/screens/AICalculatorScreen';
import AIChatbotScreen from '@/screens/AIChatbotScreen';
import CartScreen from '@/screens/CartScreen';
import CoursesScreen from '@/screens/CoursesScreen';
import CustomizeScreen from '@/screens/CustomizeScreen';
import ProfileScreen from '@/screens/ProfileScreen';
import { useAppStore } from '@/store/useAppStore';
import { apiClient } from '@/services/apiClient';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowRight,
  Bell,
  Cake,
  ChefHat,
  CheckCircle,
  GraduationCap,
  Home as HomeIcon,
  Heart,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  User as UserIcon,
  X,
} from 'lucide-react-native';

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type ScrollViewInstance,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { CatalogProduct, normalizeProductsResponse } from '@/services/productCatalog';

const HOME_CATEGORIES = [
  { label: 'Cakes', value: 'Cakes', image: require('../../assets/images/home-category-cakes.png') },
  { label: 'Pastries', value: 'Pastries', image: require('../../assets/images/home-category-pastries.png') },
  { label: 'Cookies', value: 'Cookies', image: require('../../assets/images/home-category-cookies.png') },
  { label: 'Breads', value: 'Breads', image: require('../../assets/images/home-category-breads.png') },
];

const HOME_BANNERS = [
  {
    image: require('../../assets/images/home-promo-cake.png'),
    badge: '20% OFF',
    title: 'Your First Order!',
    subtitle: 'Use code BAKEFIRST',
    button: 'Order Now',
    category: undefined,
  },
  {
    image: require('../../assets/images/home-featured-chocolate.png'),
    badge: "BAKER'S PICK",
    title: 'Chocolate Cravings',
    subtitle: 'Rich cakes, made fresh',
    button: 'Shop Cakes',
    category: 'Cakes',
  },
  {
    image: require('../../assets/images/home-featured-vanilla.png'),
    badge: 'FRESH TODAY',
    title: 'A Little Vanilla Joy',
    subtitle: 'Find your next favourite bake',
    button: 'Explore Bakes',
    category: undefined,
  },
];

const formatHomePrice = (price: number) => `Rs. ${price.toLocaleString('en-US')}`;
const formatReviewCount = (count: number) =>
  count >= 1000 ? `${Math.floor(count / 1000)}k+` : String(count);

interface DashboardScreenProps {
  onLogout: () => void;
  onNavigateDetails: (item: any) => void;
}

export default function DashboardScreen({ onLogout, onNavigateDetails }: DashboardScreenProps) {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { cartCount, fetchBackendCart, user, savedItems, toggleSaveItem } = useAppStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState((params.tab as string) || 'home');
  const [isCalculatorVisible, setIsCalculatorVisible] = useState(false);
  const [showPaymentSuccessModal, setShowPaymentSuccessModal] = useState(false);
  const [paymentSuccessType, setPaymentSuccessType] = useState<'order' | 'enrollment'>('order');
  const [coursesRefreshKey, setCoursesRefreshKey] = useState(0);
  const [openCourseId, setOpenCourseId] = useState<string | null>(null);
  const [featuredProducts, setFeaturedProducts] = useState<CatalogProduct[]>([]);
  const [featuredProductsLoading, setFeaturedProductsLoading] = useState(true);
  const [featuredProductsError, setFeaturedProductsError] = useState(false);
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const promoSliderRef = React.useRef<ScrollViewInstance>(null);
  const promoBannerWidth = Math.max(screenWidth - 32, 1);
  const greetingName = user?.name?.trim().split(/\s+/)[0] || 'Arsalan';

  const fetchFeaturedProducts = React.useCallback(async () => {
    setFeaturedProductsLoading(true);
    setFeaturedProductsError(false);
    try {
      const response = await apiClient.get('/products', {
        params: { page: 1, limit: 2 },
      });
      setFeaturedProducts(normalizeProductsResponse(response.data).slice(0, 2));
    } catch (error) {
      console.warn('Could not fetch featured products:', error);
      setFeaturedProductsError(true);
    } finally {
      setFeaturedProductsLoading(false);
    }
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void fetchFeaturedProducts();
    }, [fetchFeaturedProducts])
  );

  React.useEffect(() => {
    if (activeTab !== 'home') return;
    const timer = setInterval(() => {
      const nextIndex = (activeBannerIndex + 1) % HOME_BANNERS.length;
      promoSliderRef.current?.scrollTo({ x: nextIndex * promoBannerWidth, animated: true });
      setActiveBannerIndex(nextIndex);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeBannerIndex, activeTab, promoBannerWidth]);

  React.useEffect(() => {
    if (params.tab) {
      setActiveTab(params.tab as string);
    }

    if (typeof window !== 'undefined' && window.location && window.location.search) {
      const urlParams = new URLSearchParams(window.location.search);
      const isSuccess = urlParams.get('payment_success');
      const tabParam = urlParams.get('tab');

      if (tabParam) {
        setActiveTab(tabParam);
      }

      if (isSuccess === 'true') {
        const sessionId = urlParams.get('session_id');
        const type = (urlParams.get('type') as 'order' | 'enrollment') || 'order';
        setPaymentSuccessType(type);

        if (window.history && window.history.replaceState) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }

        const finish = () => {
          setShowPaymentSuccessModal(true);
          if (type === 'order') {
            useAppStore.getState().clearCart();
          } else {
            setCoursesRefreshKey((k) => k + 1);
          }
        };

        if (sessionId) {
          apiClient
            .post('/payments/verify', { sessionId })
            .then((res) => {
              if (res.data?.data?.paid) finish();
              else useAppStore.getState().setToastMessage('Payment not completed yet');
            })
            .catch((err) => {
              console.warn('Payment verification failed', err);
              useAppStore.getState().setToastMessage('Could not verify payment');
            });
        } else {
          finish();
        }
      }
    }
  }, [params.tab]);

  React.useEffect(() => {
    fetchBackendCart();
  }, []);

  const handleOpenProductsPage = (category?: string) => {
    router.push({
      pathname: '/products',
      params: {
        search: searchQuery.trim(),
        category: category && category !== 'All' ? category : undefined,
      },
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="light" />

      {/* Dashboard Main View */}
      {activeTab === 'home' && (
        <ScrollView
          style={styles.homeScroll}
          contentContainerStyle={[styles.dashboardScroll, { paddingBottom: 100 + insets.bottom }]}
          bounces={true}
          showsVerticalScrollIndicator={false}
        >
          <LinearGradient
            colors={['#3A275C', '#7046A5']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.dashboardHeader}
          >
            <ChefHat size={170} color="#B5A2CC" strokeWidth={1.1} style={styles.headerWatermark} />
            <View style={styles.userInfoRow}>
              <View>
                <Text style={styles.greetingText}>Good morning, {greetingName} 👋</Text>
                <Text style={styles.cravingText}>What are you craving?</Text>
              </View>
              <Pressable
                onPress={() => Alert.alert('Notifications', 'You’re all caught up.')}
                style={styles.notificationButton}
                accessibilityRole="button"
                accessibilityLabel="Notifications"
              >
                <Bell size={20} color="#ffffff" strokeWidth={2} />
                <View style={styles.notificationDot} />
              </Pressable>
            </View>

            <View style={styles.searchContainer}>
              <View style={styles.searchWrapper}>
                <Search size={18} color="#817b8d" style={styles.searchIcon} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search cakes, pastries..."
                  placeholderTextColor="#817b8d"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  returnKeyType="search"
                  onSubmitEditing={() => handleOpenProductsPage()}
                />
                {searchQuery.trim().length > 0 && (
                  <Pressable onPress={() => setSearchQuery('')} style={{ marginRight: 8, padding: 4 }}>
                    <X size={16} color="#817b8d" />
                  </Pressable>
                )}
                <Pressable style={styles.filterBtn} onPress={() => handleOpenProductsPage()}>
                  <SlidersHorizontal size={18} color="#7046A5" />
                </Pressable>
              </View>
            </View>
            <Svg width="100%" height={30} viewBox="0 0 400 30" preserveAspectRatio="none" style={styles.headerWave}>
              <Path d="M0 2 C54 38 102 23 157 16 C220 8 284 31 342 27 C366 26 387 17 400 6 L400 30 L0 30 Z" fill="#FAF8FC" />
            </Svg>
          </LinearGradient>

          <View style={styles.promoSection}>
            <ScrollView
              ref={promoSliderRef}
              horizontal
              pagingEnabled
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(event) => {
                const index = Math.round(event.nativeEvent.contentOffset.x / promoBannerWidth);
                setActiveBannerIndex(Math.min(index, HOME_BANNERS.length - 1));
              }}
            >
              {HOME_BANNERS.map((banner, index) => (
                <View key={banner.title} style={{ width: promoBannerWidth }}>
                  <View style={styles.promoCard}>
                    <Image
                      source={banner.image}
                      style={styles.promoImage}
                      contentFit="cover"
                    />
                    <View style={styles.promoContent}>
                      <View style={styles.promoBadge}>
                        <Tag size={13} color="#ffffff" fill="#ffffff" />
                        <Text style={styles.promoDiscount}>{banner.badge}</Text>
                      </View>
                      <Text style={styles.promoTitle} numberOfLines={1}>{banner.title}</Text>
                      <Text style={styles.promoSubtitle} numberOfLines={1}>{banner.subtitle}</Text>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleOpenProductsPage(banner.category)}
                        style={styles.promoButton}
                      >
                        <Text style={styles.promoButtonText}>{banner.button}</Text>
                        <ArrowRight size={16} color="#ffffff" strokeWidth={2.4} />
                      </Pressable>
                      <View style={styles.promoDots}>
                        {HOME_BANNERS.map((item, dotIndex) => (
                          <Pressable
                            key={item.title}
                            accessibilityRole="button"
                            accessibilityLabel={`Show banner ${dotIndex + 1}`}
                            accessibilityState={{ selected: activeBannerIndex === dotIndex }}
                            hitSlop={8}
                            onPress={() => {
                              promoSliderRef.current?.scrollTo({
                                x: dotIndex * promoBannerWidth,
                                animated: true,
                              });
                              setActiveBannerIndex(dotIndex);
                            }}
                            style={[
                              styles.promoDot,
                              activeBannerIndex === dotIndex && styles.promoDotActive,
                            ]}
                          />
                        ))}
                      </View>
                    </View>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>

          <View style={styles.categoriesSection}>
            <View style={styles.categoriesContainer}>
              {HOME_CATEGORIES.map(({ label, value, image }) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  accessibilityLabel={`Browse ${label}`}
                  onPress={() => handleOpenProductsPage(value)}
                  style={styles.categoryItem}
                >
                  <Image source={image} style={styles.categoryImage} contentFit="cover" />
                  <Text style={styles.categoryText}>{label}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Browse all categories"
                onPress={() => handleOpenProductsPage('All')}
                style={styles.categoryItem}
              >
                <View style={styles.seeAllCategoryIcon}>
                  <ArrowRight size={24} color="#7046A5" strokeWidth={2.3} />
                </View>
                <Text style={styles.categoryText}>See All</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleGroup}>
              <View style={styles.sectionAccent} />
              <Text style={styles.sectionTitle}>Featured Items</Text>
            </View>
            <Pressable onPress={() => handleOpenProductsPage()} style={styles.seeAllAction}>
              <Text style={styles.seeAllLink}>See All</Text>
              <ArrowRight size={17} color="#7046A5" strokeWidth={2.2} />
            </Pressable>
          </View>

          {featuredProducts.length > 0 ? (
            <View style={styles.productsGrid}>
              {featuredProducts.map((product) => {
                const isSaved = savedItems.includes(product.title);
                return (
                  <Pressable
                    key={product.id}
                    style={styles.productCard}
                    onPress={() => onNavigateDetails({ id: product.id })}
                  >
                    <View style={styles.productImageContainer}>
                      {product.image ? (
                        <Image
                          source={product.image}
                          style={styles.productImage}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={styles.productImagePlaceholder}>
                          <Cake size={42} color="#B995D7" strokeWidth={1.4} />
                        </View>
                      )}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${isSaved ? 'Remove' : 'Save'} ${product.title}`}
                        onPress={(event) => {
                          event.stopPropagation();
                          toggleSaveItem(product.title);
                        }}
                        style={styles.favoriteButton}
                      >
                        {isSaved && <Heart size={17} color="#7046A5" fill="#7046A5" strokeWidth={1.8} />}
                      </Pressable>
                    </View>
                    <View style={styles.productInfo}>
                      <Text style={styles.productTitle} numberOfLines={1}>{product.title}</Text>
                      <View style={styles.productAuthorRow}>
                        <ChefHat size={14} color="#756390" strokeWidth={1.7} />
                        <Text style={styles.productAuthor}>By {product.bakerName}</Text>
                      </View>
                      <View style={styles.productMetaRow}>
                        <View style={styles.ratingRow}>
                          <Star size={13} color="#F1AB38" fill="#F1AB38" />
                          <Text style={styles.ratingText}>{product.rating.toFixed(1)}</Text>
                          <Text style={styles.reviewCount}>({formatReviewCount(product.reviewsCount)})</Text>
                        </View>
                        <View style={styles.productMetaDivider} />
                        <Text style={styles.productPrice}>{formatHomePrice(product.price)}</Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : featuredProductsLoading ? (
            <View style={styles.productsStateCard}>
              <ActivityIndicator size="small" color="#7046A5" />
              <Text style={styles.productsStateText}>Loading bakery products...</Text>
            </View>
          ) : (
            <View style={styles.productsStateCard}>
              <Text style={styles.productsStateText}>
                {featuredProductsError ? 'Could not load bakery products.' : 'New bakery products will appear here.'}
              </Text>
              {featuredProductsError && (
                <Pressable onPress={() => void fetchFeaturedProducts()} accessibilityRole="button">
                  <Text style={styles.productsRetryText}>Try again</Text>
                </Pressable>
              )}
            </View>
          )}
        </ScrollView>
      )}

      {/* Courses Screen Content */}
      {activeTab === 'courses' && (
        <CoursesScreen refreshKey={coursesRefreshKey} openCourseId={openCourseId} onCourseOpened={() => setOpenCourseId(null)} />
      )}

      {/* Customize Screen Content */}
      {activeTab === 'customize' && (
        <CustomizeScreen />
      )}

      {/* Cart Screen Content */}
      {activeTab === 'cart' && (
        <CartScreen />
      )}

      {/* Profile Screen Content */}
      {activeTab === 'profile' && (
        <ProfileScreen onLogout={onLogout} />
      )}

      {activeTab === 'home' && (
        <Svg width="100%" height={88} viewBox="0 0 400 88" preserveAspectRatio="none" style={styles.bottomDecoration}>
          <Path d="M0 54 C70 12 131 26 205 39 C278 51 334 47 400 10 L400 88 L0 88 Z" fill="#EEE8F5" />
        </Svg>
      )}

      <View style={[styles.bottomTabBar, { bottom: Math.max(insets.bottom + 12, 12) }]}>
        {[
          { key: 'home', label: 'Home', Icon: HomeIcon },
          { key: 'courses', label: 'Courses', Icon: GraduationCap },
          { key: 'products', label: 'Products', Icon: Cake },
          { key: 'cart', label: 'Cart', Icon: ShoppingBag },
          { key: 'profile', label: 'Profile', Icon: UserIcon },
        ].map(({ key, label, Icon }) => {
          const isActive = activeTab === key;
          return (
            <Pressable
              key={key}
              onPress={() => key === 'products' ? handleOpenProductsPage() : setActiveTab(key)}
              style={styles.tabItem}
              accessibilityLabel={key === 'cart'
                ? `Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`
                : label}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
            >
              <View style={styles.tabIconContainer}>
                <Icon
                  size={21}
                  color={isActive ? '#7046A5' : '#81778E'}
                  fill={key === 'home' && isActive ? '#7046A5' : 'transparent'}
                />
                {key === 'cart' && cartCount > 0 && (
                  <View style={styles.cartBadge}>
                    <Text style={styles.cartBadgeText}>{cartCount}</Text>
                  </View>
                )}
              </View>
              <View style={styles.tabLabelGroup}>
                <Text style={[styles.tabLabel, isActive && styles.activeTabLabel]}>{label}</Text>
                {isActive && <View style={styles.activeTabUnderline} />}
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Floating Action AI Chatbot Button (visible on Home & all tabs) */}
      <Pressable
        onPress={() => setIsCalculatorVisible(true)}
        style={[styles.floatingAiButton, { bottom: 96 + insets.bottom }]}
      >
        <Sparkles size={24} color="#ffffff" fill="#ffffff" />
      </Pressable>

      {/* AI RAG Chatbot Modal */}
      <Modal
        visible={isCalculatorVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setIsCalculatorVisible(false)}
      >
        <AIChatbotScreen
          onClose={() => setIsCalculatorVisible(false)}
          onOpenCourse={(courseId) => {
            setIsCalculatorVisible(false);
            setActiveTab('courses');
            setOpenCourseId(courseId);
          }}
        />
      </Modal>

      {/* Payment Success Modal */}
      <Modal
        visible={showPaymentSuccessModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowPaymentSuccessModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <CheckCircle size={60} color="#28a745" style={{ marginBottom: 16 }} />
            <Text style={styles.modalTitle}>
              {paymentSuccessType === 'enrollment' ? 'Course Unlocked! 🎉' : 'Payment Successful! 🎉'}
            </Text>
            <Text style={styles.modalSubtitle}>
              {paymentSuccessType === 'enrollment'
                ? 'Your payment was confirmed. The course is now unlocked — start learning right away!'
                : 'Thank you for your purchase! Your order has been confirmed.'}
            </Text>
            <Pressable
              onPress={() => setShowPaymentSuccessModal(false)}
              style={styles.successDoneBtn}
            >
              <Text style={styles.successDoneBtnText}>
                {paymentSuccessType === 'enrollment' ? 'Start Learning' : 'Continue Shopping'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#7046A5',
  },
  homeScroll: {
    backgroundColor: '#FAF8FC',
  },
  dashboardScroll: {
    flexGrow: 1,
    paddingBottom: 100,
    width: '100%',
  },
  dashboardHeader: {
    paddingTop: 16,
    paddingBottom: 20,
    marginBottom: 4,
    position: 'relative',
  },
  headerWatermark: {
    position: 'absolute',
    top: -18,
    right: 34,
    opacity: 0.2,
  },
  headerWave: {
    position: 'absolute',
    left: 0,
    bottom: -1,
  },
  userInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 22,
    marginBottom: 12,
  },
  greetingText: {
    fontSize: 15,
    color: '#EEE8F5',
    fontFamily: 'serif',
  },
  cravingText: {
    fontSize: 23,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'serif',
    marginTop: 4,
  },
  notificationButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationDot: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
    top: 10,
    right: 11,
    backgroundColor: '#ED5672',
  },
  searchContainer: {
    paddingHorizontal: 18,
  },
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 28,
    paddingHorizontal: 16,
    height: 46,
    borderWidth: 1,
    borderColor: '#E8E2ED',
    shadowColor: '#241a32',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
    elevation: 2,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#292536',
    fontFamily: 'DM Sans',
  },
  filterBtn: {
    width: 36,
    height: 36,
    backgroundColor: '#EEE8F5',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoSection: {
    paddingHorizontal: 16,
    marginTop: 0,
    marginBottom: 24,
  },
  promoCard: {
    width: '100%',
    height: 160,
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#F6EAE8',
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.12,
    shadowRadius: 9,
    elevation: 4,
  },
  promoImage: {
    width: '54%',
    height: '100%',
    position: 'absolute',
    right: 0,
  },
  promoContent: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: '55%',
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: 'rgba(248, 238, 235, 0.96)',
    borderTopRightRadius: 28,
    borderBottomRightRadius: 28,
    justifyContent: 'flex-start',
  },
  promoBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: '#A13DB5',
  },
  promoDiscount: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    fontFamily: 'DM Sans',
  },
  promoTitle: {
    color: '#292536',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'serif',
    marginTop: 7,
  },
  promoSubtitle: {
    color: '#514B5D',
    fontSize: 12,
    marginTop: 3,
    fontFamily: 'DM Sans',
  },
  promoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    marginTop: 9,
    paddingHorizontal: 13,
    paddingVertical: 7,
    backgroundColor: '#7046A5',
    borderRadius: 20,
  },
  promoButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  promoDots: {
    position: 'absolute',
    bottom: 10,
    left: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  promoDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#D5BFD8',
  },
  promoDotActive: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#7046A5',
  },
  categoriesSection: {
    paddingHorizontal: 18,
    marginBottom: 30,
  },
  categoriesContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  categoryItem: {
    alignItems: 'center',
    width: '20%',
  },
  categoryImage: {
    width: 56,
    height: 53,
    marginBottom: 4,
  },
  seeAllCategoryIcon: {
    width: 56,
    height: 53,
    marginBottom: 4,
    borderRadius: 18,
    backgroundColor: '#EEE8F5',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4C386B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#292536',
    fontFamily: 'serif',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  sectionAccent: {
    width: 4,
    height: 28,
    borderRadius: 2,
    backgroundColor: '#9E55E8',
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
  },
  seeAllAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  seeAllLink: {
    fontSize: 13,
    color: '#7046A5',
    fontWeight: '700',
    fontFamily: 'serif',
  },
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 18,
    justifyContent: 'space-between',
    gap: 10,
  },
  productCard: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    width: '48.5%',
    overflow: 'hidden',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F1ECF5',
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  productImageContainer: {
    width: '100%',
    height: 124,
    overflow: 'hidden',
    position: 'relative',
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  productImagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEE8F5',
  },
  productsStateCard: {
    minHeight: 110,
    marginHorizontal: 18,
    marginBottom: 12,
    padding: 18,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEE8F5',
  },
  productsStateText: {
    color: '#756390',
    fontSize: 13,
    textAlign: 'center',
    fontFamily: 'serif',
  },
  productsRetryText: {
    color: '#7046A5',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  favoriteButton: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productInfo: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
  },
  productTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
    marginBottom: 4,
  },
  productAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  productAuthor: {
    fontSize: 11,
    color: '#756390',
    fontFamily: 'serif',
  },
  productMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
  },
  reviewCount: {
    fontSize: 10,
    color: '#756390',
    fontFamily: 'serif',
  },
  productMetaDivider: {
    width: 1,
    height: 17,
    marginHorizontal: 5,
    backgroundColor: '#E4D9EA',
  },
  productPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: '#7046A5',
    fontFamily: 'serif',
  },
  bottomTabBar: {
    position: 'absolute',
    bottom: 12,
    left: 16,
    right: 16,
    height: 68,
    backgroundColor: '#ffffff',
    borderRadius: 36,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 8,
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  bottomDecoration: {
    position: 'absolute',
    left: 0,
    bottom: 0,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconContainer: {
    width: 38,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  tabLabelGroup: {
    alignItems: 'center',
    minHeight: 20,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#81778E',
    fontFamily: 'serif',
  },
  activeTabLabel: {
    color: '#7046A5',
    fontWeight: '700',
  },
  activeTabUnderline: {
    position: 'absolute',
    bottom: -7,
    width: 34,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#7046A5',
  },
  comingSoonContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 76,
  },
  comingSoonText: {
    fontSize: 16,
    color: '#817B8D',
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  floatingAiButton: {
    position: 'absolute',
    bottom: 96,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#7046A5',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 6,
  },
  cartBadge: {
    position: 'absolute',
    top: -2,
    right: 1,
    backgroundColor: '#9E55E8',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 15,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1c1b24',
    marginBottom: 8,
    textAlign: 'center',
    fontFamily: 'DM Sans',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#7a798a',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
    fontFamily: 'DM Sans',
  },
  successDoneBtn: {
    backgroundColor: '#5c51f3',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
  },
  successDoneBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
});
