import React, { useCallback, useState, useEffect } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  TextInput,
  Pressable,
  ScrollView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import {
  ArrowLeft,
  Heart,
  LayoutGrid,
  Search,
  Star,
  Home as HomeIcon,
  GraduationCap,
  User as UserIcon,
  ShoppingBag,
  X,
  ChefHat,
  Cake,
  SlidersHorizontal,
} from 'lucide-react-native';
import { useAppStore } from '@/store/useAppStore';
import { formatCurrency } from '@/constants/currency';
import { apiClient } from '@/services/apiClient';
import { CatalogProduct, normalizeProductsResponse } from '@/services/productCatalog';
import { StatusBar } from 'expo-status-bar';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const getCategoryEmoji = (category: string) => {
  if (category === 'Cakes') return '🍰';
  if (category === 'Pastries') return '🥐';
  if (category === 'Cookies') return '🍪';
  if (category === 'Breads') return '🍞';
  if (category === 'Keto') return '🌾';
  return '';
};

function ProductCard({
  item,
  isSaved,
  onPress,
  onAddToCart,
  onToggleSave,
}: {
  item: CatalogProduct;
  isSaved: boolean;
  onPress: () => void;
  onAddToCart: () => void;
  onToggleSave: () => void;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <View style={styles.productCard}>
      <View style={styles.productImageContainer}>
        <Pressable onPress={onPress} style={styles.productImagePressable}>
          {item.image ? (
            <Image source={item.image} style={styles.productImage} contentFit="cover" />
          ) : (
            <View style={styles.productImagePlaceholder}>
              <Cake size={36} color="#B995D7" strokeWidth={1.4} />
            </View>
          )}
        </Pressable>
        {item.isPopular && (
          <View style={styles.popularBadge}>
            <Star size={10} color="#ffffff" fill="#ffffff" />
            <Text style={styles.popularBadgeText}>Popular</Text>
          </View>
        )}
        <Pressable
          onPress={onToggleSave}
          style={styles.favoriteButton}
          accessibilityRole="button"
          accessibilityLabel={isSaved ? `Remove ${item.title} from saved items` : `Save ${item.title}`}
        >
          <Heart size={16} color={isSaved ? '#7046A5' : '#7046A5'} fill={isSaved ? '#7046A5' : 'transparent'} />
        </Pressable>
      </View>
      <View style={styles.productInfo}>
        <Pressable onPress={onPress}>
          <Text style={styles.productTitle} numberOfLines={1}>{item.title}</Text>
          <Text style={styles.productAuthor} numberOfLines={1}>By {item.bakerName}</Text>
        </Pressable>
        <View style={styles.priceRatingRow}>
          <View style={styles.ratingRow}>
            <Star size={11} color="#F1AB38" fill="#F1AB38" />
            <Text style={styles.ratingText}>{item.rating.toFixed(1)}</Text>
          </View>
          <Text style={styles.productPrice}>{formatCurrency(Number(item.price))}</Text>
        </View>
        <AnimatedPressable
          onPress={onAddToCart}
          onPressIn={() => { scale.value = withSpring(0.92, { damping: 10, stiffness: 200 }); }}
          onPressOut={() => { scale.value = withSpring(1, { damping: 10, stiffness: 200 }); }}
          style={[styles.addButton, animatedStyle]}
        >
          <LinearGradient
            colors={['#9E55E8', '#6817B8']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.addButtonGradient}
          >
            <ShoppingBag size={15} color="#ffffff" />
            <Text style={styles.addButtonText}>Add to Cart</Text>
          </LinearGradient>
        </AnimatedPressable>
      </View>
    </View>
  );
}

