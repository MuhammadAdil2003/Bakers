import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  MapPin,
  Search,
  Star,
  Store,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BakeryHeader, headerIconStyle } from '@/components/BakeryHeader';
import { apiClient } from '@/services/apiClient';
import { normalizeProductsResponse } from '@/services/productCatalog';

interface FindBakersScreenProps {
  onBack?: () => void;
}

interface BakerProfile {
  id: string;
  name: string;
  subtitle: string;
  location: string;
  avatar: string;
  rating: number;
  productCount: number;
  categories: string[];
  verifiedShop: boolean;
}

export default function FindBakersScreen({ onBack }: FindBakersScreenProps) {
  const router = useRouter();
  const [bakers, setBakers] = useState<BakerProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'All' | 'Verified' | 'Top Rated'>('All');

  const resolveImage = (uri?: string) => {
    if (!uri) return '';
    if (uri.startsWith('/')) {
      const origin = apiClient.defaults.baseURL?.replace(/\/api\/v1\/?$/, '') || '';
      return `${origin}${uri}`;
    }
    return uri;
  };

  const fetchBakerList = useCallback(async (): Promise<BakerProfile[]> => {
    const [publicBakersRes, productsRes] = await Promise.allSettled([
      apiClient.get('/shop-owner/public'),
      apiClient.get('/products', { params: { limit: 40 } }),
    ]);

    const map = new Map<string, BakerProfile>();

    if (publicBakersRes.status === 'fulfilled') {
      const list = publicBakersRes.value.data?.data || [];
      for (const item of list) {
        const shopName = String(item.shopName || item.ownerName || 'Home Baker').trim();
        const key = shopName.toLowerCase();
        map.set(key, {
          id: String(item.id),
          name: shopName,
          subtitle: item.description || `Artisan kitchen by ${item.ownerName || shopName}`,
          location: item.address || 'Local Home Kitchen',
          avatar: resolveImage(item.logo || item.avatarUrl),
          rating: 4.9,
          productCount: 0,
          categories: [],
          verifiedShop: true,
        });
      }
    }

    if (productsRes.status === 'fulfilled') {
      const products = normalizeProductsResponse(productsRes.value.data);
      for (const product of products) {
        const bakerName = product.bakerName?.trim() || 'BakeCraft';
        const key = bakerName.toLowerCase();
        const existing = map.get(key);
        if (existing) {
          existing.productCount += 1;
          if (product.category && !existing.categories.includes(product.category)) {
            existing.categories.push(product.category);
          }
          if (!existing.avatar && product.bakerAvatar) {
            existing.avatar = resolveImage(product.bakerAvatar);
          }
        } else {
          map.set(key, {
            id: `catalog:${key}`,
            name: bakerName,
            subtitle: product.bakerTitle || 'Specialty cakes & home-baked pastries',
            location: 'Nearby Home Kitchen',
            avatar: resolveImage(product.bakerAvatar),
            rating: product.rating || 4.8,
            productCount: 1,
            categories: product.category ? [product.category] : [],
            verifiedShop: false,
          });
        }
      }
    }

    return Array.from(map.values());
  }, []);

  useEffect(() => {
    let mounted = true;
    fetchBakerList()
      .then((list) => {
        if (mounted) setBakers(list);
      })
      .catch(() => {
        if (mounted) setBakers([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [fetchBakerList]);

  const filteredBakers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bakers.filter((baker) => {
      if (activeFilter === 'Verified' && !baker.verifiedShop) return false;
      if (activeFilter === 'Top Rated' && baker.rating < 4.7) return false;
      if (!q) return true;
      return (
        baker.name.toLowerCase().includes(q) ||
        baker.subtitle.toLowerCase().includes(q) ||
        baker.location.toLowerCase().includes(q) ||
        baker.categories.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [bakers, searchQuery, activeFilter]);

  const handleBack = () => {
    if (onBack) onBack();
    else router.back();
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
            eyebrow="Local Kitchens"
            title="Find Bakers"
            subtitle="Discover nearby home bakers"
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
          >
            <View style={styles.searchPill}>
              <Search size={17} color="#6D3CA0" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search bakers, area, or specialty..."
                placeholderTextColor="#7C7290"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery ? (
                <Pressable onPress={() => setSearchQuery('')}>
                  <X size={16} color="#7C7290" />
                </Pressable>
              ) : null}
            </View>
          </BakeryHeader>

          <View style={styles.filterRow}>
            {(['All', 'Verified', 'Top Rated'] as const).map((tab) => {
              const active = activeFilter === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => setActiveFilter(tab)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {tab}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.listContainer}>
            {loading ? (
              <ActivityIndicator size="large" color="#7046A5" style={{ marginVertical: 32 }} />
            ) : filteredBakers.length === 0 ? (
              <View style={styles.emptyCard}>
                <Store size={30} color="#8D7BA8" />
                <Text style={styles.emptyTitle}>No matching home bakers found</Text>
                <Text style={styles.emptySubtitle}>
                  Try clearing your search or switching the filter above.
                </Text>
              </View>
            ) : (
              filteredBakers.map((baker) => (
                <View key={baker.id} style={styles.bakerCard}>
                  <View style={styles.bakerHeader}>
                    <View style={styles.avatarRing}>
                      {baker.avatar ? (
                        <Image source={baker.avatar} style={styles.avatar} contentFit="cover" />
                      ) : (
                        <View style={styles.avatarFallback}>
                          <ChefHat size={22} color="#FFFFFF" />
                        </View>
                      )}
                    </View>

                    <View style={styles.bakerInfo}>
                      <View style={styles.nameRow}>
                        <Text style={styles.bakerName} numberOfLines={1}>
                          {baker.name}
                        </Text>
                        {baker.verifiedShop ? (
                          <CheckCircle2 size={15} color="#2E9E5B" />
                        ) : null}
                      </View>
                      <Text style={styles.bakerBio} numberOfLines={2}>
                        {baker.subtitle}
                      </Text>
                      <View style={styles.locationRow}>
                        <MapPin size={12} color="#7046A5" />
                        <Text style={styles.locationText} numberOfLines={1}>
                          {baker.location}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.metaFooter}>
                    <View style={styles.metaBadges}>
                      <View style={styles.ratingPill}>
                        <Star size={12} color="#F4B02A" fill="#F4B02A" />
                        <Text style={styles.ratingText}>{baker.rating.toFixed(1)}</Text>
                      </View>
                      {baker.productCount > 0 ? (
                        <View style={styles.countPill}>
                          <Text style={styles.countText}>
                            {baker.productCount} {baker.productCount === 1 ? 'item' : 'items'}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/products',
                          params: { search: baker.name },
                        })
                      }
                      style={styles.viewMenuBtn}
                    >
                      <Text style={styles.viewMenuText}>View Menu</Text>
                      <ArrowRight size={14} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>
              ))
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
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 14,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#221B38',
    fontFamily: 'serif',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 12,
    marginBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5D8F5',
  },
  filterChipActive: {
    backgroundColor: '#7046A5',
    borderColor: '#7046A5',
  },
  filterText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#5D3296',
    fontFamily: 'serif',
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  listContainer: {
    paddingHorizontal: 16,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    padding: 28,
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
  bakerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    padding: 15,
    marginBottom: 13,
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  bakerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    padding: 2,
    backgroundColor: '#E2CEF9',
    marginRight: 13,
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
  },
  avatarFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
    backgroundColor: '#7046A5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bakerInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bakerName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
    flexShrink: 1,
  },
  bakerBio: {
    fontSize: 12,
    color: '#6E6782',
    fontFamily: 'serif',
    marginTop: 2,
    lineHeight: 16,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 5,
  },
  locationText: {
    fontSize: 11.5,
    color: '#5D3296',
    fontFamily: 'serif',
    flex: 1,
  },
  metaFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3EDF9',
  },
  metaBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FAF5FF',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  ratingText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#221B38',
  },
  countPill: {
    backgroundColor: '#EFE4FC',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#5D3296',
    fontFamily: 'serif',
  },
  viewMenuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#7046A5',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  viewMenuText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: 'serif',
  },
});
