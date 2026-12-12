import { useAppStore } from '@/store/useAppStore';
import { formatCurrency } from '@/constants/currency';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  CheckCircle,
  ChevronRight,
  CreditCard,
  HelpCircle,
  LogOut,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Pencil,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { BakeCraftLogo } from '@/components/BakeCraftLogo';
import { useStripe } from '@/hooks/useAppStripe';
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiClient } from '../services/apiClient';

interface ProfileScreenProps {
  onLogout: () => void;
}

const ALL_CATALOG_PRODUCTS = [
  {
    title: 'Strawberry Dream Cake',
    price: '28',
    image: 'https://storage.googleapis.com/banani-generated-images/generated-images/8b2d4bf0-1d94-4baf-924d-f7f22fdf5729.jpg',
    category: 'Cakes',
    bakerName: 'Sarah Kim',
  },
  {
    title: 'Almond Croissants',
    price: '6',
    image: 'https://storage.googleapis.com/banani-generated-images/generated-images/add5f081-e581-4ce2-85ed-c1126c80a72f.jpg',
    category: 'Pastries',
    bakerName: 'Pierre M.',
  },
  {
    title: 'Chocolate Fudge Gateau',
    price: '32',
    image: 'https://storage.googleapis.com/banani-generated-images/generated-images/0f6702f8-b737-4daf-8304-68d14358b2a8.jpg',
    category: 'Cakes',
    bakerName: 'Sarah Kim',
  },
  {
    title: 'Red Velvet Cupcakes',
    price: '16',
    image: 'https://storage.googleapis.com/banani-generated-images/generated-images/64148300-d0a1-4ec3-9a1a-23c9b083f5ac.jpg',
    category: 'Pastries',
    bakerName: 'Chef Remy',
  },
  {
    title: 'Lavender Honey Macarons',
    price: '12',
    image: 'https://storage.googleapis.com/banani-generated-images/generated-images/64148300-d0a1-4ec3-9a1a-23c9b083f5ac.jpg',
    category: 'Cookies',
    bakerName: 'Sarah Kim',
  },
  {
    title: 'Keto Almond Cookies',
    price: '12',
    image: 'https://storage.googleapis.com/banani-generated-images/generated-images/8b2d4bf0-1d94-4baf-924d-f7f22fdf5729.jpg',
    category: 'Keto',
    bakerName: 'Chef Remy',
  },
];

const getStripeCountryCode = (country?: string) => {
  const normalized = country?.trim();
  if (!normalized) return undefined;
  if (/^[A-Za-z]{2}$/.test(normalized)) return normalized.toUpperCase();

  const countryCodes: Record<string, string> = {
    pakistan: 'PK',
    'united kingdom': 'GB',
    uk: 'GB',
    'united states': 'US',
    usa: 'US',
    canada: 'CA',
    australia: 'AU',
  };
  return countryCodes[normalized.toLowerCase()];
};

