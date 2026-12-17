import AICalculatorScreen from '@/screens/AICalculatorScreen';
import AIChatbotScreen from '@/screens/AIChatbotScreen';
import CartScreen from '@/screens/CartScreen';
import CoursesScreen from '@/screens/CoursesScreen';
import CustomizeScreen from '@/screens/CustomizeScreen';
import ProfileScreen from '@/screens/ProfileScreen';
import { NavigationDrawer, type DrawerRouteKey } from '@/components/NavigationDrawer';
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
  MapPin,
  Menu,
  Search,
  ShoppingBag,
  ShoppingCart,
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
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCalculatorVisible, setIsCalculatorVisible] = useState(false);
  const [showPaymentSuccessModal, setShowPaymentSuccessModal] = useState(false);
  const [paymentSuccessType, setPaymentSuccessType] = useState<'order' | 'enrollment'>('order');
  const [coursesRefreshKey, setCoursesRefreshKey] = useState(0);
  const [openCourseId, setOpenCourseId] = useState<string | null>(null);
  const [featuredProducts, setFeaturedProducts] = useState<CatalogProduct[]>([]);
  const [featuredProductsLoading, setFeaturedProductsLoading] = useState(true);
  const [featuredProductsError, setFeaturedProductsError] = useState(false);
  const [specialDeals, setSpecialDeals] = useState<
    {
      _id: string;
      title: string;
      description: string;
      promoCode: string;
      badgeText: string;
      category: string;
      image: string;
      shopName: string;
      createdByRole: 'admin' | 'shop_owner';
    }[]
  >([]);
  const [activeSpecialDealIndex, setActiveSpecialDealIndex] = useState(0);
  const specialDealsSliderRef = React.useRef<ScrollViewInstance>(null);
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const promoSliderRef = React.useRef<ScrollViewInstance>(null);
  const promoBannerWidth = Math.max(screenWidth - 32, 1);
  const greetingName = user?.name?.trim().split(/\s+/)[0] || 'Arsalan';

  const resolveMediaUrl = (uri?: string) => {
    if (!uri) return '';
    if (uri.startsWith('/')) {
      const origin = apiClient.defaults.baseURL?.replace(/\/api\/v1\/?$/, '') || '';
      return `${origin}${uri}`;
    }
    return uri;
  };

  const fetchSpecialDeals = React.useCallback(async () => {
    try {
      const response = await apiClient.get('/deals');
      const list = Array.isArray(response.data?.data) ? response.data.data : [];
      setSpecialDeals(list);
    } catch {
      // keep existing deals on transient error
    }
  }, []);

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
      void fetchSpecialDeals();
    }, [fetchFeaturedProducts, fetchSpecialDeals])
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

  const handleSelectDrawerRoute = (route: DrawerRouteKey) => {
    router.push(`/${route}`);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="light" />

      {/* Dashboard Main View */}
      {activeTab === 'home' && (
        <LinearGradient
          colors={['#FAF6FF', '#F4ECFC', '#EDE1FA']}
          style={styles.homeGradientBg}
        >
          <ScrollView
            style={styles.homeScroll}
            contentContainerStyle={[styles.dashboardScroll, { paddingBottom: 108 + insets.bottom }]}
            bounces={true}
            showsVerticalScrollIndicator={false}
          >
            <LinearGradient
              colors={['#4D1F86', '#7A3CC0', '#6029A4']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.dashboardHeader}
            >
              {/* Subtle decorative watermark & doodles */}
              <ChefHat
                size={94}
                color="rgba(255,255,255,0.12)"
                strokeWidth={1.3}
                style={styles.heroChefCenterWatermark}
              />
              <View style={styles.heroHeartRight}>
                <Heart size={14} color="rgba(255,255,255,0.52)" strokeWidth={1.7} />
              </View>
              <View style={styles.heroChefDoodleRight}>
                <ChefHat size={24} color="rgba(255,255,255,0.55)" strokeWidth={1.5} />
              </View>

              {/* Top Navigation Bar: Hamburger + Greeting + MapPin / Bell / Cart */}
              <View style={styles.topNavRow}>
                <View style={styles.topNavLeft}>
                  <Pressable
                    onPress={() => setIsDrawerOpen(true)}
                    style={styles.headerCircleBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Open navigation menu"
                  >
                    <Menu size={20} color="#FFFFFF" strokeWidth={2.2} />
                  </Pressable>
                  <View style={styles.greetingStack}>
                    <Text style={styles.greetingTop}>Good morning,</Text>
                    <Text style={styles.greetingNameText} numberOfLines={1}>
                      {greetingName} 👋
                    </Text>
                  </View>
                </View>

                <View style={styles.topNavRight}>
                  <Pressable
                    onPress={() => handleSelectDrawerRoute('bakers')}
                    style={styles.headerCircleBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Find nearby bakers"
                  >
                    <MapPin size={18} color="#FFFFFF" strokeWidth={2} />
                  </Pressable>

                  <Pressable
                    onPress={() => handleSelectDrawerRoute('track-orders')}
                    style={styles.headerCircleBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Track orders and updates"
                  >
                    <Bell size={18} color="#FFFFFF" strokeWidth={2} />
                    <View style={styles.notificationDot} />
                  </Pressable>

                  <Pressable
                    onPress={() => setActiveTab('cart')}
                    style={styles.headerCircleBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Open cart"
                  >
                    <ShoppingCart size={18} color="#FFFFFF" strokeWidth={2} />
                    {cartCount > 0 ? (
                      <View style={styles.headerCartBadge}>
                        <Text style={styles.headerCartBadgeText}>{cartCount}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                </View>
              </View>

              <View style={styles.cravingRow}>
                <Text style={styles.cravingText}>What are you craving?</Text>
              </View>

              <View style={styles.searchContainer}>
                <View style={styles.searchWrapper}>
                  <Search size={19} color="#6D3CA0" style={styles.searchIcon} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search cakes, pastries..."
                    placeholderTextColor="#7C7290"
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
                    <SlidersHorizontal size={17} color="#5B2D90" />
                  </Pressable>
                </View>
              </View>

              <Svg width="100%" height={32} viewBox="0 0 400 32" preserveAspectRatio="none" style={styles.headerWave}>
                <Path
                  d="M0 10 C86 34, 185 2, 275 18 C332 28, 372 22, 400 10 L400 32 L0 32 Z"
                  fill="rgba(255,255,255,0.18)"
                />
                <Path
                  d="M0 14 C95 36, 295 36, 400 12 L400 32 L0 32 Z"
                  fill="#FAF6FF"
                />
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
                {HOME_BANNERS.map((banner) => (
                  <View key={banner.title} style={{ width: promoBannerWidth }}>
                    <LinearGradient
                      colors={['#FBE9F3', '#F5EAFC', '#FDF9FF']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.promoCard}
                    >
                      <Image
                        source={banner.image}
                        style={styles.promoImage}
                        contentFit="cover"
                      />
                      <LinearGradient
                        colors={['#FCEAF4', 'rgba(249,235,247,0.92)', 'rgba(249,235,247,0.0)']}
                        start={{ x: 0.25, y: 0.5 }}
                        end={{ x: 0.92, y: 0.5 }}
                        style={styles.promoImageFade}
                      />
                      <View style={styles.promoSparkleAccent}>
                        <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
                          <Path d="M4 10 L7 4 M10 9 L11 2 M15 11 L18 7" stroke="#5B2D90" strokeWidth={1.7} strokeLinecap="round" />
                        </Svg>
                      </View>
                      <View style={styles.promoContent}>
                        <LinearGradient
                          colors={['#9E42C8', '#6B34A6']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.promoBadge}
                        >
                          <Tag size={12} color="#ffffff" fill="#ffffff" />
                          <Text style={styles.promoDiscount}>{banner.badge}</Text>
                        </LinearGradient>
                        <Text style={styles.promoTitle} numberOfLines={1}>{banner.title}</Text>
                        <Text style={styles.promoSubtitle} numberOfLines={1}>
                          {banner.subtitle.startsWith('Use code ') ? (
                            <>
                              Use code <Text style={styles.promoSubtitleCode}>{banner.subtitle.replace('Use code ', '')}</Text>
                            </>
                          ) : (
                            banner.subtitle
                          )}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => handleOpenProductsPage(banner.category)}
                          style={styles.promoButtonWrap}
                        >
                          <LinearGradient
                            colors={['#8442CA', '#642FA0']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.promoButton}
                          >
                            <Text style={styles.promoButtonText}>{banner.button}</Text>
                            <ArrowRight size={15} color="#ffffff" strokeWidth={2.4} />
                          </LinearGradient>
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
                    </LinearGradient>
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
                    <View style={styles.categoryIconBox}>
                      <Image source={image} style={styles.categoryImage} contentFit="cover" />
                    </View>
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
                    <ArrowRight size={22} color="#5B2D90" strokeWidth={2.3} />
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
                <ArrowRight size={16} color="#5D3296" strokeWidth={2.2} />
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
                          <Heart
                            size={16}
                            color="#5E3196"
                            fill={isSaved ? '#6B35A6' : 'transparent'}
                            strokeWidth={2}
                          />
                        </Pressable>
                      </View>
                      <View style={styles.productInfo}>
                        <Text style={styles.productTitle} numberOfLines={1}>{product.title}</Text>
                        <View style={styles.productAuthorRow}>
                          <ChefHat size={13} color="#7A4BB0" strokeWidth={1.8} />
                          <Text style={styles.productAuthor} numberOfLines={1}>By {product.bakerName}</Text>
                        </View>
                        <View style={styles.productMetaRow}>
                          <View style={styles.ratingRow}>
                            <Star size={13} color="#F4B02A" fill="#F4B02A" />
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

            {/* Baker & Special Offers Slider (positioned below Featured Items) */}
            {specialDeals.length > 0 && (
              <View style={styles.specialDealsSection}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionTitleGroup}>
                    <View style={styles.sectionAccent} />
                    <Text style={styles.sectionTitle}>Special Offers</Text>
                  </View>
                  <Pressable onPress={() => handleSelectDrawerRoute('offers')} style={styles.seeAllAction}>
                    <Text style={styles.seeAllLink}>See All</Text>
                    <ArrowRight size={16} color="#5D3296" strokeWidth={2.2} />
                  </Pressable>
                </View>

                <View style={styles.specialDealsSliderWrap}>
                  <ScrollView
                    ref={specialDealsSliderRef}
                    horizontal
                    pagingEnabled
                    decelerationRate="fast"
                    showsHorizontalScrollIndicator={false}
                    onMomentumScrollEnd={(event) => {
                      const index = Math.round(event.nativeEvent.contentOffset.x / promoBannerWidth);
                      setActiveSpecialDealIndex(Math.min(index, specialDeals.length - 1));
                    }}
                  >
                    {specialDeals.map((deal) => {
                      const dealImg = resolveMediaUrl(deal.image);
                      return (
                        <View key={deal._id} style={{ width: promoBannerWidth }}>
                          <LinearGradient
                            colors={['#F5ECFF', '#EFE2FB', '#FDF9FF']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.promoCard}
                          >
                            <Image
                              source={dealImg ? { uri: dealImg } : HOME_BANNERS[0].image}
                              style={styles.promoImage}
                              contentFit="cover"
                            />
                            <LinearGradient
                              colors={['#F5ECFF', 'rgba(245,236,255,0.92)', 'rgba(245,236,255,0.0)']}
                              start={{ x: 0.25, y: 0.5 }}
                              end={{ x: 0.92, y: 0.5 }}
                              style={styles.promoImageFade}
                            />
                            <View style={styles.promoContent}>
                              <LinearGradient
                                colors={['#9E42C8', '#6B34A6']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.promoBadge}
                              >
                                <Tag size={12} color="#ffffff" fill="#ffffff" />
                                <Text style={styles.promoDiscount}>{deal.badgeText || 'SPECIAL'}</Text>
                              </LinearGradient>
                              <Text style={styles.promoTitle} numberOfLines={1}>{deal.title}</Text>
                              <Text style={styles.promoSubtitle} numberOfLines={1}>
                                {deal.shopName}
                                {deal.promoCode ? ` · ${deal.promoCode}` : ''}
                              </Text>
                              <Pressable
                                accessibilityRole="button"
                                onPress={() =>
                                  router.push({
                                    pathname: '/products',
                                    params: {
                                      ...(deal.category && deal.category !== 'All'
                                        ? { category: deal.category }
                                        : {}),
                                      ...(deal.createdByRole === 'shop_owner' && deal.shopName
                                        ? { search: deal.shopName }
                                        : {}),
                                    },
                                  })
                                }
                                style={styles.promoButtonWrap}
                              >
                                <LinearGradient
                                  colors={['#8442CA', '#642FA0']}
                                  start={{ x: 0, y: 0 }}
                                  end={{ x: 1, y: 0 }}
                                  style={styles.promoButton}
                                >
                                  <Text style={styles.promoButtonText}>Order Now</Text>
                                  <ArrowRight size={15} color="#ffffff" strokeWidth={2.4} />
                                </LinearGradient>
                              </Pressable>
                              {specialDeals.length > 1 && (
                                <View style={styles.promoDots}>
                                  {specialDeals.map((d, dotIndex) => (
                                    <Pressable
                                      key={d._id}
                                      hitSlop={8}
                                      onPress={() => {
                                        specialDealsSliderRef.current?.scrollTo({
                                          x: dotIndex * promoBannerWidth,
                                          animated: true,
                                        });
                                        setActiveSpecialDealIndex(dotIndex);
                                      }}
                                      style={[
                                        styles.promoDot,
                                        activeSpecialDealIndex === dotIndex && styles.promoDotActive,
                                      ]}
                                    />
                                  ))}
                                </View>
                              )}
                            </View>
                          </LinearGradient>
                        </View>
                      );
                    })}
                  </ScrollView>
                </View>
              </View>
            )}
          </ScrollView>
        </LinearGradient>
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
            <CheckCircle size={60} color="#2E9E5B" style={{ marginBottom: 16 }} />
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

      {/* Top-Left Hamburger Navigation Drawer */}
      <NavigationDrawer
        visible={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSelectRoute={handleSelectDrawerRoute}
        onOpenProducts={() => handleOpenProductsPage('All')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#7046A5',
  },
  homeGradientBg: {
    flex: 1,
  },
  homeScroll: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  dashboardScroll: {
    flexGrow: 1,
    paddingBottom: 100,
    width: '100%',
  },
  dashboardHeader: {
    paddingTop: 14,
    paddingBottom: 38,
    marginBottom: 8,
    position: 'relative',
    overflow: 'hidden',
  },
  heroChefCenterWatermark: {
    position: 'absolute',
    top: -12,
    left: '40%',
    transform: [{ rotate: '-10deg' }],
  },
  heroHeartRight: {
    position: 'absolute',
    top: 98,
    right: '21%',
    transform: [{ rotate: '12deg' }],
  },
  heroChefDoodleRight: {
    position: 'absolute',
    top: 74,
    right: 22,
    transform: [{ rotate: '14deg' }],
  },
  headerWave: {
    position: 'absolute',
    left: 0,
    bottom: -1,
  },
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 14,
  },
  topNavLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  greetingStack: {
    marginLeft: 11,
    flex: 1,
  },
  greetingTop: {
    fontSize: 13.5,
    color: '#F3EBFF',
    fontFamily: 'serif',
    lineHeight: 17,
  },
  greetingNameText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily: 'serif',
    lineHeight: 19,
  },
  topNavRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notificationDot: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
    top: 8,
    right: 9,
    backgroundColor: '#E5484D',
  },
  headerCartBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#9E55E8',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  headerCartBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  cravingRow: {
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  cravingText: {
    fontSize: 25,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'serif',
  },
  searchContainer: {
    paddingHorizontal: 18,
  },
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 28,
    paddingLeft: 16,
    paddingRight: 7,
    height: 50,
    borderWidth: 1,
    borderColor: '#EADDF9',
    shadowColor: '#3B1E66',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#292536',
    fontFamily: 'serif',
  },
  filterBtn: {
    width: 38,
    height: 38,
    backgroundColor: '#EBDDFB',
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoSection: {
    paddingHorizontal: 16,
    marginTop: 0,
    marginBottom: 22,
  },
  promoCard: {
    width: '100%',
    height: 166,
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#FCEBF4',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.88)',
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 4,
  },
  promoImage: {
    width: '62%',
    height: '100%',
    position: 'absolute',
    right: 0,
  },
  promoImageFade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '34%',
    width: '32%',
  },
  promoSparkleAccent: {
    position: 'absolute',
    top: 34,
    left: '48%',
  },
  promoContent: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: '58%',
    paddingHorizontal: 16,
    paddingVertical: 14,
    justifyContent: 'flex-start',
  },
  promoBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderRadius: 18,
  },
  promoDiscount: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    fontFamily: 'DM Sans',
  },
  promoTitle: {
    color: '#241B3B',
    fontSize: 18.5,
    fontWeight: '700',
    fontFamily: 'serif',
    marginTop: 8,
  },
  promoSubtitle: {
    color: '#4F4663',
    fontSize: 12,
    marginTop: 3,
    fontFamily: 'serif',
  },
  promoSubtitleCode: {
    color: '#6B36A6',
    fontWeight: '700',
  },
  promoButtonWrap: {
    alignSelf: 'flex-start',
    marginTop: 10,
  },
  promoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 15,
    paddingVertical: 7.5,
    borderRadius: 20,
    shadowColor: '#5B2D90',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 2,
  },
  promoButtonText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  promoDots: {
    position: 'absolute',
    bottom: 10,
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  promoDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#D9C5EB',
  },
  promoDotActive: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#6B36A6',
  },
  categoriesSection: {
    paddingHorizontal: 16,
    marginBottom: 26,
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
  categoryIconBox: {
    width: 56,
    height: 56,
    borderRadius: 19,
    overflow: 'hidden',
    backgroundColor: '#EFE5FB',
    marginBottom: 6,
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  categoryImage: {
    width: '100%',
    height: '100%',
  },
  seeAllCategoryIcon: {
    width: 56,
    height: 56,
    marginBottom: 6,
    borderRadius: 19,
    backgroundColor: '#EBDDFB',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#261E3D',
    fontFamily: 'serif',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    marginBottom: 14,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  sectionAccent: {
    width: 4,
    height: 22,
    borderRadius: 2,
    backgroundColor: '#7B3CC2',
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#241B3B',
    fontFamily: 'serif',
  },
  seeAllAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  seeAllLink: {
    fontSize: 13.5,
    color: '#5D3296',
    fontWeight: '700',
    fontFamily: 'serif',
  },
  specialDealsSection: {
    marginTop: 10,
    marginBottom: 14,
  },
  specialDealsSliderWrap: {
    paddingHorizontal: 16,
  },
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    justifyContent: 'space-between',
  },
  productCard: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    width: '48.2%',
    overflow: 'hidden',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EFE7FA',
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.09,
    shadowRadius: 12,
    elevation: 3,
  },
  productImageContainer: {
    width: '100%',
    height: 128,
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
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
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
    color: '#292536',
    marginBottom: 8,
    textAlign: 'center',
    fontFamily: 'DM Sans',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#756390',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
    fontFamily: 'DM Sans',
  },
  successDoneBtn: {
    backgroundColor: '#7046A5',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 26,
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
