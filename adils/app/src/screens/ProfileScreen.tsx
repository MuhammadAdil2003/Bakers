import { useAppStore } from '@/store/useAppStore';
import { formatCurrency } from '@/constants/currency';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  CheckCircle,
  ChefHat,
  ChevronRight,
  CreditCard,
  Headphones,
  Heart,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Pencil,
  RefreshCw,
  Shield,
  ShoppingBag,
  Trash2,
  Truck,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import { BakeryHeader, headerIconStyle } from '@/components/BakeryHeader';
import ProfileCardField from '@/components/ProfileCardField';
import type {
  PaymentBillingDetails,
  ProfileCardFieldHandle,
} from '@/components/ProfileCardField.types';
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiClient } from '../services/apiClient';

const profileCupcakeImg = require('../../assets/images/profile-cupcake.png');
const profileGiftImg = require('../../assets/images/profile-gift.png');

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

const ORDER_PROGRESS_STEPS = [
  'Order placed',
  'Confirmed',
  'Preparing',
  'Ready / dispatched',
  'Delivered',
];

const getOrderItemStatus = (order: any, item: any) => {
  const itemStatus = String(item.ownerStatus || '').toLowerCase();
  const orderStatus = String(order.status || order.orderStatus || '').toLowerCase();
  const status = itemStatus && itemStatus !== 'pending'
    ? itemStatus
    : orderStatus && orderStatus !== 'pending'
      ? orderStatus
      : itemStatus || orderStatus || 'pending';

  if (status === 'processing') return 'preparing';
  if (status === 'completed') return 'delivered';
  if (status === 'in_transit') return 'out_for_delivery';
  return status;
};

const getOrderStatusStep = (status: string) => {
  if (status === 'confirmed') return 1;
  if (status === 'preparing') return 2;
  if (status === 'ready_for_pickup' || status === 'out_for_delivery') return 3;
  if (status === 'delivered') return 4;
  return 0;
};

const formatOrderDate = (value?: string | Date | null) => {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString();
};