export default function ProfileScreen({ onLogout }: ProfileScreenProps) {
  const { user, setUser } = useAppStore();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [activeSubScreen, setActiveSubScreen] = useState<string | null>(null);

  // States for preference toggles
  const [sweetness, setSweetness] = useState('Standard');
  const [dietary, setDietary] = useState<string[]>(['Nut-Free']);
  const [notifications, setNotifications] = useState({ push: true, email: false, biometric: true });
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingAvatar, setLoadingAvatar] = useState(false);
  const [loadingPaymentMethods, setLoadingPaymentMethods] = useState(false);
  const [savingPaymentDetails, setSavingPaymentDetails] = useState(false);
  const [paymentDetailsModalVisible, setPaymentDetailsModalVisible] = useState(false);
  const [profilePhone, setProfilePhone] = useState('');
  const [cnicLast4, setCnicLast4] = useState<string | null>(null);
  const [paymentDetailsDraft, setPaymentDetailsDraft] = useState({ phone: '', cnic: '' });
  const [savingAddress, setSavingAddress] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressDraft, setAddressDraft] = useState({
    label: 'Home',
    street: '',
    city: '',
    zipCode: '',
    country: '',
    isPrimary: false,
  });
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  useEffect(() => {
    fetchProfile();
  }, []);

  const [addresses, setAddresses] = useState<any[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);

  async function fetchProfile() {
    try {
      setLoadingProfile(true);
      const res = await apiClient.get('/users/profile');
      if (res.data?.data) {
        const profile = res.data.data;
        if (profile.name && profile.email) {
          setUser({
            name: profile.name,
            email: profile.email,
            avatarUrl: profile.avatarUrl || '',
          });
        }
        setProfilePhone(profile.phone || '');
        setAddresses(profile.addresses || []);
        if (profile.preferences) {
          setSweetness(profile.preferences.sweetness || 'Standard');
          setDietary(profile.preferences.dietary || []);
          setNotifications({
            push: profile.preferences.notifications?.push ?? true,
            email: profile.preferences.notifications?.email ?? false,
            biometric: profile.preferences.notifications?.biometric ?? true,
          });
        }
      }
    } catch (err) {
      console.warn('Failed to fetch profile', err);
    } finally {
      setLoadingProfile(false);
    }
  }

  const updateProfile = async (newProfileData: any) => {
    const profileUpdate = { ...newProfileData };
    if (Array.isArray(profileUpdate.addresses)) {
      profileUpdate.addresses = profileUpdate.addresses.map((address: any) => ({
        label: address.label,
        street: address.street,
        city: address.city,
        zipCode: address.zipCode,
        country: address.country,
        isPrimary: address.isPrimary,
      }));
    }
    const res = await apiClient.put('/users/profile', profileUpdate);
    const updatedProfile = res.data?.data || res.data;
    if (updatedProfile.addresses) setAddresses(updatedProfile.addresses);
    if (updatedProfile.paymentMethods) setPaymentMethods(updatedProfile.paymentMethods);
    return updatedProfile;
  };

  const updatePreferences = async (newPrefs: any) => {
    try {
      await apiClient.put('/users/profile', {
        preferences: {
          sweetness,
          dietary,
          notifications,
          ...newPrefs
        }
      });
    } catch (err) {
      console.warn('Failed to update preferences', err);
    }
  };

  const [wishlist, setWishlist] = useState<any[]>([]);
  const [loadingWishlist, setLoadingWishlist] = useState(false);

  useEffect(() => {
    if (activeSubScreen === 'My Orders') {
      fetchMyOrders();
    } else if (activeSubScreen === 'Saved Items') {
      fetchWishlist();
    } else if (activeSubScreen === 'Payment Methods') {
      fetchPaymentMethods();
    }
  }, [activeSubScreen]);

  async function fetchWishlist() {
    try {
      setLoadingWishlist(true);
      const res = await apiClient.get('/users/wishlist');
      setWishlist(res.data?.data || []);
    } catch (err) {
      console.warn('Could not fetch wishlist', err);
    } finally {
      setLoadingWishlist(false);
    }
  }

  const toggleBackendWishlist = async (productId: string) => {
    try {
      // Optimistic update
      const exists = wishlist.some(item => item._id === productId);
      if (exists) {
        setWishlist(wishlist.filter(item => item._id !== productId));
      } else {
        // Can't optimistically add full product details easily, just refetch later or wait
      }
      const res = await apiClient.post(`/users/wishlist/${productId}`);
      setWishlist(res.data?.data || []);
    } catch (err) {
      console.warn('Could not toggle wishlist', err);
      fetchWishlist(); // revert on fail
    }
  };

  async function fetchMyOrders() {
    try {
      setLoadingOrders(true);
      const res = await apiClient.get('/orders/my-history');
      if (res.data?.data?.items) {
        setOrders(res.data.data.items);
      } else if (res.data?.data?.orders) {
        setOrders(res.data.data.orders);
      } else if (Array.isArray(res.data?.data)) {
        setOrders(res.data.data);
      } else if (Array.isArray(res.data)) {
        setOrders(res.data);
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.warn('Could not fetch remote order history, using fallback UI:', err);
    } finally {
      setLoadingOrders(false);
    }
  }

  const getRequestErrorMessage = (error: any, fallback: string) =>
    error?.response?.data?.message || error?.message || fallback;

  const showActionError = (error: any, fallback: string) => {
    Alert.alert('Unable to complete request', getRequestErrorMessage(error, fallback));
  };

  async function fetchPaymentMethods() {
    try {
      setLoadingPaymentMethods(true);
      const [methodsRes, detailsRes] = await Promise.all([
        apiClient.get('/payments/methods'),
        apiClient.get('/users/profile/payment-details'),
      ]);
      setPaymentMethods(methodsRes.data?.data || []);
      setProfilePhone(detailsRes.data?.data?.phone || '');
      setCnicLast4(detailsRes.data?.data?.cnicLast4 || null);
    } catch (error) {
      showActionError(error, 'Could not load your saved payment methods.');
    } finally {
      setLoadingPaymentMethods(false);
    }
  }

  const openPaymentDetailsForm = () => {
    setPaymentDetailsDraft({ phone: profilePhone, cnic: '' });
    setPaymentDetailsModalVisible(true);
  };

  const addPaymentMethod = async () => {
    const phone = paymentDetailsDraft.phone.trim();
    const normalizedCnic = paymentDetailsDraft.cnic.replace(/\D/g, '');
    if (phone.replace(/\D/g, '').length < 7) {
      Alert.alert('Enter a valid phone number', 'Add a reachable mobile number to continue.');
      return;
    }
    if (paymentDetailsDraft.cnic.trim() && normalizedCnic.length !== 13) {
      Alert.alert('Check the CNIC number', 'Enter a 13-digit CNIC number, with or without dashes.');
      return;
    }

    try {
      setSavingPaymentDetails(true);
      const detailsRes = await apiClient.put('/users/profile/payment-details', {
        phone,
        cnic: paymentDetailsDraft.cnic.trim(),
      });
      const savedDetails = detailsRes.data?.data;
      const savedPhone = savedDetails?.phone || phone;
      setProfilePhone(savedPhone);
      setCnicLast4(savedDetails?.cnicLast4 || null);
      setPaymentDetailsModalVisible(false);

      const res = await apiClient.post('/payments/setup-intent');
      const clientSecret = res.data?.data?.clientSecret;
      const customerId = res.data?.data?.customerId;
      const customerEphemeralKeySecret = res.data?.data?.customerEphemeralKeySecret;
      if (!clientSecret || !customerId || !customerEphemeralKeySecret) {
        throw new Error('Stripe did not return a payment setup token.');
      }

      const primaryAddress = addresses.find((address) => address.isPrimary) || addresses[0];
      const { error: initError } = await initPaymentSheet({
        merchantDisplayName: 'BakeCraft',
        setupIntentClientSecret: clientSecret,
        customerId,
        customerEphemeralKeySecret,
        defaultBillingDetails: {
          name: userName,
          email: userEmail,
          phone: savedPhone,
          address: {
            country: getStripeCountryCode(primaryAddress?.country),
            postalCode: primaryAddress?.zipCode || undefined,
          },
        },
        billingDetailsCollectionConfiguration: {
          name: 'always',
          email: 'always',
          phone: 'always',
          address: 'full',
          attachDefaultsToPaymentMethod: true,
        },
      });
      if (initError) {
        throw new Error(initError.message);
      }

      const { error: paymentError } = await presentPaymentSheet();
      if (paymentError) {
        if (paymentError.code !== 'Canceled') {
          throw new Error(paymentError.message);
        }
        return;
      }
      await fetchPaymentMethods();
    } catch (error) {
      showActionError(error, 'Could not add your payment method.');
    } finally {
      setSavingPaymentDetails(false);
    }
  };

  const removePaymentMethod = (methodId: string) => {
    Alert.alert('Remove payment method', 'Remove this card from your account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiClient.delete(`/payments/methods/${methodId}`);
            await fetchPaymentMethods();
          } catch (error) {
            showActionError(error, 'Could not remove this payment method.');
          }
        },
      },
    ]);
  };

  const uploadProfilePhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Photo access needed', 'Allow photo library access to choose a profile picture.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    const image = result.assets?.[0];
    if (result.canceled || !image) return;

    try {
      setLoadingAvatar(true);
      const formData = new FormData();
      formData.append('image', {
        uri: image.uri,
        name: image.fileName || 'profile-photo.jpg',
        type: image.mimeType || 'image/jpeg',
      } as any);
      const res = await apiClient.post('/users/profile/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const profile = res.data?.data;
      if (profile?.avatarUrl && user) {
        setUser({ ...user, avatarUrl: profile.avatarUrl });
      }
    } catch (error) {
      showActionError(error, 'Could not upload your profile photo.');
    } finally {
      setLoadingAvatar(false);
    }
  };

  const openNewAddressForm = () => {
    setEditingAddressId(null);
    setAddressDraft({
      label: 'Home',
      street: '',
      city: '',
      zipCode: '',
      country: 'United Kingdom',
      isPrimary: addresses.length === 0,
    });
    setAddressModalVisible(true);
  };

  const openAddressForm = (address: any, index: number) => {
    setEditingAddressId(address._id ? `id:${address._id}` : `index:${index}`);
    setAddressDraft({
      label: address.label || 'Home',
      street: address.street || '',
      city: address.city || '',
      zipCode: address.zipCode || '',
      country: address.country || '',
      isPrimary: Boolean(address.isPrimary),
    });
    setAddressModalVisible(true);
  };

  const saveAddress = async () => {
    const nextAddress = {
      ...addressDraft,
      label: addressDraft.label.trim(),
      street: addressDraft.street.trim(),
      city: addressDraft.city.trim(),
      zipCode: addressDraft.zipCode.trim(),
      country: addressDraft.country.trim(),
    };
    if (!nextAddress.label || !nextAddress.street || !nextAddress.city || !nextAddress.zipCode || !nextAddress.country) {
      Alert.alert('Complete the address', 'Enter a label, street, city, postal code, and country.');
      return;
    }

    let updatedAddresses = addresses;
    if (editingAddressId) {
      updatedAddresses = addresses.map((address, index) => {
        const addressKey = address._id ? `id:${address._id}` : `index:${index}`;
        return addressKey === editingAddressId ? { ...address, ...nextAddress } : address;
      });
    } else {
      updatedAddresses = [...addresses, nextAddress];
    }
    if (nextAddress.isPrimary) {
      updatedAddresses = updatedAddresses.map((address, index) => {
        const editedKey = editingAddressId;
        const addressKey = address._id ? `id:${address._id}` : `index:${index}`;
        const isEdited = editedKey ? addressKey === editedKey : index === updatedAddresses.length - 1;
        return { ...address, isPrimary: isEdited };
      });
    }

    try {
      setSavingAddress(true);
      await updateProfile({ addresses: updatedAddresses });
      setAddressModalVisible(false);
    } catch (error) {
      showActionError(error, 'Could not save this delivery address.');
    } finally {
      setSavingAddress(false);
    }
  };

  const removeAddress = (address: any, index: number) => {
    Alert.alert('Remove delivery address', 'Remove this saved address?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const updatedAddresses = addresses.filter((item, itemIndex) =>
            address._id ? item._id !== address._id : itemIndex !== index
          );
          try {
            await updateProfile({
              addresses: updatedAddresses.map((item, itemIndex) => ({
                ...item,
                isPrimary: itemIndex === 0 && (item.isPrimary || !updatedAddresses.some((entry) => entry.isPrimary)),
              })),
            });
          } catch (error) {
            showActionError(error, 'Could not remove this delivery address.');
          }
        },
      },
    ]);
  };

  const changePassword = async () => {
    if (!passwordDraft.currentPassword || !passwordDraft.newPassword) {
      Alert.alert('Enter your passwords', 'Enter your current and new password to continue.');
      return;
    }
    if (passwordDraft.newPassword.length < 8) {
      Alert.alert('Password too short', 'Your new password must be at least 8 characters long.');
      return;
    }
    if (passwordDraft.newPassword !== passwordDraft.confirmPassword) {
      Alert.alert('Passwords do not match', 'Confirm the new password and try again.');
      return;
    }

    try {
      setSavingPassword(true);
      await apiClient.patch('/users/profile/password', {
        currentPassword: passwordDraft.currentPassword,
        newPassword: passwordDraft.newPassword,
      });
      setPasswordModalVisible(false);
      setPasswordDraft({ currentPassword: '', newPassword: '', confirmPassword: '' });
      Alert.alert('Password changed', 'Your account password has been updated.');
    } catch (error) {
      showActionError(error, 'Could not change your password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const userName = user?.name || 'Muhammad Adil';
  const userEmail = user?.email || 'Welcome to BakeCraft';
  const userAvatar = user?.avatarUrl?.startsWith('/')
    ? `${apiClient.defaults.baseURL?.replace(/\/api\/v1\/?$/, '') || ''}${user.avatarUrl}`
    : user?.avatarUrl;
  const userInitials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  const menuItems = [
    {
      icon: <ShoppingBag size={18} color="#5c51f3" />,
      label: 'My Orders',
      subtitle: 'Track and manage your pastry orders',
    },
    {
      icon: <Bookmark size={18} color="#5c51f3" fill="#5c51f3" />,
      label: 'Saved Items',
      subtitle: 'View your bookmarked pastries and cakes',
    },
    {
      icon: <Sparkles size={18} color="#5c51f3" />,
      label: 'Baking Preferences',
      subtitle: 'Flavors, allergies, dietary constraints',
    },
    {
      icon: <CreditCard size={18} color="#5c51f3" />,
      label: 'Payment Methods',
      subtitle: 'Visa, MasterCard, Apple Pay',
    },
    {
      icon: <MapPin size={18} color="#5c51f3" />,
      label: 'Saved Addresses',
      subtitle: 'Home, office and event delivery sites',
    },
    {
      icon: <Settings size={18} color="#5c51f3" />,
      label: 'Settings & Security',
      subtitle: 'Password, notifications, and privacy controls',
    },
    {
      icon: <HelpCircle size={18} color="#5c51f3" />,
      label: 'Help Center & Support',
      subtitle: 'FAQs, contact chat, baker policies',
    },
  ];

  const toggleDietary = (item: string) => {
    let newDietary;
    if (dietary.includes(item)) {
      newDietary = dietary.filter((d) => d !== item);
    } else {
      newDietary = [...dietary, item];
    }
    setDietary(newDietary);
    updatePreferences({ dietary: newDietary });
  };

  const renderSubScreenContent = () => {
    switch (activeSubScreen) {
      case 'My Orders':
        if (loadingOrders) {
          return (
            <View style={[styles.subContent, { paddingVertical: 40, alignItems: 'center' }]}>
              <ActivityIndicator size="large" color="#5c51f3" />
            </View>
          );
        }

        const activeOrder = orders.find(o => o.orderStatus === 'in_transit' || o.orderStatus === 'pending') || orders[0];
        const pastOrders = activeOrder ? orders.filter(o => o._id !== activeOrder._id) : orders;

        return (
          <View style={styles.subContent}>
            {activeOrder && (
              <View style={styles.orderCardActive}>
                <View style={styles.orderHeader}>
                  <Text style={[styles.orderId, { color: '#ffffff' }]}>
                    Order #{activeOrder._id ? activeOrder._id.slice(-4) : '1204'}
                  </Text>
                  <View style={styles.statusBadgeActive}>
                    <Truck size={10} color="#ffffff" style={{ marginRight: 4 }} />
                    <Text style={styles.statusTextActive}>
                      {activeOrder.orderStatus === 'in_transit' ? 'In Transit' : activeOrder.orderStatus || 'Processing'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.orderItemName, { color: '#ffffff' }]}>
                  {activeOrder.items ? activeOrder.items.map((i: any) => i.title || i.name).join(', ') : 'Bakery Order'}
                </Text>
                <Text style={[styles.orderDate, { color: '#e2e0ff' }]}>
                  Scheduled Delivery: {activeOrder.createdAt ? new Date(activeOrder.createdAt).toLocaleDateString() : 'Today'}
                </Text>
                <View style={[styles.orderPriceRow, { borderTopColor: 'rgba(255,255,255,0.2)' }]}>
                  <Text style={[styles.orderPriceLabel, { color: '#e2e0ff' }]}>Total Price</Text>
                  <Text style={[styles.orderPriceValue, { color: '#ffffff' }]}>
                    {formatCurrency(Number(activeOrder.grandTotal || activeOrder.totalAmount || 68))}
                  </Text>
                </View>
              </View>
            )}

            <Text style={styles.subSectionTitle}>Order History</Text>

            {pastOrders.map((ord, idx) => (
              <View key={ord._id || idx} style={styles.orderCard}>
                <View style={styles.orderHeader}>
                  <Text style={styles.orderId}>Order #{ord._id ? ord._id.slice(-4) : `118${idx}`}</Text>
                  <View style={styles.statusBadge}>
                    <CheckCircle size={10} color="#28a745" style={{ marginRight: 4 }} />
                    <Text style={styles.statusText}>{ord.orderStatus || 'Delivered'}</Text>
                  </View>
                </View>
                <Text style={styles.orderItemName}>
                  {ord.items ? ord.items.map((i: any) => i.title || i.name).join(', ') : 'Pastry Order'}
                </Text>
                <Text style={styles.orderDate}>
                  {ord.createdAt ? new Date(ord.createdAt).toLocaleDateString() : 'Recent'}
                </Text>
                <View style={styles.orderPriceRow}>
                  <Text style={styles.orderPriceLabel}>Total Price</Text>
                  <Text style={styles.orderPriceValue}>
                    {formatCurrency(Number(ord.grandTotal || ord.totalAmount || 18))}
                  </Text>
                </View>
              </View>
            ))}

            {orders.length === 0 && !activeOrder && (
              <View style={styles.orderCard}>
                <View style={styles.orderHeader}>
                  <Text style={styles.orderId}>Order #1182</Text>
                  <View style={styles.statusBadge}>
                    <CheckCircle size={10} color="#28a745" style={{ marginRight: 4 }} />
                    <Text style={styles.statusText}>Delivered</Text>
                  </View>
                </View>
                <Text style={styles.orderItemName}>Almond Croissants (3 pieces)</Text>
                <Text style={styles.orderDate}>Delivered: July 12, 2026</Text>
                <View style={styles.orderPriceRow}>
                  <Text style={styles.orderPriceLabel}>Total Price</Text>
                  <Text style={styles.orderPriceValue}>{formatCurrency(18)}</Text>
                </View>
              </View>
            )}
          </View>
        );

      case 'Saved Items':
        if (loadingWishlist) {
          return (
            <View style={[styles.subContent, { paddingVertical: 40, alignItems: 'center' }]}>
              <ActivityIndicator size="large" color="#5c51f3" />
            </View>
          );
        }

        return (
          <View style={styles.subContent}>
            {wishlist.map((item, idx) => (
              <View key={item._id || idx} style={styles.cartCard}>
                <Image source={item.image} style={styles.cardImage} contentFit="cover" />
                <View style={styles.cardInfo}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {item.name || item.title}
                  </Text>
                  <Text style={styles.itemAuthor}>By {item.baker?.name || 'Baker'}</Text>
                  <Text style={styles.itemPrice}>{formatCurrency(Number(item.price))}</Text>

                  <View style={styles.controlsRow}>
                    <Pressable
                      onPress={() => toggleBackendWishlist(item._id)}
                      style={[styles.addNewBtn, { flex: 1, backgroundColor: '#fff1f1', height: 36, marginTop: 10 }]}
                    >
                      <Trash2 size={14} color="#ef4444" style={{ marginRight: 6 }} />
                      <Text style={{ color: '#ef4444', fontSize: 12, fontWeight: '700', fontFamily: 'DM Sans' }}>
                        Remove
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}

            {wishlist.length === 0 && (
              <View style={styles.emptyCartContainer}>
                <Bookmark size={48} color="#7a798a" style={styles.emptyIcon} />
                <Text style={styles.emptyCartTitle}>No saved items yet</Text>
                <Text style={styles.emptyCartSubtitle}>
                  Explore products and tap bookmark to add them to your wishlist!
                </Text>
              </View>
            )}
          </View>
        );

      case 'Baking Preferences':
        return (
          <View style={styles.subContent}>
            <Text style={styles.subSectionTitle}>Sweetness Preference</Text>
            <View style={styles.sweetnessContainer}>
              {['Low Sugar', 'Standard', 'Extra Sweet'].map((level) => {
                const isActive = sweetness === level;
                return (
                  <Pressable
                    key={level}
                    onPress={() => {
                      setSweetness(level);
                      updatePreferences({ sweetness: level });
                    }}
                    style={[
                      styles.preferencePill,
                      { backgroundColor: isActive ? '#5c51f3' : '#ffffff', borderColor: isActive ? '#5c51f3' : '#e2e0ff' },
                    ]}
                  >
                    <Text style={{ color: isActive ? '#ffffff' : '#7a798a', fontSize: 13, fontWeight: '600' }}>
                      {level}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.subSectionTitle}>Allergies & Dietary Constraints</Text>
            <View style={styles.dietaryList}>
              {['Gluten-Free', 'Nut-Free', 'Keto', 'Vegan', 'Egg-Free', 'Dairy-Free'].map((item) => {
                const isSelected = dietary.includes(item);
                return (
                  <Pressable
                    key={item}
                    onPress={() => toggleDietary(item)}
                    style={[
                      styles.dietaryCheckboxCard,
                      { borderColor: isSelected ? '#5c51f3' : '#e2e0ff', backgroundColor: isSelected ? '#fafaff' : '#ffffff' },
                    ]}
                  >
                    <Text style={styles.dietaryLabel}>{item}</Text>
                    <View style={[styles.checkboxOutline, { backgroundColor: isSelected ? '#5c51f3' : '#ffffff', borderColor: isSelected ? '#5c51f3' : '#e2e0ff' }]}>
                      {isSelected && <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '700' }}>✓</Text>}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );

      case 'Payment Methods':
        return (
          <View style={styles.subContent}>
            <View style={styles.paymentContactCard}>
              <View style={styles.paymentContactInfo}>
                <Text style={styles.paymentContactTitle}>Cardholder details</Text>
                <Text style={styles.paymentContactText}>{userName}</Text>
                <Text style={styles.paymentContactText}>{userEmail}</Text>
                <Text style={styles.paymentContactText}>{profilePhone || 'Mobile number not added'}</Text>
                {cnicLast4 && (
                  <Text style={styles.paymentContactText}>CNIC saved securely ····{cnicLast4}</Text>
                )}
              </View>
              <Pressable onPress={openPaymentDetailsForm} style={styles.paymentDetailsEdit}>
                <Pencil size={14} color="#5c51f3" />
                <Text style={styles.addressActionText}>Edit</Text>
              </Pressable>
            </View>

            {loadingPaymentMethods && paymentMethods.length === 0 ? (
              <ActivityIndicator size="large" color="#5c51f3" style={{ marginVertical: 28 }} />
            ) : (
              paymentMethods.map((pm, idx) => (
                <View key={pm.id || idx} style={[styles.paymentCard, { backgroundColor: pm.brand === 'VISA' ? '#1e1b4b' : '#475569' }]}>
                  <View style={styles.paymentCardHeader}>
                    <Text style={styles.cardBrand}>{pm.brand}</Text>
                    <Pressable onPress={() => removePaymentMethod(pm.id)} accessibilityLabel="Remove payment method">
                      <Trash2 size={17} color="#ffffff" />
                    </Pressable>
                  </View>
                  <Text style={styles.cardNumber}>•••• •••• •••• {pm.last4}</Text>
                  <View style={styles.paymentCardFooter}>
                    <Text style={styles.cardHolderName}>{userName.toUpperCase()}</Text>
                    <Text style={styles.cardExpiry}>{pm.expMonth}/{pm.expYear}</Text>
                  </View>
                </View>
              ))
            )}
            {!loadingPaymentMethods && paymentMethods.length === 0 && (
              <Text style={styles.paymentEmptyText}>No saved cards yet. Add a card to keep it on your account.</Text>
            )}

            <Pressable
              style={styles.addNewBtn}
              onPress={openPaymentDetailsForm}
              disabled={loadingPaymentMethods || savingPaymentDetails}
            >
              {loadingPaymentMethods || savingPaymentDetails ? (
                <ActivityIndicator size="small" color="#5c51f3" style={{ marginRight: 8 }} />
              ) : (
                <Plus size={16} color="#5c51f3" style={{ marginRight: 6 }} />
              )}
              <Text style={styles.addNewText}>Add payment card</Text>
            </Pressable>
          </View>
        );

      case 'Saved Addresses':
        return (
          <View style={styles.subContent}>
            {addresses.map((addr, idx) => (
              <View key={addr._id || idx} style={styles.addressCard}>
                <View style={styles.addressHeader}>
                  <Text style={styles.addressTitle}>{addr.label}</Text>
                  {addr.isPrimary && <Text style={styles.addressPrimaryLabel}>Primary</Text>}
                </View>
                <Text style={styles.addressText}>{addr.street}</Text>
                <Text style={styles.addressText}>{addr.city}, {addr.zipCode}, {addr.country}</Text>
                <View style={styles.addressActions}>
                  <Pressable onPress={() => openAddressForm(addr, idx)} style={styles.addressActionButton}>
                    <Pencil size={14} color="#5c51f3" />
                    <Text style={styles.addressActionText}>Edit</Text>
                  </Pressable>
                  <Pressable onPress={() => removeAddress(addr, idx)} style={styles.addressActionButton}>
                    <Trash2 size={14} color="#ef4444" />
                    <Text style={[styles.addressActionText, { color: '#ef4444' }]}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            ))}

            <Pressable style={styles.addNewBtn} onPress={openNewAddressForm}>
              <Plus size={16} color="#5c51f3" style={{ marginRight: 6 }} />
              <Text style={styles.addNewText}>Add delivery address</Text>
            </Pressable>
          </View>
        );

      case 'Settings & Security':
        return (
          <View style={styles.subContent}>
            <View style={styles.settingsCard}>
              <View style={styles.settingRow}>
                <View>
                  <Text style={styles.settingLabel}>Push Notifications</Text>
                  <Text style={styles.settingSubtitle}>Order updates, baker dispatch alerts</Text>
                </View>
                <Switch
                  value={notifications.push}
                  onValueChange={(val) => {
                    const newNotifs = { ...notifications, push: val };
                    setNotifications(newNotifs);
                    updatePreferences({ notifications: newNotifs });
                  }}
                  trackColor={{ false: '#e2e0ff', true: '#5c51f3' }}
                />
              </View>

              <View style={styles.settingRow}>
                <View>
                  <Text style={styles.settingLabel}>Email Newsletters</Text>
                  <Text style={styles.settingSubtitle}>Special offers, new baker alerts</Text>
                </View>
                <Switch
                  value={notifications.email}
                  onValueChange={(val) => {
                    const newNotifs = { ...notifications, email: val };
                    setNotifications(newNotifs);
                    updatePreferences({ notifications: newNotifs });
                  }}
                  trackColor={{ false: '#e2e0ff', true: '#5c51f3' }}
                />
              </View>

              <View style={styles.settingRow}>
                <View>
                  <Text style={styles.settingLabel}>Biometric Unlock</Text>
                  <Text style={styles.settingSubtitle}>Sign in fast using Touch ID / Face ID</Text>
                </View>
                <Switch
                  value={notifications.biometric}
                  onValueChange={(val) => {
                    const newNotifs = { ...notifications, biometric: val };
                    setNotifications(newNotifs);
                    updatePreferences({ notifications: newNotifs });
                  }}
                  trackColor={{ false: '#e2e0ff', true: '#5c51f3' }}
                />
              </View>
            </View>

            <Text style={styles.subSectionTitle}>Security Access</Text>
            <Pressable style={styles.actionRowCard} onPress={() => setPasswordModalVisible(true)}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Shield size={16} color="#5c51f3" style={{ marginRight: 12 }} />
                <Text style={styles.actionRowLabel}>Change Account Password</Text>
              </View>
              <ChevronRight size={14} color="#7a798a" />
            </Pressable>
          </View>
        );

      case 'Help Center & Support':
        return (
          <View style={styles.subContent}>
            <Text style={styles.subSectionTitle}>Frequently Asked Questions</Text>
            <View style={styles.faqCard}>
              <Text style={styles.faqQuestion}>How do I customize my cake order?</Text>
              <Text style={styles.faqAnswer}>
                Head to the &quot;Customize&quot; tab in your bottom bar, specify tiers, flavor profiles, message inscriptions, and select toppings. Pricing adjusts in real time!
              </Text>
            </View>

            <View style={styles.faqCard}>
              <Text style={styles.faqQuestion}>What is the delivery window?</Text>
              <Text style={styles.faqAnswer}>
                Delivery hours are set by individual home bakers. You can choose a convenient delivery time block during checkout.
              </Text>
            </View>

            <View style={styles.faqCard}>
              <Text style={styles.faqQuestion}>Can I cancel my baker masterclass?</Text>
              <Text style={styles.faqAnswer}>
                Yes, class reservations can be cancelled up to 24 hours before the masterclass starts for a full credit refund.
              </Text>
            </View>

            <Text style={styles.subSectionTitle}>Contact Customer Support</Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Pressable style={styles.supportBtn}>
                <MessageSquare size={16} color="#5c51f3" style={{ marginRight: 6 }} />
                <Text style={styles.supportBtnText}>Chat with Chef Remy</Text>
              </Pressable>
              <Pressable style={[styles.supportBtn, { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e0ff' }]}>
                <Phone size={16} color="#5c51f3" style={{ marginRight: 6 }} />
                <Text style={[styles.supportBtnText, { color: '#5c51f3' }]}>Call Us</Text>
              </Pressable>
            </View>
          </View>
        );

      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        bounces={true}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Section */}
        <View style={styles.header}>
          {/* Title Row */}
          <View style={styles.titleRow}>
            {activeSubScreen !== null && (
              <Pressable onPress={() => setActiveSubScreen(null)} style={styles.headerIconCircle} hitSlop={12}>
                <ArrowLeft size={18} color="#ffffff" />
              </Pressable>
            )}
            {activeSubScreen === null && <BakeCraftLogo size={30} />}
            <Text style={styles.headerTitle}>
              {activeSubScreen !== null ? activeSubScreen : 'My Profile'}
            </Text>
            {activeSubScreen !== null && <View style={{ width: 32 }} />}
          </View>
        </View>

        {activeSubScreen === null ? (
          <>
            {/* User Card */}
            <LinearGradient
              colors={['#ffffff', '#f7f4ff']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.profileCard}
            >
              <Pressable
                onPress={uploadProfilePhoto}
                disabled={loadingAvatar}
                style={styles.avatarPressable}
                accessibilityRole="button"
                accessibilityLabel="Change profile picture"
              >
                {userAvatar ? (
                  <Image source={{ uri: userAvatar }} style={[styles.avatar, styles.avatarImage]} contentFit="cover" />
                ) : (
                  <View style={[styles.avatar, styles.avatarFallback]}>
                    <Text style={styles.avatarInitials}>{userInitials || 'MA'}</Text>
                  </View>
                )}
                <View style={styles.avatarCamera}>
                  {loadingAvatar ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Camera size={13} color="#ffffff" />
                  )}
                </View>
              </Pressable>
              <View style={styles.userInfo}>
                <Text style={styles.userName}>{userName}</Text>
                <Text style={styles.userEmail}>{userEmail}</Text>
                {loadingProfile && (
                  <View style={styles.profileSync}>
                    <ActivityIndicator size="small" color="#7765d7" />
                    <Text style={styles.profileSyncText}>Syncing your profile</Text>
                  </View>
                )}
              </View>
            </LinearGradient>

            {/* Profile Options List */}
            <View style={styles.menuContainer}>
              {menuItems.map((item, idx) => (
                <Pressable
                  key={idx}
                  style={styles.menuItem}
                  onPress={() => setActiveSubScreen(item.label)}
                >
                  <View style={styles.menuIconCircle}>{item.icon}</View>
                  <View style={styles.menuTextContainer}>
                    <Text style={styles.menuLabel}>{item.label}</Text>
                    <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
                  </View>
                  <ChevronRight size={16} color="#7a798a" />
                </Pressable>
              ))}
            </View>

            {/* Log Out Button */}
            <Pressable onPress={onLogout} style={styles.logoutBtn}>
              <LogOut size={16} color="#ef4444" style={styles.logoutIcon} />
              <Text style={styles.logoutText}>Log Out</Text>
            </Pressable>
          </>
        ) : (
          renderSubScreenContent()
        )}

        {/* Bottom navigation clearance spacer */}
        <View style={{ height: 110 }} />
      </ScrollView>

      <Modal
        visible={paymentDetailsModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPaymentDetailsModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Cardholder details</Text>
            <Text style={styles.formSubtitle}>
              Update your mobile number and optionally save your CNIC. Stripe collects your name, email, and billing address during card entry.
            </Text>
            <TextInput
              style={styles.formInput}
              placeholder="Mobile number"
              value={paymentDetailsDraft.phone}
              onChangeText={(phone) => setPaymentDetailsDraft({ ...paymentDetailsDraft, phone })}
              keyboardType="phone-pad"
              autoComplete="tel"
            />
            <TextInput
              style={styles.formInput}
              placeholder={cnicLast4 ? `CNIC (saved ending ${cnicLast4}; leave blank to keep)` : 'CNIC (optional)'}
              value={paymentDetailsDraft.cnic}
              onChangeText={(cnic) => setPaymentDetailsDraft({ ...paymentDetailsDraft, cnic })}
              keyboardType="number-pad"
              maxLength={15}
              autoComplete="off"
            />
            <Text style={styles.privacyNote}>
              CNIC is encrypted in your account and is never sent to Stripe. Card numbers are handled by Stripe and are not stored by BakeCraft.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalButton, styles.modalCancelButton]}
                onPress={() => setPaymentDetailsModalVisible(false)}
                disabled={savingPaymentDetails}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalButton, styles.modalSaveButton]}
                onPress={addPaymentMethod}
                disabled={savingPaymentDetails}
              >
                {savingPaymentDetails ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.modalSaveText}>Continue to card details</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={addressModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddressModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{editingAddressId ? 'Edit delivery address' : 'Add delivery address'}</Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              <TextInput
                style={styles.formInput}
                placeholder="Address label (Home, Office)"
                value={addressDraft.label}
                onChangeText={(label) => setAddressDraft({ ...addressDraft, label })}
              />
              <TextInput
                style={styles.formInput}
                placeholder="Street address"
                value={addressDraft.street}
                onChangeText={(street) => setAddressDraft({ ...addressDraft, street })}
              />
              <TextInput
                style={styles.formInput}
                placeholder="City"
                value={addressDraft.city}
                onChangeText={(city) => setAddressDraft({ ...addressDraft, city })}
              />
              <TextInput
                style={styles.formInput}
                placeholder="Postal code"
                value={addressDraft.zipCode}
                onChangeText={(zipCode) => setAddressDraft({ ...addressDraft, zipCode })}
                autoCapitalize="characters"
              />
              <TextInput
                style={styles.formInput}
                placeholder="Country"
                value={addressDraft.country}
                onChangeText={(country) => setAddressDraft({ ...addressDraft, country })}
              />
              <View style={styles.modalSwitchRow}>
                <Text style={styles.settingLabel}>Set as primary address</Text>
                <Switch
                  value={addressDraft.isPrimary}
                  onValueChange={(isPrimary) => setAddressDraft({ ...addressDraft, isPrimary })}
                  trackColor={{ false: '#e2e0ff', true: '#5c51f3' }}
                />
              </View>
            </ScrollView>
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalButton, styles.modalCancelButton]}
                onPress={() => setAddressModalVisible(false)}
                disabled={savingAddress}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalButton, styles.modalSaveButton]}
                onPress={saveAddress}
                disabled={savingAddress}
              >
                {savingAddress ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.modalSaveText}>Save address</Text>}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={passwordModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPasswordModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Change account password</Text>
            <Text style={styles.formSubtitle}>Use at least 8 characters for your new password.</Text>
            <TextInput
              style={styles.formInput}
              placeholder="Current password"
              value={passwordDraft.currentPassword}
              onChangeText={(currentPassword) => setPasswordDraft({ ...passwordDraft, currentPassword })}
              secureTextEntry
              autoComplete="current-password"
            />
            <TextInput
              style={styles.formInput}
              placeholder="New password"
              value={passwordDraft.newPassword}
              onChangeText={(newPassword) => setPasswordDraft({ ...passwordDraft, newPassword })}
              secureTextEntry
              autoComplete="new-password"
            />
            <TextInput
              style={styles.formInput}
              placeholder="Confirm new password"
              value={passwordDraft.confirmPassword}
              onChangeText={(confirmPassword) => setPasswordDraft({ ...passwordDraft, confirmPassword })}
              secureTextEntry
              autoComplete="new-password"
            />
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalButton, styles.modalCancelButton]}
                onPress={() => setPasswordModalVisible(false)}
                disabled={savingPassword}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalButton, styles.modalSaveButton]}
                onPress={changePassword}
                disabled={savingPassword}
              >
                {savingPassword ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.modalSaveText}>Update password</Text>}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 16,
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'DM Sans',
    flex: 1,
  },
  headerIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  profileCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e0ff',
    marginHorizontal: 24,
    padding: 16,
    alignItems: 'center',
    marginBottom: 20,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  avatarPressable: {
    width: 64,
    height: 64,
    marginRight: 16,
  },
  avatarImage: {
    marginRight: 0,
  },
  avatarCamera: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#5c51f3',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallback: {
    backgroundColor: '#7765d7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  profileSync: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  profileSyncText: {
    color: '#7765d7',
    fontSize: 11,
    fontFamily: 'DM Sans',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  userEmail: {
    fontSize: 13,
    color: '#7a798a',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  menuContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e0ff',
    marginHorizontal: 24,
    paddingVertical: 8,
    marginBottom: 20,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  menuIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#eeeeff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  menuTextContainer: {
    flex: 1,
  },
  menuLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  menuSubtitle: {
    fontSize: 11,
    color: '#7a798a',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff1f1',
    borderWidth: 1,
    borderColor: '#ffd8d8',
    borderRadius: 14,
    marginHorizontal: 24,
    height: 48,
  },
  logoutIcon: {
    marginRight: 8,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ef4444',
    fontFamily: 'DM Sans',
  },
  subContent: {
    paddingHorizontal: 24,
  },
  subSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
    marginTop: 10,
    marginBottom: 16,
  },
  orderCardActive: {
    backgroundColor: '#5c51f3',
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  orderId: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  statusBadgeActive: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusTextActive: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  orderItemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333333',
    fontFamily: 'DM Sans',
    marginBottom: 6,
  },
  orderDate: {
    fontSize: 12,
    color: '#7a798a',
    fontFamily: 'DM Sans',
    marginBottom: 16,
  },
  orderPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#e2e0ff',
    paddingTop: 12,
  },
  orderPriceLabel: {
    fontSize: 12,
    color: '#7a798a',
    fontFamily: 'DM Sans',
  },
  orderPriceValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#5c51f3',
    fontFamily: 'DM Sans',
  },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e0ff',
    padding: 16,
    marginBottom: 16,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e6f7ed',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    color: '#28a745',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  sweetnessContainer: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  preferencePill: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dietaryList: {
    gap: 12,
  },
  dietaryCheckboxCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  dietaryLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  checkboxOutline: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
  },
  paymentCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  cardBrand: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    fontStyle: 'italic',
  },
  cardType: {
    color: '#ffffff',
    fontSize: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    fontWeight: '600',
  },
  cardNumber: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: 2,
    marginBottom: 24,
    fontFamily: 'DM Sans',
  },
  paymentCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHolderName: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 11,
    fontWeight: '600',
  },
  cardExpiry: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
    fontWeight: '600',
  },
  paymentContactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e0ff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  paymentContactInfo: {
    flex: 1,
    paddingRight: 12,
  },
  paymentContactTitle: {
    color: '#1c1b24',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'DM Sans',
    marginBottom: 4,
  },
  paymentContactText: {
    color: '#7a798a',
    fontSize: 12,
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  paymentDetailsEdit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    padding: 6,
  },
  paymentEmptyText: {
    color: '#7a798a',
    fontSize: 13,
    fontFamily: 'DM Sans',
    textAlign: 'center',
    marginVertical: 18,
  },
  addNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eeeeff',
    borderRadius: 14,
    height: 48,
    marginTop: 8,
  },
  addNewText: {
    color: '#5c51f3',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  addressCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e0ff',
    padding: 16,
    marginBottom: 16,
  },
  addressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  addressTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  addressPrimaryLabel: {
    fontSize: 10,
    color: '#5c51f3',
    backgroundColor: '#eeeeff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    fontWeight: '600',
  },
  addressText: {
    fontSize: 13,
    color: '#7a798a',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  addressActions: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1efff',
  },
  addressActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addressActionText: {
    color: '#5c51f3',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  settingsCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e0ff',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1efff',
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  settingSubtitle: {
    fontSize: 11,
    color: '#7a798a',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  actionRowCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e0ff',
    padding: 16,
  },
  actionRowLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  faqCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e0ff',
    padding: 16,
    marginBottom: 12,
  },
  faqQuestion: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
    marginBottom: 6,
  },
  faqAnswer: {
    fontSize: 12,
    color: '#7a798a',
    fontFamily: 'DM Sans',
    lineHeight: 18,
  },
  supportBtn: {
    flex: 1,
    flexDirection: 'row',
    height: 48,
    borderRadius: 14,
    backgroundColor: '#eeeeff',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  supportBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#5c51f3',
    fontFamily: 'DM Sans',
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
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(20, 18, 38, 0.55)',
    padding: 20,
  },
  formCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1c1b24',
    fontFamily: 'DM Sans',
    marginBottom: 8,
  },
  formSubtitle: {
    fontSize: 12,
    color: '#7a798a',
    fontFamily: 'DM Sans',
    marginBottom: 14,
  },
  privacyNote: {
    color: '#7a798a',
    fontSize: 11,
    lineHeight: 16,
    fontFamily: 'DM Sans',
    marginTop: 12,
  },
  formInput: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#e2e0ff',
    borderRadius: 12,
    paddingHorizontal: 14,
    marginTop: 10,
    color: '#1c1b24',
    fontFamily: 'DM Sans',
  },
  modalSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 14,
    paddingBottom: 8,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  modalButton: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  modalCancelButton: {
    backgroundColor: '#f4f2ff',
  },
  modalSaveButton: {
    backgroundColor: '#5c51f3',
  },
  modalCancelText: {
    color: '#5c51f3',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  modalSaveText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
});
