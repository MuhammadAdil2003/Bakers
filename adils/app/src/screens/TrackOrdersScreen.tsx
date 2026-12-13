import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Phone,
  RefreshCw,
  ShoppingBag,
  Truck,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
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

interface TrackOrdersScreenProps {
  onBack?: () => void;
}

const PROGRESS_STEPS = [
  'Order placed',
  'Confirmed',
  'Preparing',
  'Ready / dispatched',
  'Delivered',
];

const getItemStatus = (order: any, item: any) => {
  const itemStatus = String(item.ownerStatus || '').toLowerCase();
  const orderStatus = String(order.status || order.orderStatus || '').toLowerCase();
  const status =
    itemStatus && itemStatus !== 'pending'
      ? itemStatus
      : orderStatus && orderStatus !== 'pending'
        ? orderStatus
        : itemStatus || orderStatus || 'pending';

  if (status === 'processing') return 'preparing';
  if (status === 'completed') return 'delivered';
  if (status === 'in_transit') return 'out_for_delivery';
  return status;
};

const getStatusStepIndex = (status: string) => {
  if (status === 'confirmed') return 1;
  if (status === 'preparing') return 2;
  if (status === 'ready_for_pickup' || status === 'out_for_delivery') return 3;
  if (status === 'delivered') return 4;
  return 0;
};

const formatDateTime = (value?: string | Date | null) => {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString();
};

