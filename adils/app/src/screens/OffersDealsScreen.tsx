import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  Cake,
  Calendar,
  Check,
  ChefHat,
  Copy,
  RefreshCw,
  ShoppingBag,
  Star,
  Store,
  Tag,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BakeryHeader, headerIconStyle } from '@/components/BakeryHeader';
import { formatCurrency } from '@/constants/currency';
import { apiClient } from '@/services/apiClient';
import { CatalogProduct, normalizeProductsResponse } from '@/services/productCatalog';
import { useAppStore } from '@/store/useAppStore';

interface OffersDealsScreenProps {
  onBack?: () => void;
}

interface LiveDeal {
  _id: string;
  title: string;
  description: string;
  promoCode: string;
  discountType: 'percentage' | 'fixed' | 'free_delivery';
  discountValue: number;
  badgeText: string;
  minOrderAmount: number;
  category: string;
  image?: string;
  shopName: string;
  createdByRole: 'admin' | 'shop_owner';
  expiresAt?: string | null;
}

const FALLBACK_DEALS: LiveDeal[] = [
  {
    _id: 'default:bakefirst',
    title: 'Your First BakeHouse Order',
    description: 'Valid on artisan cakes & pastries above Rs. 500.',
    promoCode: 'BAKEFIRST',
    discountType: 'percentage',
    discountValue: 20,
    badgeText: '20% OFF',
    minOrderAmount: 500,
    category: 'All',
    shopName: 'BakeHouse Official',
    createdByRole: 'admin',
  },
];

