import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { ActivityIndicator, View, Text, StyleSheet, ScrollView, Pressable, ImageBackground, TextInput } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Cake, Heart, Minus, Plus, ShoppingBag, Star, Share2, Info } from 'lucide-react-native';
import { useAppStore } from '@/store/useAppStore';
import { formatCurrency } from '@/constants/currency';
import { StatusBar } from 'expo-status-bar';
import { apiClient } from '@/services/apiClient';
import { CatalogProduct, normalizeProductResponse } from '@/services/productCatalog';

export default function DetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const { addToCart, toggleSaveItem, savedItems, isAuthenticated } = useAppStore();
  const routeId = params.id || params._id;
  const productId = Array.isArray(routeId) ? routeId[0] : routeId;
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState<'details' | 'reviews'>('details');
  const [product, setProduct] = useState<CatalogProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Array<{
    id: string;
    customer: { name: string };
    rating: number;
    comment: string;
    reply: string;
    isVerifiedPurchase: boolean;
    createdAt: string;
  }>>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');

  const fetchProduct = useCallback(async () => {
    if (!productId) {
      setLoadError('Product ID is missing.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const response = await apiClient.get(`/products/${encodeURIComponent(productId)}`);
      setProduct(normalizeProductResponse(response.data));
    } catch (error) {
      console.warn('Could not fetch product details:', error);
      setLoadError('Could not load this product. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void fetchProduct();
  }, [fetchProduct]);

  const fetchReviews = useCallback(async () => {
    if (!productId) return;
    setLoadingReviews(true);
    setReviewError('');
    try {
      const response = await apiClient.get(`/products/${encodeURIComponent(productId)}/reviews`);
      setReviews(response.data?.data?.reviews || []);
    } catch (error) {
      console.warn('Could not fetch product reviews:', error);
      setReviewError('Could not load reviews. Try again.');
    } finally {
      setLoadingReviews(false);
    }
  }, [productId]);

  useEffect(() => {
    void fetchReviews();
  }, [fetchReviews]);

  const handleSubmitReview = async () => {
    if (!productId) return;
    const comment = reviewComment.trim();
    if (comment.length < 3) {
      setReviewError('Write at least 3 characters in your review.');
      return;
    }

    setSubmittingReview(true);
    setReviewError('');
    setReviewMessage('');
    try {
      await apiClient.post(`/products/${encodeURIComponent(productId)}/reviews`, {
        rating: reviewRating,
        comment,
      });
      setReviewComment('');
      setReviewRating(5);
      setReviewMessage('Your verified review has been submitted.');
      await Promise.all([fetchReviews(), fetchProduct()]);
    } catch (error) {
      const message = axios.isAxiosError(error) && typeof error.response?.data?.message === 'string'
        ? error.response.data.message
        : 'You can submit a review after your order is delivered.';
      setReviewError(message);
    } finally {
      setSubmittingReview(false);
    }
  };

  const isSaved = product ? savedItems.includes(product.title) : false;

  const handleAddToCart = () => {
    if (!product) return;
    addToCart(product, qty);
    router.back();
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color="#7046A5" />
          <Text style={styles.stateText}>Loading product...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (loadError || !product) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.loadingState}>
          <Text style={styles.stateText}>{loadError || 'This product could not be found.'}</Text>
          <Pressable onPress={() => void fetchProduct()} style={styles.retryButton} accessibilityRole="button">
            <Text style={styles.retryButtonText}>Try again</Text>
          </Pressable>
          <Pressable onPress={() => router.back()} accessibilityRole="button">
            <Text style={styles.backLink}>Go back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="dark" />
      
      <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
        {product.image ? (
          <ImageBackground source={{ uri: product.image }} style={styles.headerImage}>
            <View style={styles.headerTop}>
              <Pressable onPress={() => router.back()} style={styles.iconBtn}>
                <ArrowLeft size={24} color="#292536" />
              </Pressable>
              <View style={styles.headerTopRight}>
                <Pressable style={styles.iconBtn}>
                  <Share2 size={22} color="#292536" />
                </Pressable>
                <Pressable onPress={() => toggleSaveItem(product.title)} style={[styles.iconBtn, { marginLeft: 12 }]}>
                  <Heart size={22} color={isSaved ? '#ef4444' : '#292536'} fill={isSaved ? '#ef4444' : 'transparent'} />
                </Pressable>
              </View>
            </View>
          </ImageBackground>
        ) : (
          <View style={[styles.headerImage, styles.headerImagePlaceholder]}>
            <View style={styles.headerTop}>
              <Pressable onPress={() => router.back()} style={styles.iconBtn}>
                <ArrowLeft size={24} color="#292536" />
              </Pressable>
              <View style={styles.headerTopRight}>
                <Pressable style={styles.iconBtn}>
                  <Share2 size={22} color="#292536" />
                </Pressable>
                <Pressable onPress={() => toggleSaveItem(product.title)} style={[styles.iconBtn, { marginLeft: 12 }]}>
                  <Heart size={22} color={isSaved ? '#ef4444' : '#292536'} fill={isSaved ? '#ef4444' : 'transparent'} />
                </Pressable>
              </View>
            </View>
            <Cake size={64} color="#B995D7" strokeWidth={1.4} />
          </View>
        )}

        <View style={styles.contentBody}>
          <View style={styles.titleRow}>
            <View style={styles.titleLeft}>
              <Text style={styles.title}>{product.title}</Text>
              <Text style={styles.bakerName}>By {product.bakerName}</Text>
            </View>
            <View style={styles.priceContainer}>
              <Text style={styles.price}>{formatCurrency(product.price)}</Text>
            </View>
          </View>

          <View style={styles.ratingRow}>
            <Star size={16} color="#f5a623" fill="#f5a623" />
            <Text style={styles.ratingText}>{product.rating.toFixed(1)} <Text style={styles.reviewCount}>({product.reviewsCount} reviews)</Text></Text>
          </View>

          {/* Tabs */}
          <View style={styles.tabRow}>
            <Pressable style={[styles.tabBtn, activeTab === 'details' && styles.tabBtnActive]} onPress={() => setActiveTab('details')}>
              <Text style={[styles.tabText, activeTab === 'details' && styles.tabTextActive]}>Details</Text>
            </Pressable>
            <Pressable style={[styles.tabBtn, activeTab === 'reviews' && styles.tabBtnActive]} onPress={() => setActiveTab('reviews')}>
              <Text style={[styles.tabText, activeTab === 'reviews' && styles.tabTextActive]}>Reviews</Text>
            </Pressable>
          </View>

          {activeTab === 'details' ? (
            <View style={styles.tabContent}>
              <Text style={styles.sectionTitle}>Description</Text>
              <Text style={styles.descriptionText}>{product.description}</Text>

              <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Ingredients</Text>
              <View style={styles.ingredientsBox}>
                <Info size={18} color="#7046A5" />
                <Text style={styles.ingredientsText}>{product.ingredients}</Text>
              </View>
            </View>
          ) : (
            <View style={styles.tabContent}>
              <Text style={styles.sectionTitle}>Customer reviews</Text>
              {loadingReviews ? (
                <View style={styles.reviewLoading}>
                  <ActivityIndicator size="small" color="#7046A5" />
                  <Text style={styles.reviewHint}>Loading reviews...</Text>
                </View>
              ) : reviews.length ? (
                reviews.map((review) => (
                  <View key={review.id} style={styles.reviewCard}>
                    <View style={styles.reviewHeading}>
                      <Text style={styles.reviewCustomer}>{review.customer.name}</Text>
                      <Text style={styles.reviewDate}>{new Date(review.createdAt).toLocaleDateString()}</Text>
                    </View>
                    <Text style={styles.reviewStars}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</Text>
                    {review.isVerifiedPurchase && <Text style={styles.verifiedLabel}>Verified purchase</Text>}
                    <Text style={styles.reviewComment}>{review.comment}</Text>
                    {review.reply ? (
                      <View style={styles.ownerReply}>
                        <Text style={styles.ownerReplyTitle}>Shop reply</Text>
                        <Text style={styles.reviewComment}>{review.reply}</Text>
                      </View>
                    ) : null}
                  </View>
                ))
              ) : (
                <Text style={styles.reviewHint}>No customer reviews yet.</Text>
              )}
              {reviewError ? <Text style={styles.reviewError}>{reviewError}</Text> : null}
              {reviewMessage ? <Text style={styles.reviewSuccess}>{reviewMessage}</Text> : null}
              {isAuthenticated ? (
                <View style={styles.reviewForm}>
                  <Text style={styles.reviewFormTitle}>Write a review</Text>
                  <Text style={styles.reviewHint}>You can review this product after its delivery.</Text>
                  <View style={styles.ratingPicker}>
                    {Array.from({ length: 5 }, (_, index) => {
                      const rating = index + 1;
                      return (
                        <Pressable key={rating} onPress={() => setReviewRating(rating)} accessibilityRole="button" accessibilityLabel={`${rating} stars`}>
                          <Star size={26} color="#f5a623" fill={rating <= reviewRating ? '#f5a623' : 'transparent'} />
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    value={reviewComment}
                    onChangeText={setReviewComment}
                    placeholder="Share your experience..."
                    multiline
                    maxLength={2000}
                    textAlignVertical="top"
                    style={styles.reviewInput}
                  />
                  <Pressable onPress={() => void handleSubmitReview()} disabled={submittingReview} style={[styles.reviewSubmit, submittingReview && styles.reviewSubmitDisabled]}>
                    {submittingReview ? <ActivityIndicator color="#fff" /> : <Text style={styles.reviewSubmitText}>Submit review</Text>}
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.reviewHint}>Sign in to leave a review after delivery.</Text>
              )}
            </View>
          )}
          
          <View style={{ height: 120 + insets.bottom }} />
        </View>
      </ScrollView>

      {/* Bottom Action Bar */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
        <View style={styles.quantityContainer}>
          <Pressable onPress={() => setQty(Math.max(1, qty - 1))} style={styles.qtyBtn}>
            <Minus size={20} color="#292536" />
          </Pressable>
          <Text style={styles.qtyText}>{qty}</Text>
          <Pressable onPress={() => setQty(qty + 1)} style={styles.qtyBtn}>
            <Plus size={20} color="#292536" />
          </Pressable>
        </View>

        <Pressable onPress={handleAddToCart} style={styles.addToCartBtn}>
          <ShoppingBag size={20} color="#ffffff" style={{ marginRight: 8 }} />
          <Text style={styles.addToCartText}>Add to Cart</Text>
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
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 14,
  },
  stateText: {
    color: '#756390',
    fontSize: 15,
    textAlign: 'center',
    fontFamily: 'DM Sans',
  },
  retryButton: {
    paddingHorizontal: 22,
    paddingVertical: 11,
    backgroundColor: '#7046A5',
    borderRadius: 12,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  backLink: {
    color: '#7046A5',
    fontWeight: '600',
    paddingVertical: 8,
    fontFamily: 'DM Sans',
  },
  headerImage: {
    width: '100%',
    height: 320,
    justifyContent: 'flex-start',
  },
  headerImagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 92,
    backgroundColor: '#EEE8F5',
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  headerTopRight: {
    flexDirection: 'row',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentBody: {
    paddingHorizontal: 20,
    paddingTop: 24,
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginTop: -30,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  titleLeft: {
    flex: 1,
    paddingRight: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
    marginBottom: 4,
  },
  bakerName: {
    fontSize: 14,
    color: '#817B8D',
    fontFamily: 'DM Sans',
  },
  priceContainer: {
    backgroundColor: '#FAF8FC',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  price: {
    fontSize: 20,
    fontWeight: '700',
    color: '#7046A5',
    fontFamily: 'DM Sans',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  ratingText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#292536',
    marginLeft: 6,
    fontFamily: 'DM Sans',
  },
  reviewCount: {
    fontWeight: '400',
    color: '#817B8D',
  },
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#EEE8F5',
    marginBottom: 20,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: {
    borderBottomColor: '#7046A5',
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#817B8D',
    fontFamily: 'DM Sans',
  },
  tabTextActive: {
    color: '#7046A5',
  },
  tabContent: {
    paddingTop: 10,
  },
  reviewLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 18,
  },
  reviewHint: {
    color: '#817B8D',
    fontSize: 13,
    lineHeight: 20,
    fontFamily: 'DM Sans',
  },
  reviewCard: {
    padding: 14,
    marginBottom: 12,
    borderRadius: 14,
    backgroundColor: '#FAF8FC',
  },
  reviewHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  reviewCustomer: {
    flex: 1,
    color: '#292536',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  reviewDate: {
    color: '#817B8D',
    fontSize: 10,
    fontFamily: 'DM Sans',
  },
  reviewStars: {
    marginTop: 5,
    color: '#f5a623',
    fontSize: 13,
  },
  verifiedLabel: {
    alignSelf: 'flex-start',
    marginTop: 4,
    color: '#177245',
    fontSize: 10,
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  reviewComment: {
    marginTop: 8,
    color: '#494052',
    fontSize: 13,
    lineHeight: 20,
    fontFamily: 'DM Sans',
  },
  ownerReply: {
    marginTop: 12,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: '#d8b4fe',
  },
  ownerReplyTitle: {
    color: '#7046A5',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  reviewError: {
    marginVertical: 10,
    color: '#b42318',
    fontSize: 12,
    fontFamily: 'DM Sans',
  },
  reviewSuccess: {
    marginVertical: 10,
    color: '#177245',
    fontSize: 12,
    fontFamily: 'DM Sans',
  },
  reviewForm: {
    marginTop: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    borderRadius: 14,
    backgroundColor: '#fff',
  },
  reviewFormTitle: {
    color: '#292536',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  ratingPicker: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 12,
  },
  reviewInput: {
    minHeight: 100,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    borderRadius: 10,
    color: '#292536',
    fontSize: 13,
    fontFamily: 'DM Sans',
  },
  reviewSubmit: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    borderRadius: 10,
    backgroundColor: '#7046A5',
  },
  reviewSubmitDisabled: {
    opacity: 0.6,
  },
  reviewSubmitText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#292536',
    marginBottom: 12,
    fontFamily: 'serif',
  },
  descriptionText: {
    fontSize: 14,
    color: '#494052',
    lineHeight: 22,
    fontFamily: 'DM Sans',
  },
  ingredientsBox: {
    flexDirection: 'row',
    backgroundColor: '#FAF8FC',
    padding: 16,
    borderRadius: 12,
    alignItems: 'flex-start',
  },
  ingredientsText: {
    flex: 1,
    fontSize: 13,
    color: '#494052',
    marginLeft: 10,
    lineHeight: 20,
    fontFamily: 'DM Sans',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    paddingHorizontal: 24,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#EEE8F5',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quantityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF8FC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    paddingHorizontal: 8,
    height: 56,
  },
  qtyBtn: {
    padding: 10,
  },
  qtyText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#292536',
    marginHorizontal: 16,
    fontFamily: 'DM Sans',
  },
  addToCartBtn: {
    flex: 1,
    marginLeft: 20,
    backgroundColor: '#7046A5',
    height: 56,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#38244D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 3,
  },
  addToCartText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'DM Sans',
  }
});
