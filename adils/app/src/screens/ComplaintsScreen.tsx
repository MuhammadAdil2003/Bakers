import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Send,
  Store,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { useAppStore } from '@/store/useAppStore';

interface ComplaintsScreenProps {
  onBack?: () => void;
}

interface ShopOption {
  id: string | null;
  name: string;
}

const CATEGORIES = [
  { key: 'quality', label: 'Quality' },
  { key: 'late_delivery', label: 'Late Delivery' },
  { key: 'wrong_item', label: 'Wrong Item' },
  { key: 'hygiene', label: 'Hygiene' },
  { key: 'behavior', label: 'Behavior' },
  { key: 'pricing', label: 'Pricing' },
  { key: 'other', label: 'Other' },
] as const;

const STATUS_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  open: { bg: '#FEF3C7', text: '#B45309', label: 'Open' },
  under_review: { bg: '#EDE4FC', text: '#5D3296', label: 'Under Review' },
  resolved: { bg: '#DCFCE7', text: '#166534', label: 'Resolved' },
  dismissed: { bg: '#F3F4F6', text: '#4B5563', label: 'Dismissed' },
};

export default function ComplaintsScreen({ onBack }: ComplaintsScreenProps) {
  const router = useRouter();
  const { setToastMessage } = useAppStore();

  const [shops, setShops] = useState<ShopOption[]>([]);
  const [selectedShop, setSelectedShop] = useState<ShopOption | null>(null);
  const [customShopName, setCustomShopName] = useState('');
  const [category, setCategory] = useState<string>('quality');
  const [subject, setSubject] = useState('');
  const [orderReference, setOrderReference] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [myComplaints, setMyComplaints] = useState<any[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const fetchInitialData = useCallback(async () => {
    const [bakersRes, productsRes, complaintsRes] = await Promise.allSettled([
      apiClient.get('/shop-owner/public'),
      apiClient.get('/products', { params: { limit: 40 } }),
      apiClient.get('/complaints/my'),
    ]);

    const shopMap = new Map<string, ShopOption>();
    if (bakersRes.status === 'fulfilled') {
      const list = bakersRes.value.data?.data || [];
      for (const b of list) {
        const name = String(b.shopName || b.ownerName || '').trim();
        if (name) shopMap.set(name.toLowerCase(), { id: String(b.id), name });
      }
    }
    if (productsRes.status === 'fulfilled') {
      const products = normalizeProductsResponse(productsRes.value.data);
      for (const p of products) {
        const name = p.bakerName?.trim();
        if (name && !shopMap.has(name.toLowerCase())) {
          shopMap.set(name.toLowerCase(), { id: null, name });
        }
      }
    }

    const myList =
      complaintsRes.status === 'fulfilled' && Array.isArray(complaintsRes.value.data?.data)
        ? complaintsRes.value.data.data
        : [];

    return { shopList: Array.from(shopMap.values()), myList };
  }, []);

  useEffect(() => {
    let mounted = true;
    fetchInitialData()
      .then(({ shopList, myList }) => {
        if (!mounted) return;
        setShops(shopList);
        setMyComplaints(myList);
      })
      .finally(() => {
        if (mounted) setLoadingList(false);
      });
    return () => {
      mounted = false;
    };
  }, [fetchInitialData]);

  const handleSubmit = async () => {
    const shopName = (selectedShop?.name || customShopName).trim();
    const cleanSubject = subject.trim();
    const cleanDesc = description.trim();

    if (shopName.length < 2) {
      Alert.alert('Select a shop', 'Choose a bakery shop or enter its name.');
      return;
    }
    if (cleanSubject.length < 3) {
      Alert.alert('Add a subject', 'Enter a short summary of your complaint (at least 3 characters).');
      return;
    }
    if (cleanDesc.length < 10) {
      Alert.alert('Add more details', 'Please describe the issue (at least 10 characters).');
      return;
    }

    try {
      setSubmitting(true);
      await apiClient.post('/complaints', {
        shopOwnerId: selectedShop?.id || null,
        shopName,
        category,
        subject: cleanSubject,
        description: cleanDesc,
        orderReference: orderReference.trim(),
      });
      setSubject('');
      setOrderReference('');
      setDescription('');
      setSelectedShop(null);
      setCustomShopName('');
      setToastMessage('Complaint sent to Main Admin');
      Alert.alert('Complaint Submitted', 'Your complaint has been sent directly to the Main Admin for review.');
      const res = await apiClient.get('/complaints/my');
      if (Array.isArray(res.data?.data)) setMyComplaints(res.data.data);
    } catch (err: any) {
      Alert.alert(
        'Could not submit complaint',
        err?.response?.data?.message || err?.message || 'Please try again.'
      );
    } finally {
      setSubmitting(false);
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
          keyboardShouldPersistTaps="handled"
        >
          <BakeryHeader
            eyebrow="Customer Protection"
            title="Complaints"
            subtitle="Report a shop issue directly to Main Admin"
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
          />

          <View style={styles.section}>
            <View style={styles.privacyBanner}>
              <AlertTriangle size={16} color="#6B35A6" />
              <Text style={styles.privacyText}>
                Only the Main Admin can view customer complaints and take action against shops.
              </Text>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.cardTitle}>File a Shop Complaint</Text>

              {shops.length > 0 ? (
                <>
                  <Text style={styles.fieldLabel}>Select Shop</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.shopChipsRow}
                  >
                    {shops.map((shop) => {
                      const active = selectedShop?.name === shop.name;
                      return (
                        <Pressable
                          key={shop.name}
                          onPress={() => {
                            setSelectedShop(active ? null : shop);
                            if (!active) setCustomShopName('');
                          }}
                          style={[styles.shopChip, active && styles.shopChipActive]}
                        >
                          <Store size={13} color={active ? '#FFFFFF' : '#6B35A6'} />
                          <Text style={[styles.shopChipText, active && styles.shopChipTextActive]}>
                            {shop.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </>
              ) : null}

              {!selectedShop ? (
                <>
                  <Text style={styles.fieldLabel}>Shop Name</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter shop or baker name"
                    placeholderTextColor="#8B7EA0"
                    value={customShopName}
                    onChangeText={setCustomShopName}
                  />
                </>
              ) : null}

              <Text style={styles.fieldLabel}>Issue Category</Text>
              <View style={styles.categoryWrap}>
                {CATEGORIES.map((item) => {
                  const active = category === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => setCategory(item.key)}
                      style={[styles.categoryChip, active && styles.categoryChipActive]}
                    >
                      <Text style={[styles.categoryText, active && styles.categoryTextActive]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Subject</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Cake arrived damaged or late"
                placeholderTextColor="#8B7EA0"
                value={subject}
                onChangeText={setSubject}
                maxLength={140}
              />

              <Text style={styles.fieldLabel}>Order ID (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., #4F9A12"
                placeholderTextColor="#8B7EA0"
                value={orderReference}
                onChangeText={setOrderReference}
                maxLength={80}
              />

              <Text style={styles.fieldLabel}>Details</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Describe what happened so Main Admin can investigate..."
                placeholderTextColor="#8B7EA0"
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={4}
                maxLength={2000}
                textAlignVertical="top"
              />

              <Pressable
                onPress={handleSubmit}
                disabled={submitting}
                style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Send size={15} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>Submit Complaint</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionAccent} />
              <Text style={styles.sectionTitle}>My Submitted Complaints</Text>
            </View>

            {loadingList ? (
              <ActivityIndicator size="small" color="#7046A5" style={{ marginVertical: 20 }} />
            ) : myComplaints.length === 0 ? (
              <View style={styles.emptyCard}>
                <CheckCircle2 size={28} color="#8D7BA8" />
                <Text style={styles.emptyTitle}>No complaints submitted</Text>
                <Text style={styles.emptySubtitle}>
                  Your submitted complaints and Main Admin resolution updates will appear here.
                </Text>
              </View>
            ) : (
              myComplaints.map((item, idx) => {
                const badge = STATUS_STYLE[item.status] || STATUS_STYLE.open;
                return (
                  <View key={item._id || idx} style={styles.historyCard}>
                    <View style={styles.historyTop}>
                      <Text style={styles.historyShop}>{item.shopName}</Text>
                      <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.statusText, { color: badge.text }]}>
                          {badge.label}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.historySubject}>{item.subject}</Text>
                    <Text style={styles.historyDesc}>{item.description}</Text>
                    {item.actionTaken && item.actionTaken !== 'none' ? (
                      <Text style={styles.actionTakenText}>
                        Action: {String(item.actionTaken).replaceAll('_', ' ')}
                      </Text>
                    ) : null}
                    {item.adminNote ? (
                      <View style={styles.adminNoteBox}>
                        <Text style={styles.adminNoteLabel}>Admin Note:</Text>
                        <Text style={styles.adminNoteText}>{item.adminNote}</Text>
                      </View>
                    ) : null}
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
    paddingBottom: 38,
  },
  section: {
    paddingHorizontal: 16,
    marginTop: 14,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EFE4FC',
    borderWidth: 1,
    borderColor: '#DFCCF7',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    color: '#4B2A7B',
    fontFamily: 'serif',
    lineHeight: 16,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    padding: 16,
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
    marginBottom: 8,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#4B2A7B',
    fontFamily: 'serif',
    marginTop: 12,
    marginBottom: 6,
  },
  shopChipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  shopChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FAF6FF',
    borderWidth: 1,
    borderColor: '#E2D0F8',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  shopChipActive: {
    backgroundColor: '#7046A5',
    borderColor: '#7046A5',
  },
  shopChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B2A7B',
    fontFamily: 'serif',
  },
  shopChipTextActive: {
    color: '#FFFFFF',
  },
  categoryWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryChip: {
    backgroundColor: '#FAF6FF',
    borderWidth: 1,
    borderColor: '#E5D8F5',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  categoryChipActive: {
    backgroundColor: '#7046A5',
    borderColor: '#7046A5',
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#5D3296',
    fontFamily: 'serif',
  },
  categoryTextActive: {
    color: '#FFFFFF',
  },
  input: {
    backgroundColor: '#FAF7FF',
    borderWidth: 1,
    borderColor: '#E5D8F5',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#221B38',
    fontFamily: 'serif',
  },
  textArea: {
    minHeight: 96,
  },
  submitBtn: {
    marginTop: 16,
    backgroundColor: '#7046A5',
    borderRadius: 999,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'serif',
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
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    padding: 24,
    alignItems: 'center',
    gap: 7,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#241B3B',
    fontFamily: 'serif',
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#6E6782',
    textAlign: 'center',
    fontFamily: 'serif',
  },
  historyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    padding: 14,
    marginBottom: 11,
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyShop: {
    fontSize: 14,
    fontWeight: '700',
    color: '#5D3296',
    fontFamily: 'serif',
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  historySubject: {
    fontSize: 14,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
    marginTop: 6,
  },
  historyDesc: {
    fontSize: 12.5,
    color: '#5C5470',
    fontFamily: 'serif',
    marginTop: 4,
    lineHeight: 17,
  },
  actionTakenText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#6B35A6',
    textTransform: 'capitalize',
    marginTop: 8,
  },
  adminNoteBox: {
    marginTop: 8,
    backgroundColor: '#FAF6FF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E5D8F5',
  },
  adminNoteLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4B2A7B',
  },
  adminNoteText: {
    fontSize: 12,
    color: '#221B38',
    fontFamily: 'serif',
    marginTop: 2,
  },
});
