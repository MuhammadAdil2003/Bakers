import { apiClient } from '@/services/apiClient';
import { useAppStore } from '@/store/useAppStore';
import { formatCurrency } from '@/constants/currency';
import { StatusBar } from 'expo-status-bar';
import { useStripe } from '@/hooks/useAppStripe';
import { Image } from 'expo-image';
import {
  Battery,
  CheckCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Wifi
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
}

export default function CartScreen() {
  const { cartCount, setCartCount, clearCart, cartItems, updateCartQty, removeFromCart } = useAppStore();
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
          {/* Custom Styled Status Bar */}
          <View style={styles.statusBarMimic}>
            <Text style={styles.statusBarTime}>9:41</Text>
            <View style={styles.statusBarIcons}>
              <View style={styles.signalIcon}>
                <View style={[styles.signalBar, { height: 3 }]} />
                <View style={[styles.signalBar, { height: 5 }]} />
                <View style={[styles.signalBar, { height: 7 }]} />
                <View style={[styles.signalBar, { height: 9 }]} />
                <View style={[styles.signalBar, { height: 11 }]} />
              </View>
              <Wifi size={13} color="#ffffff" style={styles.iconMargin} />
              <Battery size={15} color="#ffffff" />
            </View>
          </View>

          {/* Title Row */}
          <View style={styles.titleRow}>
            <Text style={styles.headerTitle}>My Cart</Text>
          </View>
        </View>

        {/* Content Body */}
        {checkoutStep === 'cart' ? (
          <View style={styles.contentBody}>
            {cartItems.map((item) => (
              <View key={item.id} style={styles.cartCard}>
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
                <View style={styles.cardInfo}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.itemAuthor}>By {item.baker}</Text>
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
              </View>
            )}

            {cartItems.length > 0 && (
              <>
                {/* Order Summary */}
                <Text style={styles.sectionTitle}>Order Summary</Text>
                <View style={styles.summaryCard}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Subtotal</Text>
                    <Text style={styles.summaryValue}>{formatCurrency(subtotal)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Delivery Fee</Text>
                    <Text style={styles.summaryValue}>{formatCurrency(delivery)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Estimated Tax (8%)</Text>
                    <Text style={styles.summaryValue}>{formatCurrency(tax)}</Text>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Total Price</Text>
                    <Text style={styles.totalValue}>{formatCurrency(grandTotal)}</Text>
                  </View>
                </View>

                {/* Proceed to Address CTA */}
                <Pressable onPress={() => setCheckoutStep('address')} style={styles.checkoutBtn}>
                  <Text style={styles.checkoutBtnText}>Proceed to Checkout</Text>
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
              <Text style={styles.checkoutBtnText}>{isPaying ? 'Processing...' : 'Pay with Stripe'}</Text>
            </Pressable>

            <Pressable onPress={() => setCheckoutStep('cart')} style={[styles.checkoutBtn, { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#5c51f3', marginTop: 12 }]}>
              <Text style={[styles.checkoutBtnText, { color: '#5c51f3' }]}>Back to Cart</Text>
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
    backgroundColor: '#f8f8ff',
  },
  scrollContainer: {
    flexGrow: 1,
    width: '100%',
  },
  header: {
    backgroundColor: '#5c51f3',
    paddingBottom: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    marginBottom: 20,
  },
  statusBarMimic: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    marginBottom: 16,
  },
  statusBarTime: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  statusBarIcons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconMargin: {
    marginRight: 4,
    marginLeft: 4,
  },
  signalIcon: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    width: 14,
    height: 14,
    justifyContent: 'space-between',
  },
  signalBar: {
    width: 2,
    backgroundColor: '#ffffff',
    borderRadius: 0.5,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'DM Sans',
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1c1b24',
    marginBottom: 6,
    fontFamily: 'DM Sans',
  },
  textInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e0ff',
    borderRadius: 12,
    height: 52,
    paddingHorizontal: 16,
    fontSize: 14,
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  contentBody: {
    paddingHorizontal: 24,
  },
  cartCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e0ff',
    padding: 12,
    marginBottom: 16,
    alignItems: 'center',
  },
  cardImage: {
    width: 80,
    height: 80,
    borderRadius: 12,
    marginRight: 16,
  },
  cardInfo: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  itemAuthor: {
    fontSize: 11,
    color: '#7a798a',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#5c51f3',
    fontFamily: 'DM Sans',
    marginTop: 6,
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
    gap: 8,
  },
  counterBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e0ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterBtnActive: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#5c51f3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1c1b24',
    width: 16,
    textAlign: 'center',
    fontFamily: 'DM Sans',
  },
  deleteBtn: {
    padding: 4,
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
  emptyCartSubtitle: {
    fontSize: 12,
    color: '#7a798a',
    fontFamily: 'DM Sans',
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 32,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
    marginTop: 12,
    marginBottom: 12,
  },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e0ff',
    padding: 16,
    marginBottom: 20,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  summaryLabel: {
    fontSize: 12,
    color: '#7a798a',
    fontFamily: 'DM Sans',
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: '#e2e0ff',
    marginVertical: 10,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  totalValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#5c51f3',
    fontFamily: 'DM Sans',
  },
  checkoutBtn: {
    backgroundColor: '#5c51f3',
    borderRadius: 14,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutBtnText: {
    color: '#ffffff',
    fontSize: 14,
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