export default function TrackOrdersScreen({ onBack }: TrackOrdersScreenProps) {
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [filter, setFilter] = useState<'All' | 'Active' | 'Delivered'>('All');

  const loadOrdersFromApi = useCallback(async () => {
    const res = await apiClient.get('/orders/my-history');
    if (Array.isArray(res.data?.data?.items)) return res.data.data.items;
    if (Array.isArray(res.data?.data?.orders)) return res.data.data.orders;
    if (Array.isArray(res.data?.data)) return res.data.data;
    if (Array.isArray(res.data)) return res.data;
    return [];
  }, []);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const items = await loadOrdersFromApi();
      setOrders(items);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Could not load your orders.');
    } finally {
      setLoading(false);
    }
  }, [loadOrdersFromApi]);

  useEffect(() => {
    let mounted = true;
    loadOrdersFromApi()
      .then((items) => {
        if (mounted) setOrders(items);
      })
      .catch((err: any) => {
        if (mounted) setErrorMsg(err?.response?.data?.message || 'Could not load your orders.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [loadOrdersFromApi]);

  const filteredOrders = useMemo(() => {
    if (filter === 'All') return orders;
    return orders.filter((order) => {
      const status = String(order.status || order.orderStatus || '').toLowerCase();
      const isDelivered = status === 'delivered' || status === 'completed';
      return filter === 'Delivered' ? isDelivered : !isDelivered;
    });
  }, [orders, filter]);

  const contactBaker = async (item: any) => {
    const baker = item.shopOwner || item.product?.shopOwner;
    const phone = baker?.phone ? String(baker.phone).replace(/[^\d+]/g, '') : '';
    const url = phone ? `tel:${phone}` : baker?.email ? `mailto:${baker.email}` : '';
    if (!url) {
      Alert.alert('Baker contact unavailable', 'Contact details have not been added for this baker yet.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Could not open contact', 'Please try contacting the baker later.');
    }
  };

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
            eyebrow="Live Status"
            title="Track Orders"
            subtitle="View order progress and delivery status"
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
                onPress={fetchOrders}
                disabled={loading}
                style={headerIconStyle}
                accessibilityRole="button"
                accessibilityLabel="Refresh orders"
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <RefreshCw size={17} color="#FFFFFF" />
                )}
              </Pressable>
            }
          />

          <View style={styles.filterRow}>
            {(['All', 'Active', 'Delivered'] as const).map((tab) => {
              const active = filter === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => setFilter(tab)}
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
            {errorMsg ? (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>{errorMsg}</Text>
                <Pressable onPress={fetchOrders}>
                  <Text style={styles.retryText}>Try again</Text>
                </Pressable>
              </View>
            ) : null}

            {loading && orders.length === 0 ? (
              <ActivityIndicator size="large" color="#7046A5" style={{ marginVertical: 32 }} />
            ) : filteredOrders.length === 0 ? (
              <View style={styles.emptyCard}>
                <Truck size={34} color="#8D7BA8" />
                <Text style={styles.emptyTitle}>No orders to track yet</Text>
                <Text style={styles.emptySubtitle}>
                  Once you place a bakery order, live preparation and delivery updates will appear here.
                </Text>
                <Pressable
                  onPress={() => router.push('/products')}
                  style={styles.browseBtn}
                >
                  <ShoppingBag size={15} color="#FFFFFF" />
                  <Text style={styles.browseBtnText}>Browse Cakes & Treats</Text>
                </Pressable>
              </View>
            ) : (
              filteredOrders.map((order, idx) => {
                const items = Array.isArray(order.items) ? order.items : [];
                const total = Number(order.totalAmount ?? order.total ?? 0);
                return (
                  <View key={order._id || order.id || idx} style={styles.orderCard}>
                    <View style={styles.orderTopRow}>
                      <View>
                        <Text style={styles.orderId}>
                          Order #{String(order._id || order.id || '').slice(-6) || '—'}
                        </Text>
                        <Text style={styles.orderDate}>
                          Placed {formatDateTime(order.createdAt)}
                        </Text>
                      </View>
                      <View style={styles.totalWrap}>
                        {total > 0 ? (
                          <Text style={styles.orderTotal}>{formatCurrency(total)}</Text>
                        ) : null}
                        <Text style={styles.paymentBadge}>
                          {String(order.paymentStatus || 'pending').replaceAll('_', ' ')}
                        </Text>
                      </View>
                    </View>

                    {items.map((item: any, itemIdx: number) => {
                      const status = getItemStatus(order, item);
                      const currentStep = getStatusStepIndex(status);
                      const baker = item.shopOwner || item.product?.shopOwner;
                      const bakerName = baker?.name || item.baker || 'Home Baker';
                      const isCancelled = status === 'cancelled';

                      return (
                        <View key={item._id || item.id || itemIdx} style={styles.itemBlock}>
                          <View style={styles.itemHeader}>
                            <Text style={styles.itemName} numberOfLines={1}>
                              {item.title || item.name || 'Bakery Item'}
                            </Text>
                            <View
                              style={[
                                styles.statusChip,
                                isCancelled && styles.statusChipCancelled,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusChipText,
                                  isCancelled && styles.statusChipTextCancelled,
                                ]}
                              >
                                {status.replaceAll('_', ' ')}
                              </Text>
                            </View>
                          </View>

                          {!isCancelled ? (
                            <View style={styles.stepper}>
                              {PROGRESS_STEPS.map((stepLabel, stepIdx) => {
                                const done = stepIdx <= currentStep;
                                const label =
                                  status === 'ready_for_pickup' && stepIdx === 3
                                    ? 'Ready for pickup'
                                    : stepLabel;
                                return (
                                  <View key={stepLabel} style={styles.stepRow}>
                                    <View
                                      style={[
                                        styles.stepDot,
                                        done && styles.stepDotDone,
                                      ]}
                                    >
                                      {done ? (
                                        <CheckCircle2 size={12} color="#FFFFFF" />
                                      ) : null}
                                    </View>
                                    <Text
                                      style={[
                                        styles.stepText,
                                        done && styles.stepTextDone,
                                      ]}
                                    >
                                      {label}
                                    </Text>
                                  </View>
                                );
                              })}
                            </View>
                          ) : (
                            <Text style={styles.cancelledText}>This order item was cancelled.</Text>
                          )}

                          <View style={styles.etaBox}>
                            <Clock size={14} color="#7046A5" />
                            <Text style={styles.etaText}>
                              {item.estimatedDeliveryAt
                                ? `ETA: ${formatDateTime(item.estimatedDeliveryAt)}`
                                : 'Waiting for baker delivery estimate'}
                            </Text>
                          </View>

                          <Pressable
                            onPress={() => contactBaker(item)}
                            style={styles.contactBtn}
                          >
                            <Phone size={14} color="#5D3296" />
                            <Text style={styles.contactBtnText}>Contact {bakerName}</Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                );
              })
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
  errorCard: {
    backgroundColor: '#FFF5F5',
    borderColor: '#F3C6C6',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  errorText: {
    color: '#B42318',
    fontSize: 12.5,
    fontFamily: 'serif',
  },
  retryText: {
    color: '#7046A5',
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 6,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
  },
  emptySubtitle: {
    fontSize: 12.5,
    color: '#6E6782',
    textAlign: 'center',
    fontFamily: 'serif',
    lineHeight: 18,
  },
  browseBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#7046A5',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
  },
  browseBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    padding: 16,
    marginBottom: 14,
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  orderTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3EDF9',
  },
  orderId: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
  },
  orderDate: {
    fontSize: 11.5,
    color: '#6E6782',
    fontFamily: 'serif',
    marginTop: 2,
  },
  totalWrap: {
    alignItems: 'flex-end',
  },
  orderTotal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#6B35A6',
    fontFamily: 'serif',
  },
  paymentBadge: {
    fontSize: 10.5,
    color: '#7C699A',
    textTransform: 'capitalize',
    marginTop: 2,
    fontFamily: 'serif',
  },
  itemBlock: {
    marginTop: 12,
    backgroundColor: '#FAF7FF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    padding: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
    flex: 1,
  },
  statusChip: {
    backgroundColor: '#EFE4FC',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusChipCancelled: {
    backgroundColor: '#FFF1F1',
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5D3296',
    textTransform: 'capitalize',
  },
  statusChipTextCancelled: {
    color: '#E5484D',
  },
  stepper: {
    marginTop: 12,
    gap: 8,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#E4D8F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotDone: {
    backgroundColor: '#7046A5',
  },
  stepText: {
    fontSize: 12.5,
    color: '#8B7EA0',
    fontFamily: 'serif',
  },
  stepTextDone: {
    color: '#221B38',
    fontWeight: '700',
  },
  cancelledText: {
    marginTop: 8,
    fontSize: 12,
    color: '#E5484D',
    fontFamily: 'serif',
  },
  etaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDE4F8',
  },
  etaText: {
    fontSize: 12,
    color: '#5C5470',
    fontFamily: 'serif',
    flex: 1,
  },
  contactBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EFE4FC',
    borderRadius: 12,
    paddingVertical: 9,
  },
  contactBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#5D3296',
    fontFamily: 'serif',
  },
});