export default function ProfileScreen({ onLogout }: ProfileScreenProps) {
  const router = useRouter();
  const { user, setUser } = useAppStore();
  const paymentCardFormRef = useRef<ProfileCardFieldHandle>(null);
  const [activeSubScreen, setActiveSubScreen] = useState<string | null>(null);

  // States for preference toggles
  const [sweetness, setSweetness] = useState('Standard');
  const [dietary, setDietary] = useState<string[]>(['Nut-Free']);
  const [notifications, setNotifications] = useState({ push: true, email: false, biometric: true });
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderUpdatesError, setOrderUpdatesError] = useState('');
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingAvatar, setLoadingAvatar] = useState(false);
  const [loadingPaymentMethods, setLoadingPaymentMethods] = useState(false);
  const [savingPaymentDetails, setSavingPaymentDetails] = useState(false);
  const [paymentDetailsModalVisible, setPaymentDetailsModalVisible] = useState(false);
  const [profilePhone, setProfilePhone] = useState('');
  const [cnicLast4, setCnicLast4] = useState<string | null>(null);
  const [cardDetailsComplete, setCardDetailsComplete] = useState(false);
  const [cardPostalCode, setCardPostalCode] = useState('');
  const [paymentDetailsDraft, setPaymentDetailsDraft] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    cnic: '',
  });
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
  const [deleteAccountModalVisible, setDeleteAccountModalVisible] = useState(false);
  const [deleteAccountPassword, setDeleteAccountPassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [editProfileModalVisible, setEditProfileModalVisible] = useState(false);
  const [profileDraft, setProfileDraft] = useState({ name: '', phone: '' });
  const [savingProfile, setSavingProfile] = useState(false);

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

  const fetchMyOrders = useCallback(async () => {
    try {
      setLoadingOrders(true);
      setOrderUpdatesError('');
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
    } catch (err: any) {
      setOrderUpdatesError(err?.response?.data?.message || 'Could not load your order updates.');
      console.warn('Could not fetch remote order history:', err);
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    if (activeSubScreen === 'My Orders' || activeSubScreen === 'Order Updates') {
      void fetchMyOrders();
    } else if (activeSubScreen === 'Saved Items') {
      fetchWishlist();
    } else if (activeSubScreen === 'Payment Methods') {
      fetchPaymentMethods();
    }
  }, [activeSubScreen, fetchMyOrders]);

  useEffect(() => {
    if (activeSubScreen !== 'Order Updates') return undefined;
    const intervalId = setInterval(() => {
      void fetchMyOrders();
    }, 30_000);
    return () => clearInterval(intervalId);
  }, [activeSubScreen, fetchMyOrders]);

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
      Alert.alert('Could not open contact', 'Please try contacting the baker from your device later.');
    }
  };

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
    const nameParts = userName.split(/\s+/).filter(Boolean);
    setPaymentDetailsDraft({
      firstName: nameParts[0] || '',
      lastName: nameParts.slice(1).join(' '),
      phone: profilePhone,
      cnic: '',
    });
    setCardDetailsComplete(false);
    setCardPostalCode('');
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
    if (!cardDetailsComplete) {
      Alert.alert('Complete the card details', 'Enter a valid card number, expiry date, and CVC.');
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

      const res = await apiClient.post('/payments/setup-intent');
      const clientSecret = res.data?.data?.clientSecret;
      if (!clientSecret) {
        throw new Error('Stripe did not return a payment setup token.');
      }

      const primaryAddress = addresses.find((address) => address.isPrimary) || addresses[0];
      const cardholderName = [
        paymentDetailsDraft.firstName.trim(),
        paymentDetailsDraft.lastName.trim(),
      ].filter(Boolean).join(' ') || userName;
      const billingDetails: PaymentBillingDetails = {
        name: cardholderName,
        email: user?.email || undefined,
        phone: savedPhone,
        address: {
          line1: primaryAddress?.street || undefined,
          city: primaryAddress?.city || undefined,
          postalCode: cardPostalCode || primaryAddress?.zipCode || undefined,
          country: getStripeCountryCode(primaryAddress?.country),
        },
      };
      const result = await paymentCardFormRef.current?.confirmSetupIntent(
        clientSecret,
        billingDetails,
      );
      if (!result) {
        throw new Error('Card entry is not ready yet. Please try again.');
      }
      if (result.error) {
        throw new Error(result.error);
      }
      if (!result.succeeded) {
        throw new Error('Stripe could not confirm and save this payment method.');
      }
      setPaymentDetailsModalVisible(false);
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

  const deleteAccount = async () => {
    if (!deleteAccountPassword) {
      Alert.alert('Enter your password', 'Enter your current password to permanently delete your account.');
      return;
    }

    try {
      setDeletingAccount(true);
      await apiClient.delete('/users/profile', {
        data: { password: deleteAccountPassword },
      });
      setDeleteAccountModalVisible(false);
      setDeleteAccountPassword('');
      onLogout();
      Alert.alert('Account deleted', 'Your account has been permanently deleted.');
    } catch (error) {
      showActionError(error, 'Could not delete your account.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const openEditProfileModal = () => {
    setProfileDraft({
      name: user?.name || userName,
      phone: profilePhone || '',
    });
    setEditProfileModalVisible(true);
  };

  const saveProfileDetails = async () => {
    const trimmedName = profileDraft.name.trim();
    const trimmedPhone = profileDraft.phone.trim();
    if (trimmedName.length < 2) {
      Alert.alert('Enter your name', 'Your name must be at least 2 characters long.');
      return;
    }

    try {
      setSavingProfile(true);
      const updatedProfile = await updateProfile({
        name: trimmedName,
        phone: trimmedPhone,
      });
      setProfilePhone(updatedProfile?.phone ?? trimmedPhone);
      if (user) {
        setUser({
          ...user,
          name: updatedProfile?.name || trimmedName,
          email: updatedProfile?.email || user.email,
          avatarUrl: updatedProfile?.avatarUrl ?? user.avatarUrl,
        });
      }
      setEditProfileModalVisible(false);
      Alert.alert('Profile updated', 'Your profile details have been saved.');
    } catch (error) {
      showActionError(error, 'Could not update your profile.');
    } finally {
      setSavingProfile(false);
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
      icon: <Truck size={19} color="#6E3FA3" />,
      label: 'Order Updates',
      subtitle: 'Track progress, delivery estimates, and contact your baker',
    },
    {
      icon: <ShoppingBag size={19} color="#6E3FA3" />,
      label: 'My Orders',
      subtitle: 'Track and manage your pastry orders',
    },
    {
      icon: <Bookmark size={19} color="#6E3FA3" fill="#6E3FA3" />,
      label: 'Saved Items',
      subtitle: 'View your bookmarked pastries and cakes',
    },
    {
      icon: <CreditCard size={19} color="#6E3FA3" />,
      label: 'Payment Methods',
      subtitle: 'Visa, MasterCard, Apple Pay',
    },
    {
      icon: <MapPin size={19} color="#6E3FA3" />,
      label: 'Saved Addresses',
      subtitle: 'Home, office and event delivery sites',
    },
    {
      icon: <Shield size={19} color="#6E3FA3" />,
      label: 'Settings & Security',
      subtitle: 'Password, notifications, and privacy controls',
    },
    {
      icon: <Headphones size={19} color="#6E3FA3" />,
      label: 'Help Center & Support',
      subtitle: 'FAQs, contact chat, baker policies',
    },
  ];

  const renderSubScreenContent = () => {
    switch (activeSubScreen) {
      case 'Order Updates':
        return (
          <View style={styles.subContent}>
            <View style={styles.orderUpdatesToolbar}>
              <Text style={styles.orderUpdatesIntro}>Refresh to check the latest updates from your bakers.</Text>
              <Pressable
                onPress={fetchMyOrders}
                disabled={loadingOrders}
                style={styles.orderUpdatesRefresh}
                accessibilityLabel="Refresh order updates"
              >
                {loadingOrders ? (
                  <ActivityIndicator size="small" color="#7046A5" />
                ) : (
                  <RefreshCw size={15} color="#7046A5" />
                )}
              </Pressable>
            </View>

            {orderUpdatesError ? (
              <View style={styles.orderUpdatesError}>
                <Text style={styles.orderUpdatesErrorText}>{orderUpdatesError}</Text>
                <Pressable onPress={fetchMyOrders} disabled={loadingOrders}>
                  <Text style={styles.orderUpdatesRetry}>Try again</Text>
                </Pressable>
              </View>
            ) : null}

            {loadingOrders && orders.length === 0 ? (
              <ActivityIndicator size="large" color="#7046A5" style={{ marginVertical: 28 }} />
            ) : orders.length === 0 ? (
              <View style={styles.orderUpdatesEmpty}>
                <Truck size={32} color="#817B8D" />
                <Text style={styles.orderUpdatesEmptyTitle}>No order updates yet</Text>
                <Text style={styles.orderUpdatesEmptyText}>Your order progress will appear here after you place an order.</Text>
              </View>
            ) : (
              orders.map((order, orderIndex) => (
                <View key={order._id || order.id || orderIndex} style={styles.orderUpdateCard}>
                  <View style={styles.orderHeader}>
                    <Text style={styles.orderId}>
                      Order #{String(order._id || order.id || '').slice(-6) || '—'}
                    </Text>
                    <Text style={styles.orderUpdatesPayment}>
                      Payment {String(order.paymentStatus || 'pending').replaceAll('_', ' ')}
                    </Text>
                  </View>
                  <Text style={styles.orderUpdatesPlaced}>Placed {formatOrderDate(order.createdAt)}</Text>

                  {(Array.isArray(order.items) ? order.items : []).map((item: any, itemIndex: number) => {
                    const status = getOrderItemStatus(order, item);
                    const currentStep = getOrderStatusStep(status);
                    const baker = item.shopOwner || item.product?.shopOwner;
                    const bakerName = baker?.name || item.baker || 'Your baker';
                    const estimatedDeliveryAt = item.estimatedDeliveryAt;
                    const isCancelled = status === 'cancelled';

                    return (
                      <View key={item._id || item.id || itemIndex} style={styles.orderUpdateItem}>
                        <Text style={styles.orderUpdateItemName}>{item.title || item.name || 'Bakery item'}</Text>
                        <View style={styles.orderUpdateStatus}>
                          <Text style={styles.orderUpdateBaker}>{bakerName}</Text>
                          <Text style={[styles.orderUpdateStatusText, isCancelled && styles.orderUpdateCancelled]}>
                            {status.replaceAll('_', ' ')}
                          </Text>
                        </View>

                        {isCancelled ? (
                          <Text style={styles.orderUpdateCancelledMessage}>This item was cancelled.</Text>
                        ) : (
                          <View style={styles.orderProgressList}>
                            {ORDER_PROGRESS_STEPS.map((step, stepIndex) => {
                              const complete = stepIndex <= currentStep;
                              return (
                                <View key={step} style={styles.orderProgressRow}>
                                  <View style={[styles.orderProgressDot, complete && styles.orderProgressDotComplete]} />
                                  <Text style={[styles.orderProgressLabel, complete && styles.orderProgressLabelComplete]}>
                                    {status === 'ready_for_pickup' && stepIndex === 3 ? 'Ready for pickup' : step}
                                  </Text>
                                </View>
                              );
                            })}
                          </View>
                        )}

                        <View style={styles.orderUpdateEta}>
                          <Text style={styles.orderUpdateEtaLabel}>Estimated delivery</Text>
                          <Text style={styles.orderUpdateEtaValue}>
                            {estimatedDeliveryAt ? formatOrderDate(estimatedDeliveryAt) : 'Waiting for your baker to share an estimate'}
                          </Text>
                        </View>

                        <Pressable onPress={() => contactBaker(item)} style={styles.orderUpdateContact}>
                          <Phone size={14} color="#7046A5" />
                          <Text style={styles.orderUpdateContactText}>Contact {bakerName}</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ))
            )}
          </View>
        );

      case 'My Orders':
        if (loadingOrders) {
          return (
            <View style={[styles.subContent, { paddingVertical: 40, alignItems: 'center' }]}>
              <ActivityIndicator size="large" color="#7046A5" />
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
                <Text style={[styles.orderDate, { color: '#EEE8F5' }]}>
                  Scheduled Delivery: {activeOrder.createdAt ? new Date(activeOrder.createdAt).toLocaleDateString() : 'Today'}
                </Text>
                <View style={[styles.orderPriceRow, { borderTopColor: 'rgba(255,255,255,0.2)' }]}>
                  <Text style={[styles.orderPriceLabel, { color: '#EEE8F5' }]}>Total Price</Text>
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
                    <CheckCircle size={10} color="#2E9E5B" style={{ marginRight: 4 }} />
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
                    <CheckCircle size={10} color="#2E9E5B" style={{ marginRight: 4 }} />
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
              <ActivityIndicator size="large" color="#7046A5" />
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
                      <Trash2 size={14} color="#E5484D" style={{ marginRight: 6 }} />
                      <Text style={{ color: '#E5484D', fontSize: 12, fontWeight: '700', fontFamily: 'serif' }}>
                        Remove
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}

            {wishlist.length === 0 && (
              <View style={styles.emptyCartContainer}>
                <Bookmark size={48} color="#817B8D" style={styles.emptyIcon} />
                <Text style={styles.emptyCartTitle}>No saved items yet</Text>
                <Text style={styles.emptyCartSubtitle}>
                  Explore products and tap bookmark to add them to your wishlist!
                </Text>
              </View>
            )}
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
                <Pencil size={14} color="#7046A5" />
                <Text style={styles.addressActionText}>Edit</Text>
              </Pressable>
            </View>

            {loadingPaymentMethods && paymentMethods.length === 0 ? (
              <ActivityIndicator size="large" color="#7046A5" style={{ marginVertical: 28 }} />
            ) : (
              paymentMethods.map((pm, idx) => (
                <View key={pm.id || idx} style={[styles.paymentCard, { backgroundColor: pm.brand === 'VISA' ? '#3A275C' : '#7046A5' }]}>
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
                <ActivityIndicator size="small" color="#7046A5" style={{ marginRight: 8 }} />
              ) : (
                <Plus size={16} color="#7046A5" style={{ marginRight: 6 }} />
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
                    <Pencil size={14} color="#7046A5" />
                    <Text style={styles.addressActionText}>Edit</Text>
                  </Pressable>
                  <Pressable onPress={() => removeAddress(addr, idx)} style={styles.addressActionButton}>
                    <Trash2 size={14} color="#E5484D" />
                    <Text style={[styles.addressActionText, { color: '#E5484D' }]}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            ))}

            <Pressable style={styles.addNewBtn} onPress={openNewAddressForm}>
              <Plus size={16} color="#7046A5" style={{ marginRight: 6 }} />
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
                  trackColor={{ false: '#EEE8F5', true: '#7046A5' }}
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
                  trackColor={{ false: '#EEE8F5', true: '#7046A5' }}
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
                  trackColor={{ false: '#EEE8F5', true: '#7046A5' }}
                />
              </View>
            </View>

            <Text style={styles.subSectionTitle}>Security Access</Text>
            <Pressable style={styles.actionRowCard} onPress={() => setPasswordModalVisible(true)}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Shield size={16} color="#7046A5" style={{ marginRight: 12 }} />
                <Text style={styles.actionRowLabel}>Change Account Password</Text>
              </View>
              <ChevronRight size={14} color="#817B8D" />
            </Pressable>

            <Pressable
              style={[styles.actionRowCard, styles.dangerActionRowCard]}
              onPress={() => {
                setDeleteAccountPassword('');
                setDeleteAccountModalVisible(true);
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Trash2 size={16} color="#E5484D" style={{ marginRight: 12 }} />
                <Text style={[styles.actionRowLabel, styles.dangerActionRowLabel]}>Delete My Account</Text>
              </View>
              <ChevronRight size={14} color="#E5484D" />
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
                <MessageSquare size={16} color="#7046A5" style={{ marginRight: 6 }} />
                <Text style={styles.supportBtnText}>Chat with Chef Remy</Text>
              </Pressable>
              <Pressable style={[styles.supportBtn, { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#EEE8F5' }]}>
                <Phone size={16} color="#7046A5" style={{ marginRight: 6 }} />
                <Text style={[styles.supportBtnText, { color: '#7046A5' }]}>Call Us</Text>
              </Pressable>
            </View>
          </View>
        );

      default:
        return null;
    }
  };

  return (
    <LinearGradient
      colors={activeSubScreen === null ? ['#FAF6FF', '#F3EAFB', '#ECE0FA'] : ['#FAF8FC', '#FAF8FC']}
      style={styles.container}
    >
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        bounces={true}
        showsVerticalScrollIndicator={false}
      >
        {activeSubScreen === null ? (
          <LinearGradient
            colors={['#4E2287', '#7A3CC0', '#632DA8']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroHeader}
          >
            {/* Subtle decorative doodles matching the reference header */}
            <View style={styles.heroChefDoodle}>
              <ChefHat size={26} color="rgba(255,255,255,0.72)" strokeWidth={1.6} />
            </View>
            <View style={styles.heroHeartCenter}>
              <Heart size={20} color="rgba(255,255,255,0.58)" strokeWidth={1.7} />
            </View>
            <View style={styles.heroHeartRight}>
              <Heart size={18} color="rgba(255,255,255,0.55)" strokeWidth={1.7} />
            </View>
            <View style={styles.heroCupcakeGlow} />

            <View style={styles.heroContentRow}>
              <View style={styles.heroTextCol}>
                <Text style={styles.heroEyebrow}>Welcome back</Text>
                <Text style={styles.heroTitle}>My Profile</Text>
                <Svg width={152} height={9} viewBox="0 0 152 9" style={styles.heroUnderline}>
                  <Path
                    d="M2 5.5 C46 1.5, 102 1.8, 150 5.2"
                    stroke="rgba(255,255,255,0.88)"
                    strokeWidth={2.8}
                    strokeLinecap="round"
                    fill="none"
                  />
                </Svg>
                <Text style={styles.heroSubtitle}>
                  Manage your orders, addresses and preferences
                </Text>
              </View>
              <Image
                source={profileCupcakeImg}
                style={styles.heroCupcake}
                contentFit="contain"
              />
            </View>

            <Svg
              width="100%"
              height={34}
              viewBox="0 0 400 34"
              preserveAspectRatio="none"
              style={styles.heroWave}
            >
              <Path
                d="M0 4 C95 34, 305 34, 400 4 L400 34 L0 34 Z"
                fill="#F9F5FF"
              />
            </Svg>
          </LinearGradient>
        ) : (
          <BakeryHeader
            eyebrow="My Profile"
            title={activeSubScreen}
            left={
              <Pressable
                onPress={() => setActiveSubScreen(null)}
                style={headerIconStyle}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <ArrowLeft size={18} color="#ffffff" />
              </Pressable>
            }
          />
        )}

        {activeSubScreen === null ? (
          <>
            {/* User Card */}
            <LinearGradient
              colors={['#FFFFFF', '#FBF7FF']}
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
                <LinearGradient
                  colors={['#CFAFF7', '#9E55E8']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.avatarRing}
                >
                  <View style={styles.avatarInnerRing}>
                    {userAvatar ? (
                      <Image source={{ uri: userAvatar }} style={styles.avatar} contentFit="cover" />
                    ) : (
                      <View style={[styles.avatar, styles.avatarFallback]}>
                        <Text style={styles.avatarInitials}>{userInitials || 'MA'}</Text>
                      </View>
                    )}
                  </View>
                </LinearGradient>
                <View style={styles.avatarCamera}>
                  {loadingAvatar ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Camera size={12} color="#ffffff" />
                  )}
                </View>
              </Pressable>

              <View style={styles.userInfo}>
                <Text style={styles.userName} numberOfLines={1}>{userName}</Text>
                <View style={styles.userEmailRow}>
                  <Mail size={13} color="#6E3FA3" style={{ marginRight: 6 }} />
                  <Text style={styles.userEmail} numberOfLines={1}>{userEmail}</Text>
                </View>
                {loadingProfile && (
                  <View style={styles.profileSync}>
                    <ActivityIndicator size="small" color="#7046A5" />
                    <Text style={styles.profileSyncText}>Syncing your profile</Text>
                  </View>
                )}
              </View>

              <Pressable
                onPress={openEditProfileModal}
                style={styles.editPillBtn}
                accessibilityRole="button"
                accessibilityLabel="Edit profile"
              >
                <Pencil size={13} color="#6B3FA0" style={{ marginRight: 5 }} />
                <Text style={styles.editPillText}>Edit</Text>
              </Pressable>
            </LinearGradient>

            {/* Profile Options List */}
            <View style={styles.menuContainer}>
              {menuItems.map((item, idx) => (
                <View key={item.label}>
                  <Pressable
                    style={styles.menuItem}
                    onPress={() => setActiveSubScreen(item.label)}
                  >
                    <View style={styles.menuIconCircle}>{item.icon}</View>
                    <View style={styles.menuTextContainer}>
                      <Text style={styles.menuLabel}>{item.label}</Text>
                      <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
                    </View>
                    <ChevronRight size={17} color="#5A338D" />
                  </Pressable>
                  {idx < menuItems.length - 1 && <View style={styles.menuDivider} />}
                </View>
              ))}
            </View>

            {/* Promo Banner Card */}
            <LinearGradient
              colors={['#F7EFFF', '#EDE0FC']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.promoCard}
            >
              <Image
                source={profileGiftImg}
                style={styles.promoGiftImage}
                contentFit="contain"
              />
              <View style={styles.promoVerticalDivider} />
              <View style={styles.promoTextWrap}>
                <Text style={styles.promoTitle}>Baking is better together!</Text>
                <Text style={styles.promoSubtitle}>Get special deals and offers</Text>
              </View>
              <Pressable
                onPress={() => router.push('/products')}
                style={styles.promoExploreBtn}
                accessibilityRole="button"
                accessibilityLabel="Explore special deals and offers"
              >
                <Text style={styles.promoExploreText}>Explore</Text>
                <ChevronRight size={14} color="#4B2A7B" style={{ marginLeft: 2 }} />
              </Pressable>
            </LinearGradient>

            {/* Log Out Button */}
            <Pressable onPress={onLogout} style={styles.logoutBtn}>
              <LogOut size={16} color="#E5484D" style={styles.logoutIcon} />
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
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.formTitle}>Add payment method</Text>
              <Text style={styles.formSubtitle}>
                Enter your card and contact details. First and last name are optional.
              </Text>
              <View style={styles.nameInputRow}>
                <TextInput
                  style={[styles.formInput, styles.nameInput]}
                  placeholder="First name (optional)"
                  value={paymentDetailsDraft.firstName}
                  onChangeText={(firstName) => setPaymentDetailsDraft({ ...paymentDetailsDraft, firstName })}
                  autoComplete="given-name"
                />
                <TextInput
                  style={[styles.formInput, styles.nameInput]}
                  placeholder="Last name (optional)"
                  value={paymentDetailsDraft.lastName}
                  onChangeText={(lastName) => setPaymentDetailsDraft({ ...paymentDetailsDraft, lastName })}
                  autoComplete="family-name"
                />
              </View>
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
              <Text style={styles.cardFieldLabel}>Card number, expiry date, and CVC</Text>
              <ProfileCardField
                ref={paymentCardFormRef}
                countryCode={getStripeCountryCode(
                  (addresses.find((address) => address.isPrimary) || addresses[0])?.country,
                )}
                onCompleteChange={(complete, postalCode) => {
                  setCardDetailsComplete(complete);
                  setCardPostalCode(postalCode || '');
                }}
              />
              <Text style={styles.billingDetailsNote}>
                Billing name and address use your account and saved address. Card details go directly to Stripe and are never stored by BakeCraft.
              </Text>
              <Text style={styles.privacyNote}>
                CNIC is optional, encrypted in your account, and never sent to Stripe.
              </Text>
            </ScrollView>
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
                  <Text style={styles.modalSaveText}>Save payment method</Text>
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
                  trackColor={{ false: '#EEE8F5', true: '#7046A5' }}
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

      <Modal
        visible={deleteAccountModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!deletingAccount) setDeleteAccountModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Delete my account</Text>
            <Text style={styles.formSubtitle}>
              This permanently deletes your account and saved profile data. Enter your password to confirm.
            </Text>
            <TextInput
              style={styles.formInput}
              placeholder="Current password"
              value={deleteAccountPassword}
              onChangeText={setDeleteAccountPassword}
              secureTextEntry
              autoComplete="current-password"
              editable={!deletingAccount}
            />
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalButton, styles.modalCancelButton]}
                onPress={() => {
                  setDeleteAccountModalVisible(false);
                  setDeleteAccountPassword('');
                }}
                disabled={deletingAccount}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalButton, styles.modalDeleteButton]}
                onPress={deleteAccount}
                disabled={deletingAccount}
              >
                {deletingAccount ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.modalSaveText}>Delete account</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        visible={editProfileModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!savingProfile) setEditProfileModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Edit profile</Text>
            <Text style={styles.formSubtitle}>Update your display name and contact phone number.</Text>
            <TextInput
              style={styles.formInput}
              placeholder="Full name"
              value={profileDraft.name}
              onChangeText={(name) => setProfileDraft({ ...profileDraft, name })}
              autoComplete="name"
              editable={!savingProfile}
            />
            <TextInput
              style={styles.formInput}
              placeholder="Phone number (optional)"
              value={profileDraft.phone}
              onChangeText={(phone) => setProfileDraft({ ...profileDraft, phone })}
              keyboardType="phone-pad"
              autoComplete="tel"
              editable={!savingProfile}
            />
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalButton, styles.modalCancelButton]}
                onPress={() => setEditProfileModalVisible(false)}
                disabled={savingProfile}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalButton, styles.modalSaveButton]}
                onPress={saveProfileDetails}
                disabled={savingProfile}
              >
                {savingProfile ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.modalSaveText}>Save</Text>}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF6FF',
  },
  scrollContainer: {
    flexGrow: 1,
    width: '100%',
  },
  heroHeader: {
    paddingTop: 22,
    paddingBottom: 42,
    position: 'relative',
    overflow: 'hidden',
  },
  heroChefDoodle: {
    position: 'absolute',
    top: 14,
    left: 16,
    transform: [{ rotate: '-18deg' }],
    opacity: 0.9,
  },
  heroHeartCenter: {
    position: 'absolute',
    top: 14,
    left: '52%',
    transform: [{ rotate: '12deg' }],
  },
  heroHeartRight: {
    position: 'absolute',
    top: 18,
    right: 16,
    transform: [{ rotate: '-8deg' }],
  },
  heroCupcakeGlow: {
    position: 'absolute',
    right: -10,
    top: 12,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(201, 152, 255, 0.22)',
  },
  heroContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 26,
    paddingRight: 10,
  },
  heroTextCol: {
    flex: 1,
    paddingRight: 8,
    paddingTop: 8,
  },
  heroEyebrow: {
    fontSize: 15,
    color: '#F4ECFF',
    fontFamily: 'serif',
    fontStyle: 'italic',
    marginBottom: 2,
    paddingLeft: 16,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'serif',
    letterSpacing: 0.2,
  },
  heroUnderline: {
    marginTop: 2,
    marginBottom: 8,
  },
  heroSubtitle: {
    fontSize: 12.5,
    lineHeight: 17,
    color: '#EAE0FA',
    fontFamily: 'serif',
    fontStyle: 'italic',
    maxWidth: 210,
  },
  heroCupcake: {
    width: 124,
    height: 136,
    marginBottom: -10,
  },
  heroWave: {
    position: 'absolute',
    left: 0,
    bottom: -1,
  },
  profileCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 4,
    marginHorizontal: 16,
    marginTop: -12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  avatarRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInnerRing: {
    width: 63,
    height: 63,
    borderRadius: 31.5,
    backgroundColor: '#ffffff',
    padding: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPressable: {
    width: 68,
    height: 68,
    marginRight: 14,
  },
  avatarCamera: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#7046A5',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallback: {
    backgroundColor: '#7046A5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  profileSync: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
  },
  profileSyncText: {
    color: '#7046A5',
    fontSize: 11,
    fontFamily: 'serif',
  },
  userInfo: {
    flex: 1,
    paddingRight: 8,
  },
  userName: {
    fontSize: 18.5,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
  },
  userEmailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  userEmail: {
    flex: 1,
    fontSize: 12.5,
    color: '#5C5470',
    fontFamily: 'serif',
  },
  editPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3EAFF',
    borderWidth: 1,
    borderColor: '#E2D0F8',
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
    shadowColor: '#5B2D90',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 1,
  },
  editPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#4B2A7B',
    fontFamily: 'serif',
  },
  menuContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EFE6FA',
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.09,
    shadowRadius: 16,
    elevation: 4,
    marginHorizontal: 16,
    paddingVertical: 6,
    marginBottom: 16,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  menuDivider: {
    height: 1,
    backgroundColor: '#F3EDF9',
    marginLeft: 74,
    marginRight: 18,
  },
  menuIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#EFE4FC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  menuTextContainer: {
    flex: 1,
    paddingRight: 8,
  },
  menuLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#221B38',
    fontFamily: 'serif',
  },
  menuSubtitle: {
    fontSize: 12,
    color: '#6E6782',
    fontFamily: 'serif',
    marginTop: 2,
  },
  promoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E4D2FA',
    shadowColor: '#4E2A84',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    marginHorizontal: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  promoGiftImage: {
    width: 52,
    height: 52,
  },
  promoVerticalDivider: {
    width: 1,
    height: 36,
    backgroundColor: '#D8C2F0',
    marginHorizontal: 12,
  },
  promoTextWrap: {
    flex: 1,
    paddingRight: 8,
  },
  promoTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#241C3B',
    fontFamily: 'serif',
  },
  promoSubtitle: {
    fontSize: 11.5,
    color: '#5E5476',
    fontFamily: 'serif',
    marginTop: 2,
  },
  promoExploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1.5,
    borderColor: '#7B42BC',
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  promoExploreText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#4B2A7B',
    fontFamily: 'serif',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 241, 241, 0.92)',
    borderWidth: 1,
    borderColor: '#ffd8d8',
    borderRadius: 16,
    marginHorizontal: 16,
    height: 46,
  },
  logoutIcon: {
    marginRight: 8,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#E5484D',
    fontFamily: 'serif',
  },
  subContent: {
    paddingHorizontal: 18,
  },
  orderUpdatesToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  orderUpdatesIntro: {
    flex: 1,
    color: '#817B8D',
    fontSize: 12,
    fontFamily: 'serif',
  },
  orderUpdatesRefresh: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EEE8F5',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  orderUpdatesError: {
    borderWidth: 1,
    borderColor: '#F3C6C6',
    backgroundColor: '#FFF5F5',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  orderUpdatesErrorText: {
    color: '#B42318',
    fontSize: 12,
    fontFamily: 'serif',
  },
  orderUpdatesRetry: {
    color: '#7046A5',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
  },
  orderUpdatesEmpty: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  orderUpdatesEmptyTitle: {
    color: '#292536',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'serif',
    marginTop: 12,
  },
  orderUpdatesEmptyText: {
    color: '#817B8D',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    fontFamily: 'serif',
    marginTop: 5,
  },
  subSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
    marginTop: 10,
    marginBottom: 16,
  },
  orderCardActive: {
    backgroundColor: '#7046A5',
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
    color: '#292536',
    fontFamily: 'serif',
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
    fontFamily: 'serif',
  },
  orderItemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#292536',
    fontFamily: 'serif',
    marginBottom: 6,
  },
  orderDate: {
    fontSize: 12,
    color: '#817B8D',
    fontFamily: 'serif',
    marginBottom: 16,
  },
  orderPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#EEE8F5',
    paddingTop: 12,
  },
  orderPriceLabel: {
    fontSize: 12,
    color: '#817B8D',
    fontFamily: 'serif',
  },
  orderPriceValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#7046A5',
    fontFamily: 'serif',
  },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#F1ECF5',
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
    padding: 16,
    marginBottom: 16,
  },
  orderUpdateCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F1ECF5',
    padding: 16,
    marginBottom: 14,
  },
  orderUpdatesPayment: {
    color: '#7046A5',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  orderUpdatesPlaced: {
    color: '#817B8D',
    fontSize: 11,
    fontFamily: 'serif',
    marginTop: -4,
  },
  orderUpdateItem: {
    borderTopWidth: 1,
    borderTopColor: '#EEE8F5',
    marginTop: 12,
    paddingTop: 12,
  },
  orderUpdateItemName: {
    color: '#292536',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  orderUpdateStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  orderUpdateBaker: {
    color: '#817B8D',
    fontSize: 11,
    fontFamily: 'serif',
  },
  orderUpdateStatusText: {
    color: '#7046A5',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  orderUpdateCancelled: {
    color: '#E5484D',
  },
  orderUpdateCancelledMessage: {
    color: '#E5484D',
    fontSize: 12,
    marginTop: 10,
  },
  orderProgressList: {
    marginTop: 12,
  },
  orderProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 24,
  },
  orderProgressDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#D8D1E2',
    backgroundColor: '#ffffff',
    marginRight: 9,
  },
  orderProgressDotComplete: {
    borderColor: '#7046A5',
    backgroundColor: '#7046A5',
  },
  orderProgressLabel: {
    color: '#A7A1B1',
    fontSize: 11,
    fontFamily: 'serif',
  },
  orderProgressLabelComplete: {
    color: '#4E3A67',
    fontWeight: '600',
  },
  orderUpdateEta: {
    borderRadius: 10,
    backgroundColor: '#FAF8FC',
    padding: 10,
    marginTop: 12,
  },
  orderUpdateEtaLabel: {
    color: '#817B8D',
    fontSize: 10,
    fontWeight: '600',
  },
  orderUpdateEtaValue: {
    color: '#292536',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  orderUpdateContact: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginTop: 10,
  },
  orderUpdateContactText: {
    color: '#7046A5',
    fontSize: 11,
    fontWeight: '700',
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
    color: '#2E9E5B',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'serif',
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
    fontFamily: 'serif',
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
    borderColor: '#EEE8F5',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  paymentContactInfo: {
    flex: 1,
    paddingRight: 12,
  },
  paymentContactTitle: {
    color: '#292536',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'serif',
    marginBottom: 4,
  },
  paymentContactText: {
    color: '#817B8D',
    fontSize: 12,
    fontFamily: 'serif',
    marginTop: 2,
  },
  paymentDetailsEdit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    padding: 6,
  },
  paymentEmptyText: {
    color: '#817B8D',
    fontSize: 13,
    fontFamily: 'serif',
    textAlign: 'center',
    marginVertical: 18,
  },
  addNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEE8F5',
    borderRadius: 14,
    height: 48,
    marginTop: 8,
  },
  addNewText: {
    color: '#7046A5',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  addressCard: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#F1ECF5',
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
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
    color: '#292536',
    fontFamily: 'serif',
  },
  addressPrimaryLabel: {
    fontSize: 10,
    color: '#7046A5',
    backgroundColor: '#EEE8F5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    fontWeight: '600',
  },
  addressText: {
    fontSize: 13,
    color: '#817B8D',
    fontFamily: 'serif',
    marginTop: 2,
  },
  addressActions: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1ECF5',
  },
  addressActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addressActionText: {
    color: '#7046A5',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  settingsCard: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#F1ECF5',
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1ECF5',
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#292536',
    fontFamily: 'serif',
  },
  settingSubtitle: {
    fontSize: 11,
    color: '#817B8D',
    fontFamily: 'serif',
    marginTop: 2,
  },
  actionRowCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    padding: 16,
  },
  actionRowLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#292536',
    fontFamily: 'serif',
  },
  dangerActionRowCard: {
    marginTop: 12,
    backgroundColor: '#fff1f1',
    borderColor: '#ffd8d8',
  },
  dangerActionRowLabel: {
    color: '#E5484D',
  },
  faqCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    padding: 16,
    marginBottom: 12,
  },
  faqQuestion: {
    fontSize: 14,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
    marginBottom: 6,
  },
  faqAnswer: {
    fontSize: 12,
    color: '#817B8D',
    fontFamily: 'serif',
    lineHeight: 18,
  },
  supportBtn: {
    flex: 1,
    flexDirection: 'row',
    height: 48,
    borderRadius: 14,
    backgroundColor: '#EEE8F5',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  supportBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#7046A5',
    fontFamily: 'serif',
  },
  cartCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEE8F5',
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
    color: '#292536',
    fontFamily: 'serif',
  },
  itemAuthor: {
    fontSize: 11,
    color: '#817B8D',
    fontFamily: 'serif',
    marginTop: 2,
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#7046A5',
    fontFamily: 'serif',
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
    color: '#292536',
    fontFamily: 'serif',
  },
  emptyCartSubtitle: {
    fontSize: 12,
    color: '#817B8D',
    fontFamily: 'serif',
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
    color: '#292536',
    fontFamily: 'serif',
    marginBottom: 8,
  },
  formSubtitle: {
    fontSize: 12,
    color: '#817B8D',
    fontFamily: 'serif',
    marginBottom: 14,
  },
  privacyNote: {
    color: '#817B8D',
    fontSize: 11,
    lineHeight: 16,
    fontFamily: 'serif',
    marginTop: 12,
  },
  formInput: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    borderRadius: 12,
    paddingHorizontal: 14,
    marginTop: 10,
    color: '#292536',
    fontFamily: 'serif',
  },
  nameInputRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  nameInput: {
    flex: 1,
    marginTop: 0,
  },
  cardFieldLabel: {
    color: '#292536',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'serif',
    marginTop: 16,
  },
  billingDetailsNote: {
    color: '#817B8D',
    fontSize: 11,
    lineHeight: 16,
    fontFamily: 'serif',
    marginTop: 12,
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
    backgroundColor: '#F1ECF5',
  },
  modalSaveButton: {
    backgroundColor: '#7046A5',
  },
  modalDeleteButton: {
    backgroundColor: '#E5484D',
  },
  modalCancelText: {
    color: '#7046A5',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  modalSaveText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'serif',
  },
});
