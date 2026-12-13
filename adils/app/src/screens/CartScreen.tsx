import { apiClient } from '@/services/apiClient';
import { useAppStore } from '@/store/useAppStore';
import { formatCurrency } from '@/constants/currency';
import { StatusBar } from 'expo-status-bar';
import { useStripe } from '@/hooks/useAppStripe';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  ChefHat,
  Heart,
  LockKeyhole,
  MapPin,
  Minus,
  Percent,
  Plus,
  ShoppingBag,
  Star,
  Tag,
  Truck,
  Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import { Platform } from 'react-native';
import {
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

interface CartItem {
  id: string;
  title: string;
  price: number;
  qty: number;
  image: string;
  baker: string;
  rating?: number;
  isPopular?: boolean;
  isAvailable?: boolean;
}

export default function CartScreen() {
  const router = useRouter();
  const {
    clearCart,
    cartItems,
    updateCartQty,
    removeFromCart,
    savedItems,
    toggleSaveItem,
  } = useAppStore();
  const [checkoutSuccess, setCheckoutSuccess] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'cart' | 'address'>('cart');
  const [address, setAddress] = useState({ street: '123 Baker Street', city: 'London', zipCode: 'W1U 6GB' });
  const { initPaymentSheet, presentPaymentSheet } = useStripe();

  // Stepper controls
  const updateQty = (id: string, delta: number) => {
    updateCartQty(id, delta);
  };

  const removeItem = (id: string) => {
    removeFromCart(id);
  };

  // Pricing math
  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const delivery = subtotal > 0 ? 5.0 : 0;
  const tax = Number((subtotal * 0.08).toFixed(2));
  const grandTotal = Number((subtotal + delivery + tax).toFixed(2));

  const handleCheckout = async () => {
    if (isPaying) return;
    if (!address.street.trim() || !address.city.trim() || !address.zipCode.trim()) {
      useAppStore.getState().setToastMessage('Please complete your delivery address');
      return;
    }
    setIsPaying(true);
    try {
      const orderRes = await apiClient.post<{ data: { id?: string, _id?: string } }>('/orders', {
        items: cartItems.map((item) => ({
          productId: item.id,
          quantity: item.qty,
          price: item.price,
          title: item.title,
          image: item.image?.startsWith('local:') ? undefined : item.image,
          baker: item.baker,
        })),
        shippingAddress: address,
      });

      const orderId = orderRes?.data?.data?._id || orderRes?.data?.data?.id || '';

      if (Platform.OS === 'web') {
        const sessionRes = await apiClient.post<{ data: { url: string } }>('/payments/create-checkout-session', {
          amount: grandTotal,
          metadata: { type: 'order', orderId },
          successUrl: window.location.origin + '/?payment_success=true&type=order&tab=profile&session_id={CHECKOUT_SESSION_ID}',
          cancelUrl: window.location.origin + '?tab=cart',
        });
        
        if (sessionRes.data?.data?.url) {
          window.location.href = sessionRes.data.data.url;
          return;
        }
        useAppStore.getState().setToastMessage('Could not start Stripe Checkout');
        return;
      }

      const paymentRes = await apiClient.post<{
        data: { clientSecret: string; paymentIntentId?: string };
      }>('/payments/create-payment-intent', {
        amount: grandTotal,
        metadata: { type: 'order', orderId },
      });

      const clientSecret = paymentRes.data?.data?.clientSecret;
      const paymentIntentId = paymentRes.data?.data?.paymentIntentId;

      if (!clientSecret) {
        console.warn('Failed to retrieve client secret from backend');
        return;
      }

      const { error: initError } = await initPaymentSheet({
        merchantDisplayName: 'BakeCraft',
        paymentIntentClientSecret: clientSecret,
      });

      if (initError) {
        console.warn('Payment sheet initialization failed', initError);
        return;
      }

      const { error: paymentError } = await presentPaymentSheet();

      if (paymentError) {
        console.warn('Payment failed', paymentError);
        return;
      }

      if (paymentIntentId) {
        await apiClient.post('/payments/verify', { paymentIntentId });
      }
      await clearCart();
      setCheckoutSuccess(true);
    } catch (err: any) {
      console.warn('Backend order checkout failed:', err?.message);
      useAppStore.getState().setToastMessage(err?.response?.data?.message || 'Checkout failed. Please try again.');
    } finally {
      setIsPaying(false);
    }
  };

  const handleCloseSuccess = () => {
    setCheckoutSuccess(false);
    setCheckoutStep('cart');
    clearCart(); // clear global store cart as well
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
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
            source={require('../../assets/images/home-featured-vanilla.png')}
            style={styles.headerArtwork}
            contentFit="cover"
          />
          <LinearGradient
            colors={['rgba(55, 14, 96, 0.98)', 'rgba(86, 24, 145, 0.78)', 'rgba(100, 25, 160, 0.18)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={styles.titleRow}>
            <Pressable
              onPress={() => checkoutStep === 'address'
                ? setCheckoutStep('cart')
                : router.replace('/?tab=home')}
              style={styles.headerBackButton}
              accessibilityRole="button"
              accessibilityLabel={checkoutStep === 'address' ? 'Back to cart' : 'Back to home'}
            >
              <ArrowLeft size={19} color="#ffffff" />
            </Pressable>
            <View style={styles.headerTextGroup}>
              <Text style={styles.headerEyebrow}>Freshly baked for you</Text>
              <Text style={styles.headerTitle}>
                {checkoutStep === 'cart' ? 'My Cart' : 'Delivery Details'}
              </Text>
              <Text style={styles.headerSubtitle}>
                {checkoutStep === 'cart' ? 'Review your items before checkout' : 'Where should we deliver your treats?'}
              </Text>
            </View>
            <View style={styles.headerIconCircle}>
              <ShoppingBag size={21} color="#ffffff" />
            </View>
          </View>
        </View>

        {/* Content Body */}
        {checkoutStep === 'cart' ? (
          <View style={styles.contentBody}>
            {cartItems.map((item: CartItem) => (
              <View key={item.id} style={styles.cartCard}>
                <View style={styles.cartImageFrame}>
                  <Image
                    source={
                      item.image === 'local:chocolate-truffle-cake'
                        ? require('../../assets/images/home-featured-chocolate.png')
                        : item.image === 'local:vanilla-delight-cake'
                          ? require('../../assets/images/home-featured-vanilla.png')
                          : item.image
                    }
                    style={styles.cardImage}
                    contentFit="cover"
                  />
                  {item.isPopular && (
                    <View style={styles.cartPopularBadge}>
                      <Star size={10} color="#ffffff" fill="#ffffff" />
                      <Text style={styles.cartPopularText}>Best Seller</Text>
                    </View>
                  )}
                  <Pressable
                    onPress={() => toggleSaveItem(item.title)}
                    style={styles.cartFavoriteButton}
                    accessibilityRole="button"
                    accessibilityLabel={savedItems.includes(item.title) ? `Remove ${item.title} from saved items` : `Save ${item.title}`}
                  >
                    <Heart
                      size={16}
                      color="#7046A5"
                      fill={savedItems.includes(item.title) ? '#7046A5' : 'transparent'}
                    />
                  </Pressable>
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <View style={styles.itemAuthorRow}>
                    <ChefHat size={14} color="#7046A5" />
                    <Text style={styles.itemAuthor} numberOfLines={1}>By {item.baker}</Text>
                  </View>
                  {(item.rating !== undefined || item.isAvailable !== undefined) && (
                    <View style={styles.itemMetaRow}>
                      {item.rating !== undefined && (
                        <View style={styles.ratingBadge}>
                          <Star size={12} color="#F1AB38" fill="#F1AB38" />
                          <Text style={styles.ratingText}>{item.rating.toFixed(1)}</Text>
                        </View>
                      )}
                      {item.isAvailable !== undefined && (
                        <View style={[styles.stockBadge, !item.isAvailable && styles.stockBadgeUnavailable]}>
                          <Text style={[styles.stockText, !item.isAvailable && styles.stockTextUnavailable]}>
                            {item.isAvailable ? 'In Stock' : 'Unavailable'}
                          </Text>
                          <View style={[styles.stockDot, !item.isAvailable && styles.stockDotUnavailable]} />
                        </View>
                      )}
                    </View>
                  )}
                  <Text style={styles.itemPrice}>{formatCurrency(Number(item.price))}</Text>

                  {/* Counter and Delete Row */}
                  <View style={styles.controlsRow}>
                    <View style={styles.counterRow}>
                      <Pressable onPress={() => updateQty(item.id, -1)} style={styles.counterBtn}>
                        <Minus size={14} color="#7a798a" />
                      </Pressable>
                      <Text style={styles.counterValue}>{item.qty}</Text>
                      <Pressable onPress={() => updateQty(item.id, 1)} style={styles.counterBtnActive}>
                        <Plus size={14} color="#ffffff" />
                      </Pressable>
                    </View>
                    <Pressable onPress={() => removeItem(item.id)} style={styles.deleteBtn}>
                      <Trash2 size={16} color="#ef4444" />
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}

            {cartItems.length === 0 && (
              <View style={styles.emptyCartContainer}>
                <ShoppingBag size={48} color="#7a798a" style={styles.emptyIcon} />
                <Text style={styles.emptyCartTitle}>Your cart is empty</Text>
                <Text style={styles.emptyCartSubtitle}>Browse featured baking items to add treats!</Text>
                <Pressable onPress={() => router.push('/products')} style={styles.browseProductsButton}>
                  <Text style={styles.browseProductsText}>Browse Products</Text>
                  <ArrowRight size={16} color="#ffffff" />
                </Pressable>
              </View>
            )}

            {cartItems.length > 0 && (
              <>
                {/* Order Summary */}
                <View style={styles.summaryCard}>
                  <View style={styles.summaryHeading}>
                    <View style={styles.summaryIcon}>
                      <CheckCircle size={19} color="#ffffff" />
                    </View>
                    <Text style={styles.sectionTitle}>Order Summary</Text>
                    <View style={styles.summaryHeadingRule} />
                  </View>
                  <View style={styles.summaryRow}>
                    <View style={styles.summaryLabelGroup}>
                      <ShoppingBag size={17} color="#7046A5" />
                      <Text style={styles.summaryLabel}>Subtotal</Text>
                    </View>
                    <Text style={styles.summaryValue}>{formatCurrency(subtotal)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <View style={styles.summaryLabelGroup}>
                      <Truck size={18} color="#7046A5" />
                      <Text style={styles.summaryLabel}>Delivery Fee</Text>
                    </View>
                    <Text style={styles.summaryValue}>{formatCurrency(delivery)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <View style={styles.summaryLabelGroup}>
                      <Percent size={17} color="#7046A5" />
                      <Text style={styles.summaryLabel}>Estimated Tax (8%)</Text>
                    </View>
                    <Text style={styles.summaryValue}>{formatCurrency(tax)}</Text>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.totalRow}>
                    <View style={styles.totalLabelGroup}>
                      <Tag size={20} color="#7C35C6" fill="#7C35C6" />
                      <Text style={styles.totalLabel}>Total Price</Text>
                    </View>
                    <Text style={styles.totalValue}>{formatCurrency(grandTotal)}</Text>
                  </View>
                </View>

                {/* Proceed to Address CTA */}
                <Pressable onPress={() => setCheckoutStep('address')} style={styles.checkoutBtn}>
                  <LinearGradient
                    colors={['#A83BE5', '#7016BF', '#5412A5']}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.checkoutBtnGradient}
                  >
                    <LockKeyhole size={20} color="#ffffff" />
                    <Text style={styles.checkoutBtnText}>Proceed to Checkout</Text>
                    <ArrowRight size={21} color="#ffffff" />
                  </LinearGradient>
                </Pressable>
              </>
            )}
          </View>
        ) : (
          <View style={styles.contentBody}>
            <Text style={styles.sectionTitle}>Delivery Address</Text>
            
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Street Address</Text>
              <TextInput
                style={styles.textInput}
                value={address.street}
                onChangeText={(t) => setAddress({...address, street: t})}
                placeholder="123 Baker Street"
                placeholderTextColor="#7a798a"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>City</Text>
              <TextInput
                style={styles.textInput}
                value={address.city}
                onChangeText={(t) => setAddress({...address, city: t})}
                placeholder="London"
                placeholderTextColor="#7a798a"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Zip / Postal Code</Text>
              <TextInput
                style={styles.textInput}
                value={address.zipCode}
                onChangeText={(t) => setAddress({...address, zipCode: t})}
                placeholder="W1U 6GB"
                placeholderTextColor="#7a798a"
              />
            </View>

            <View style={styles.summaryCard}>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Amount to Pay</Text>
                <Text style={styles.totalValue}>{formatCurrency(grandTotal)}</Text>
              </View>
            </View>

            <Pressable
              onPress={handleCheckout}
              disabled={isPaying}
              style={[styles.checkoutBtn, isPaying && { opacity: 0.6 }]}
            >
              <LinearGradient
                colors={['#A83BE5', '#7016BF', '#5412A5']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.checkoutBtnGradient}
              >
                <LockKeyhole size={19} color="#ffffff" />
                <Text style={styles.checkoutBtnText}>{isPaying ? 'Processing...' : 'Pay with Stripe'}</Text>
                <ArrowRight size={20} color="#ffffff" />
              </LinearGradient>
            </Pressable>

            <Pressable onPress={() => setCheckoutStep('cart')} style={styles.backToCartBtn}>
              <ArrowLeft size={16} color="#7046A5" />
              <Text style={styles.backToCartText}>Back to Cart</Text>
            </Pressable>
          </View>
        )}

        {/* bottom tab bar clearance spacer */}
        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Success Confirmation Modal */}
      <Modal
        visible={checkoutSuccess}
        transparent={true}
        animationType="fade"
        onRequestClose={handleCloseSuccess}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalContent}>
            <CheckCircle size={60} color="#28a745" style={styles.successIcon} />
            <Text style={styles.modalTitle}>Order Placed Successfully! 🎉</Text>
            <Text style={styles.modalSubtitle}>
              Your custom baking order has been dispatched to the home bakers. Bon appétit!
            </Text>
            <Pressable onPress={handleCloseSuccess} style={styles.successDoneBtn}>
              <Text style={styles.successDoneBtnText}>Go Shopping</Text>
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
    backgroundColor: '#FAF8FC',
  },
  scrollContainer: {
    flexGrow: 1,
    width: '100%',
    paddingBottom: 18,
  },
  header: {
    backgroundColor: '#57208B',
    paddingTop: 16,
    paddingBottom: 22,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    marginBottom: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  headerArtwork: {
    position: 'absolute',
    top: -18,
    right: -24,
    width: '66%',
    height: 190,
    opacity: 0.78,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 12,
  },
  headerBackButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextGroup: {
    flex: 1,
  },
  headerEyebrow: {
    color: '#F1DFFF',
    fontSize: 12,
    fontStyle: 'italic',
    fontFamily: 'serif',
    marginBottom: 1,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 27,
    lineHeight: 31,
    fontWeight: '800',
    fontFamily: 'serif',
  },
  headerSubtitle: {
    color: '#F1DFFF',
    fontSize: 12,
    fontStyle: 'italic',
    fontFamily: 'serif',
    marginTop: 2,
  },
  headerIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentBody: {
    paddingHorizontal: 18,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#3A275C',
    marginBottom: 6,
    fontFamily: 'DM Sans',
  },
  textInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#E4D9EA',
    borderRadius: 14,
    height: 50,
    paddingHorizontal: 16,
    fontSize: 14,
    color: '#292536',
    fontFamily: 'DM Sans',
  },
  cartCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#F1ECF5',
    padding: 10,
    marginBottom: 14,
    alignItems: 'center',
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  cartImageFrame: {
    width: '40%',
    height: 132,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#EEE8F5',
    marginRight: 12,
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cartPopularBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#8D32C5',
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  cartPopularText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  cartFavoriteButton: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    width: 31,
    height: 31,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  itemTitle: {
    color: '#3A275C',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '800',
    fontFamily: 'serif',
  },
  itemAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  itemAuthor: {
    flexShrink: 1,
    color: '#7046A5',
    fontSize: 12,
    fontFamily: 'DM Sans',
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 7,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    color: '#3A275C',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  stockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E9F8EE',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stockBadgeUnavailable: {
    backgroundColor: '#FFF0F0',
  },
  stockText: {
    color: '#247A42',
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  stockTextUnavailable: {
    color: '#B42318',
  },
  stockDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#39A95E',
  },
  stockDotUnavailable: {
    backgroundColor: '#E5484D',
  },
  itemPrice: {
    color: '#7C35C6',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    fontFamily: 'DM Sans',
    marginTop: 7,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  counterBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#E4D9EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterBtnActive: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#7C35C6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#3A275C',
    width: 20,
    textAlign: 'center',
    fontFamily: 'DM Sans',
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFF0F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCartContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
  },
  emptyIcon: {
    marginBottom: 16,
  },
  emptyCartTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  browseProductsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7C35C6',
    borderRadius: 22,
    paddingHorizontal: 20,
    height: 42,
    marginTop: 16,
  },
  browseProductsText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  emptyCartSubtitle: {
    fontSize: 12,
    color: '#7a798a',
    fontFamily: 'DM Sans',
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 32,
  },
  sectionTitle: {
    flexShrink: 0,
    fontSize: 21,
    fontWeight: '800',
    color: '#3A275C',
    fontFamily: 'serif',
  },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#F1ECF5',
    padding: 14,
    marginBottom: 18,
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 2,
  },
  summaryHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  summaryIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#8D32C5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryHeadingRule: {
    flex: 1,
    height: 1,
    backgroundColor: '#D9B9F2',
    marginLeft: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 13,
  },
  summaryLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#4E3A67',
    fontFamily: 'serif',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#3A275C',
    fontFamily: 'DM Sans',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: '#E4D9EA',
    marginVertical: 5,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F3E5FF',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginTop: 6,
  },
  totalLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: '800',
    color: '#3A275C',
    fontFamily: 'serif',
  },
  totalValue: {
    fontSize: 19,
    fontWeight: '800',
    color: '#7C35C6',
    fontFamily: 'DM Sans',
  },
  checkoutBtn: {
    height: 54,
    borderRadius: 28,
    overflow: 'hidden',
    marginBottom: 14,
    shadowColor: '#6B24B2',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.24,
    shadowRadius: 9,
    elevation: 5,
  },
  checkoutBtnGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 18,
  },
  checkoutBtnText: {
    color: '#ffffff',
    flex: 1,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    fontFamily: 'serif',
  },
  backToCartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#D9B9F2',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    height: 46,
    marginTop: 4,
  },
  backToCartText: {
    color: '#7046A5',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(28, 27, 36, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    width: '100%',
    maxWidth: 320,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 15,
    elevation: 10,
  },
  successIcon: {
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1c1b24',
    textAlign: 'center',
    fontFamily: 'DM Sans',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#7a798a',
    textAlign: 'center',
    fontFamily: 'DM Sans',
    lineHeight: 18,
    marginBottom: 20,
  },
  successDoneBtn: {
    backgroundColor: '#28a745',
    paddingHorizontal: 24,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  successDoneBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
});