export default function ProductsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const routeParams = useLocalSearchParams();
  const { cartCount, addToCart, savedItems, toggleSaveItem } = useAppStore();
  const [searchQuery, setSearchQuery] = useState((routeParams.search as string) || '');
  const [activeCategory, setActiveCategory] = useState((routeParams.category as string) || 'All');
  const [productsList, setProductsList] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (routeParams.search !== undefined) {
      setSearchQuery((routeParams.search as string) || '');
    }
    if (routeParams.category !== undefined) {
      setActiveCategory((routeParams.category as string) || 'All');
    }
  }, [routeParams.search, routeParams.category]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params: Record<string, string | number> = { limit: 100 };
      if (activeCategory !== 'All') params.category = activeCategory;
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const res = await apiClient.get('/products', { params });
      setProductsList(normalizeProductsResponse(res.data));
    } catch (error) {
      console.warn('Could not fetch products from API:', error);
      setProductsList([]);
      setLoadError('Could not connect to the product catalog. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [activeCategory, searchQuery]);

  useFocusEffect(
    useCallback(() => {
      void fetchProducts();
    }, [fetchProducts])
  );

  const navigateToDetails = (item: CatalogProduct) => {
    router.push({
      pathname: '/details',
      params: { id: item.id },
    });
  };

  // Filter products
  const filteredProducts = productsList.filter((item) => {
    const matchesCategory = activeCategory === 'All' ||
      item.category === activeCategory ||
      (activeCategory === 'Breads' && item.category === 'Bread');
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch = !q ||
      (item.title && item.title.toLowerCase().includes(q)) ||
      (item.description && item.description.toLowerCase().includes(q)) ||
      (item.bakerName && item.bakerName.toLowerCase().includes(q)) ||
      (item.category && item.category.toLowerCase().includes(q));
    return matchesCategory && matchesSearch;
  });

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[styles.scrollContainer, { paddingBottom: 112 + insets.bottom }]}
        bounces={true}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <LinearGradient
            colors={['#3A0F68', '#7529BB', '#A64BE0']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
          <Image
            source={require('../../assets/images/home-featured-chocolate.png')}
            style={styles.headerArtwork}
            contentFit="cover"
          />
          <LinearGradient
            colors={['rgba(55, 14, 96, 0.98)', 'rgba(86, 24, 145, 0.82)', 'rgba(100, 25, 160, 0.2)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          {/* Title Row */}
          <View style={styles.titleRow}>
            <Pressable onPress={() => router.back()} style={styles.headerIconCircle} hitSlop={12}>
              <ArrowLeft size={18} color="#ffffff" />
            </Pressable>
            <View style={styles.headerTitleGroup}>
              <View style={styles.headerEyebrow}>
                <ChefHat size={17} color="#F1DFFF" />
                <Text style={styles.headerEyebrowText}>Freshly Baked</Text>
              </View>
              <Text style={styles.headerTitle}>All Products</Text>
              <Text style={styles.headerSubtitle}>Freshly Baked, Just for You</Text>
            </View>
            <View style={styles.headerArtMark}>
              <Cake size={26} color="#ffffff" strokeWidth={1.6} />
            </View>
          </View>

          {/* Search Input wrapper */}
          <View style={styles.searchContainer}>
            <View style={styles.searchWrapper}>
              <Search size={17} color="#817B8D" style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search products, bakers..."
                placeholderTextColor="#817B8D"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.trim().length > 0 && (
                <Pressable onPress={() => setSearchQuery('')} style={{ padding: 4 }}>
                  <X size={16} color="#817B8D" />
                </Pressable>
              )}
              <Pressable
                onPress={() => {
                  setSearchQuery('');
                  setActiveCategory('All');
                }}
                style={styles.filterButton}
                accessibilityRole="button"
                accessibilityLabel="Clear product filters"
              >
                <SlidersHorizontal size={18} color="#7046A5" />
              </Pressable>
            </View>
          </View>
        </View>

        {/* Categories Horizontal Scroll */}
        <ScrollView
          horizontal
          style={styles.categoryScroll}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesContainer}
        >
          {['All', 'Cakes', 'Pastries', 'Cookies', 'Keto', 'Breads'].map((category) => {
            const isActive = activeCategory === category;
            return (
              <Pressable
                key={category}
                onPress={() => setActiveCategory(category)}
                style={[
                  styles.categoryPill,
                  {
                    backgroundColor: isActive ? '#7046A5' : '#ffffff',
                    borderColor: isActive ? '#7046A5' : '#EEE8F5',
                    borderWidth: 1,
                  },
                ]}
              >
                {category === 'All' ? (
                  <LayoutGrid size={15} color={isActive ? '#ffffff' : '#7046A5'} />
                ) : (
                  <Text style={styles.categoryEmoji}>{getCategoryEmoji(category)}</Text>
                )}
                <Text style={[styles.categoryText, { color: isActive ? '#ffffff' : '#7046A5' }]}>
                  {category}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loadError && (
          <View style={styles.productErrorNotice}>
            <Text style={styles.productErrorText}>{loadError}</Text>
            <Pressable onPress={() => void fetchProducts()} accessibilityRole="button">
              <Text style={styles.productRetryText}>Retry</Text>
            </Pressable>
          </View>
        )}

        {/* Products Catalog Grid */}
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color="#7046A5" />
            <Text style={styles.emptyText}>Loading products...</Text>
          </View>
        ) : (
          <>
            <View style={styles.productsGrid}>
              {filteredProducts.map((item, index) => (
                <ProductCard
                  key={item.id || item.title || index}
                  item={item}
                  isSaved={savedItems.includes(item.title)}
                  onPress={() => navigateToDetails(item)}
                  onToggleSave={() => toggleSaveItem(item.title)}
                  onAddToCart={() => {
                    void addToCart(item);
                  }}
                />
              ))}
            </View>

            {filteredProducts.length === 0 && (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No products found matching filters.</Text>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Bottom navigation matches the main dashboard */}
      <View style={[styles.bottomTabBar, { bottom: Math.max(insets.bottom + 12, 12) }]}>
        {/* Home Tab */}
        <Pressable onPress={() => router.replace('/?tab=home')} style={styles.tabItem}>
          <View style={styles.tabIconContainer}>
            <HomeIcon size={19} color="#817b8d" />
          </View>
          <Text style={styles.tabLabel}>Home</Text>
          <View style={styles.tabIndicatorPlaceholder} />
        </Pressable>

        {/* Courses Tab */}
        <Pressable onPress={() => router.replace('/?tab=courses')} style={styles.tabItem}>
          <View style={styles.tabIconContainer}>
            <GraduationCap size={19} color="#817b8d" />
          </View>
          <Text style={styles.tabLabel}>Courses</Text>
          <View style={styles.tabIndicatorPlaceholder} />
        </Pressable>

        <Pressable onPress={() => void fetchProducts()} style={styles.tabItem} accessibilityState={{ selected: true }}>
          <View style={[styles.tabIconContainer, styles.tabIconActive]}>
            <Cake size={19} color="#7046A5" />
          </View>
          <Text style={[styles.tabLabel, styles.tabLabelActive]}>Products</Text>
          <View style={styles.tabActiveIndicator} />
        </Pressable>

        {/* Cart Tab */}
        <Pressable onPress={() => router.replace('/?tab=cart')} style={styles.tabItem}>
          <View style={styles.tabIconContainer}>
            <ShoppingBag size={19} color="#817b8d" />
            {cartCount > 0 && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartCount}</Text>
              </View>
            )}
          </View>
          <Text style={styles.tabLabel}>Cart</Text>
          <View style={styles.tabIndicatorPlaceholder} />
        </Pressable>

        {/* Profile Tab */}
        <Pressable onPress={() => router.replace('/?tab=profile')} style={styles.tabItem}>
          <View style={styles.tabIconContainer}>
            <UserIcon size={19} color="#817b8d" />
          </View>
          <Text style={styles.tabLabel}>Profile</Text>
          <View style={styles.tabIndicatorPlaceholder} />
        </Pressable>
      </View>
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
    paddingBottom: 112,
  },
  header: {
    backgroundColor: '#57208B',
    paddingTop: 12,
    paddingBottom: 18,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  headerArtwork: {
    position: 'absolute',
    top: -20,
    right: -24,
    width: '66%',
    height: 190,
    opacity: 0.74,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 14,
  },
  headerTitleGroup: {
    flex: 1,
  },
  headerEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 1,
  },
  headerEyebrowText: {
    color: '#F1DFFF',
    fontSize: 11,
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  headerTitle: {
    fontSize: 25,
    fontWeight: '800',
    color: '#ffffff',
    fontFamily: 'serif',
    lineHeight: 29,
  },
  headerSubtitle: {
    color: '#F1DFFF',
    fontSize: 11,
    fontStyle: 'italic',
    fontFamily: 'serif',
    marginTop: 1,
  },
  headerIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerArtMark: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchContainer: {
    paddingHorizontal: 20,
  },
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF8FC',
    borderRadius: 28,
    paddingHorizontal: 16,
    height: 48,
    borderWidth: 1,
    borderColor: '#F1ECF5',
    shadowColor: '#2A1740',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  searchIcon: {
    marginRight: 9,
    color: '#7046A5',
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#292536',
    fontFamily: 'DM Sans',
  },
  filterButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  categoriesContainer: {
    paddingHorizontal: 20,
    gap: 8,
    alignItems: 'center',
  },
  categoryScroll: {
    flexGrow: 0,
    height: 48,
    marginBottom: 12,
  },
  categoryPill: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 22,
    marginRight: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryEmoji: {
    fontSize: 14,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#7046A5',
    fontFamily: 'DM Sans',
  },
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    gap: 12,
    paddingBottom: 24,
  },
  productCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    width: '48%',
    padding: 0,
    marginBottom: 2,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 2,
    overflow: 'hidden',
  },
  productImageContainer: {
    width: '100%',
    height: 108,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#EEE8F5',
  },
  productImagePressable: {
    width: '100%',
    height: '100%',
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  productImagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAF8FC',
  },
  popularBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: '#8D32C5',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  popularBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  addButton: {
    width: '100%',
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    marginTop: 8,
  },
  addButtonGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  addButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  favoriteButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 2,
  },
  productInfo: {
    padding: 10,
  },
  productTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
    marginBottom: 2,
  },
  productAuthor: {
    fontSize: 11,
    color: '#817B8D',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  priceRatingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 7,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'DM Sans',
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#7046A5',
    fontFamily: 'DM Sans',
  },
  productErrorNotice: {
    marginHorizontal: 24,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FDECEE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  productErrorText: {
    flex: 1,
    color: '#E5484D',
    fontSize: 12,
    fontFamily: 'DM Sans',
  },
  productRetryText: {
    color: '#7046A5',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 36,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
  },
  emptyText: {
    fontSize: 14,
    color: '#817B8D',
    fontFamily: 'DM Sans',
  },
  bottomTabBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: 70,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#EEE8F5',
    borderRadius: 28,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 8,
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  tabIconContainer: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabIconActive: {
    backgroundColor: '#EEE8F5',
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '500',
    fontFamily: 'DM Sans',
    color: '#817B8D',
  },
  tabLabelActive: {
    color: '#7046A5',
    fontWeight: '700',
  },
  tabActiveIndicator: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#7046A5',
    marginTop: 2,
  },
  tabIndicatorPlaceholder: {
    height: 6,
    marginTop: 2,
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#E5484D',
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
});