export default function OffersDealsScreen({ onBack }: OffersDealsScreenProps) {
  const router = useRouter();
  const { addToCart, setToastMessage } = useAppStore();
  const [liveDeals, setLiveDeals] = useState<LiveDeal[]>([]);
  const [deals, setDeals] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const resolveMediaUrl = (uri?: string) => {
    if (!uri) return '';
    if (uri.startsWith('/')) {
      const origin = apiClient.defaults.baseURL?.replace(/\/api\/v1\/?$/, '') || '';
      return `${origin}${uri}`;
    }
    return uri;
  };

  const fetchOffersAndProducts = useCallback(async () => {
    const [dealsRes, productsRes] = await Promise.allSettled([
      apiClient.get('/deals'),
      apiClient.get('/products', { params: { limit: 24 } }),
    ]);

    const nextLiveDeals: LiveDeal[] =
      dealsRes.status === 'fulfilled' && Array.isArray(dealsRes.value.data?.data)
        ? dealsRes.value.data.data
        : [];

    let nextProducts: CatalogProduct[] = [];
    if (productsRes.status === 'fulfilled') {
      const list = normalizeProductsResponse(productsRes.value.data);
      nextProducts = [...list]
        .sort((a, b) => {
          if (b.discount !== a.discount) return b.discount - a.discount;
          return Number(b.isPopular) - Number(a.isPopular);
        })
        .slice(0, 8);
    }

    return { nextLiveDeals, nextProducts };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      fetchOffersAndProducts()
        .then(({ nextLiveDeals, nextProducts }) => {
          if (!mounted) return;
          setLiveDeals(nextLiveDeals);
          setDeals(nextProducts);
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
      return () => {
        mounted = false;
      };
    }, [fetchOffersAndProducts])
  );

  const refreshAll = async () => {
    setLoading(true);
    try {
      const { nextLiveDeals, nextProducts } = await fetchOffersAndProducts();
      setLiveDeals(nextLiveDeals);
      setDeals(nextProducts);
    } finally {
      setLoading(false);
    }
  };

  const displayDeals = liveDeals.length > 0 ? liveDeals : FALLBACK_DEALS;

  const handleBack = () => {
    if (onBack) onBack();
    else router.back();
  };

  const handleCopyCode = (code: string) => {
    setCopiedCode(code);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setToastMessage(`Promo code ${code} ready to use at checkout`);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />
      <LinearGradient colors={['#FAF6FF', '#F3EAFB', '#ECE0FA']} style={styles.gradientBg}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <BakeryHeader
            eyebrow="BakeHouse Specials"
            title="Offers & Deals"
            subtitle="Special discounts & offers from BakeHouse & shops"
            waveColor="#FAF6FF"
            left={
              <Pressable
                onPress={handleBack}
                style={headerIconStyle}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <ArrowLeft size={18} color="#FFFFFF" />
              </Pressable>
            }
            right={
              <Pressable
                onPress={() => void refreshAll()}
                disabled={loading}
                style={headerIconStyle}
                accessibilityRole="button"
                accessibilityLabel="Refresh deals"
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <RefreshCw size={17} color="#FFFFFF" />
                )}
              </Pressable>
            }
          />

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionAccent} />
              <Text style={styles.sectionTitle}>Special Deals</Text>
            </View>

            {displayDeals.map((offer, idx) => {
              const isCopied = offer.promoCode ? copiedCode === offer.promoCode : false;
              const colors: [string, string] =
                idx % 2 === 0 ? ['#FCEBF4', '#F3E7FD'] : ['#F5ECFF', '#E9DBFA'];
              const dealImg = resolveMediaUrl(offer.image);
              return (
                <LinearGradient
                  key={offer._id}
                  colors={colors}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.offerCard}
                >
                  {dealImg ? (
                    <Image
                      source={{ uri: dealImg }}
                      style={styles.offerImage}
                      contentFit="cover"
                    />
                  ) : null}

                  <View style={styles.offerTopRow}>
                    <LinearGradient
                      colors={['#9E42C8', '#6B34A6']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.offerBadge}
                    >
                      <Tag size={12} color="#FFFFFF" fill="#FFFFFF" />
                      <Text style={styles.offerBadgeText}>{offer.badgeText}</Text>
                    </LinearGradient>

                    <View style={styles.shopTag}>
                      <Store size={12} color="#5D3296" />
                      <Text style={styles.shopTagText}>{offer.shopName}</Text>
                    </View>
                  </View>

                  <Text style={styles.offerTitle}>{offer.title}</Text>
                  {offer.description ? (
                    <Text style={styles.offerSubtitle}>{offer.description}</Text>
                  ) : null}

                  {offer.minOrderAmount > 0 || offer.expiresAt ? (
                    <View style={styles.metaRow}>
                      {offer.minOrderAmount > 0 ? (
                        <Text style={styles.metaInfoText}>Min Rs. {offer.minOrderAmount}</Text>
                      ) : null}
                      {offer.expiresAt ? (
                        <View style={styles.metaDateRow}>
                          <Calendar size={11} color="#6E6782" />
                          <Text style={styles.metaInfoText}>
                            Ends {new Date(offer.expiresAt).toLocaleDateString()}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={styles.offerFooter}>
                    {offer.promoCode ? (
                      <Pressable
                        onPress={() => handleCopyCode(offer.promoCode)}
                        style={styles.codePill}
                      >
                        <Text style={styles.codeText}>{offer.promoCode}</Text>
                        {isCopied ? (
                          <Check size={14} color="#2E9E5B" />
                        ) : (
                          <Copy size={14} color="#6B35A6" />
                        )}
                      </Pressable>
                    ) : (
                      <View style={styles.autoAppliedPill}>
                        <Text style={styles.autoAppliedText}>Auto-applied Offer</Text>
                      </View>
                    )}

                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/products',
                          params: {
                            ...(offer.category && offer.category !== 'All'
                              ? { category: offer.category }
                              : {}),
                            ...(offer.createdByRole === 'shop_owner' && offer.shopName
                              ? { search: offer.shopName }
                              : {}),
                          },
                        })
                      }
                      style={styles.shopDealBtn}
                    >
                      <Text style={styles.shopDealText}>Shop Deal</Text>
                    </Pressable>
                  </View>
                </LinearGradient>
              );
            })}
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionAccent} />
              <Text style={styles.sectionTitle}>Featured Discounted Treats</Text>
            </View>

            {loading ? (
              <ActivityIndicator size="large" color="#7046A5" style={{ marginVertical: 28 }} />
            ) : deals.length === 0 ? (
              <View style={styles.emptyCard}>
                <Tag size={28} color="#8D7BA8" />
                <Text style={styles.emptyTitle}>No product deals available right now</Text>
                <Text style={styles.emptySubtitle}>
                  Check out the special offers above or browse our fresh bakery menu.
                </Text>
              </View>
            ) : (
              <View style={styles.grid}>
                {deals.map((item) => {
                  const hasDiscount = item.discount > 0;
                  const finalPrice = hasDiscount
                    ? Math.round(item.price * (1 - item.discount / 100))
                    : item.price;

                  return (
                    <Pressable
                      key={item.id}
                      style={styles.productCard}
                      onPress={() => router.push({ pathname: '/details', params: { id: item.id } })}
                    >
                      <View style={styles.productImageBox}>
                        {item.image ? (
                          <Image source={item.image} style={styles.productImage} contentFit="cover" />
                        ) : (
                          <View style={styles.productPlaceholder}>
                            <Cake size={34} color="#B995D7" />
                          </View>
                        )}
                        <View style={styles.discountChip}>
                          <Text style={styles.discountChipText}>
                            {hasDiscount ? `${item.discount}% OFF` : 'HOT DEAL'}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.productBody}>
                        <Text style={styles.productTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <View style={styles.bakerRow}>
                          <ChefHat size={12} color="#7A4BB0" />
                          <Text style={styles.bakerText} numberOfLines={1}>
                            By {item.bakerName}
                          </Text>
                        </View>

                        <View style={styles.priceRow}>
                          <View>
                            <Text style={styles.priceText}>{formatCurrency(finalPrice)}</Text>
                            {hasDiscount ? (
                              <Text style={styles.originalPriceText}>
                                {formatCurrency(item.price)}
                              </Text>
                            ) : null}
                          </View>
                          <View style={styles.ratingBadge}>
                            <Star size={11} color="#F4B02A" fill="#F4B02A" />
                            <Text style={styles.ratingText}>{item.rating.toFixed(1)}</Text>
                          </View>
                        </View>

                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            addToCart({
                              id: item.id,
                              title: item.title,
                              price: finalPrice,
                              image: item.image || '',
                              bakerName: item.bakerName,
                            });
                            setToastMessage(`${item.title} added to cart`);
                          }}
                          style={styles.addBtn}
                        >
                          <ShoppingBag size={13} color="#FFFFFF" />
                          <Text style={styles.addBtnText}>Add Deal</Text>
                        </Pressable>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#4D1F86',
  },
  gradientBg: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 36,
  },
  section: {
    paddingHorizontal: 16,
    marginTop: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 12,
  },
  sectionAccent: {
    width: 4,
    height: 22,
    borderRadius: 2,
    backgroundColor: '#7B3CC2',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#241B3B',
    fontFamily: 'serif',
  },
  offerCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    padding: 16,
    marginBottom: 12,
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.09,
    shadowRadius: 12,
    elevation: 3,
  },
  offerImage: {
    width: '100%',
    height: 132,
    borderRadius: 14,
    marginBottom: 12,
  },
  offerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  offerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  offerBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  shopTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.85)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  shopTagText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#4B2A7B',
    fontFamily: 'serif',
  },
  offerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
  },
  offerSubtitle: {
    fontSize: 12.5,
    color: '#5C5470',
    fontFamily: 'serif',
    marginTop: 3,
    lineHeight: 17,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  metaDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaInfoText: {
    fontSize: 11,
    color: '#6E6782',
    fontFamily: 'serif',
  },
  offerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  codePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#9E55E8',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  codeText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#5B2D90',
    letterSpacing: 0.8,
  },
  autoAppliedPill: {
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  autoAppliedText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#5D3296',
    fontFamily: 'serif',
  },
  shopDealBtn: {
    backgroundColor: '#7046A5',
    paddingHorizontal: 16,
    paddingVertical: 8.5,
    borderRadius: 999,
  },
  shopDealText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#241B3B',
    fontFamily: 'serif',
  },
  emptySubtitle: {
    fontSize: 12.5,
    color: '#6E6782',
    textAlign: 'center',
    fontFamily: 'serif',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  productCard: {
    width: '48.2%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    overflow: 'hidden',
    marginBottom: 12,
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  productImageBox: {
    width: '100%',
    height: 118,
    position: 'relative',
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  productPlaceholder: {
    flex: 1,
    backgroundColor: '#EFE4FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discountChip: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: '#7B3CC2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  discountChipText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  productBody: {
    padding: 10,
  },
  productTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
  },
  bakerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  bakerText: {
    fontSize: 11,
    color: '#6E6782',
    fontFamily: 'serif',
    flex: 1,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  priceText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#6B35A6',
    fontFamily: 'serif',
  },
  originalPriceText: {
    fontSize: 10.5,
    color: '#9A8FB0',
    textDecorationLine: 'line-through',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FAF5FF',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#221B38',
  },
  addBtn: {
    marginTop: 9,
    backgroundColor: '#7046A5',
    borderRadius: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'serif',
  },
});
