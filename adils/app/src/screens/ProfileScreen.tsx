import { useAppStore } from '@/store/useAppStore';
import { formatCurrency } from '@/constants/currency';
import { Image } from 'expo-image';
import {
  ArrowLeft,
  Battery,
  Bookmark,
  CheckCircle,
  ChevronRight,
  CreditCard,
  HelpCircle,
  LogOut,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  Wifi
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { BakeCraftLogo } from '@/components/BakeCraftLogo';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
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

export default function ProfileScreen({ onLogout }: ProfileScreenProps) {
  const { user, savedItems, toggleSaveItem } = useAppStore();
  const [activeSubScreen, setActiveSubScreen] = useState<string | null>(null);

  // States for preference toggles
  const [sweetness, setSweetness] = useState('Standard');
  const [dietary, setDietary] = useState<string[]>(['Nut-Free']);
  const [notifications, setNotifications] = useState({ push: true, email: false, biometric: true });
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);

  useEffect(() => {
    fetchProfile();
  }, []);

  const [addresses, setAddresses] = useState<any[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);

  const fetchProfile = async () => {
    try {
      setLoadingProfile(true);
      const res = await apiClient.get('/users/profile');
      if (res.data?.data) {
        const profile = res.data.data;
        setAddresses(profile.addresses || []);
        setPaymentMethods(profile.paymentMethods || []);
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
  };

  const updateProfile = async (newProfileData: any) => {
    try {
      const res = await apiClient.put('/users/profile', newProfileData);
      const updatedProfile = res.data?.data || res.data;
      if (updatedProfile.addresses) setAddresses(updatedProfile.addresses);
      if (updatedProfile.paymentMethods) setPaymentMethods(updatedProfile.paymentMethods);
    } catch (err) {
      console.warn('Failed to update profile', err);
    }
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
    }
  }, [activeSubScreen]);

  const fetchWishlist = async () => {
    try {
      setLoadingWishlist(true);
      const res = await apiClient.get('/users/wishlist');
      setWishlist(res.data?.data || []);
    } catch (err) {
      console.warn('Could not fetch wishlist', err);
    } finally {
      setLoadingWishlist(false);
    }
  };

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

  const fetchMyOrders = async () => {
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
  };

  const userName = user?.name || 'Muhammad Adil';
  const userEmail = user?.email || 'Welcome to BakeCraft';
  const userAvatar = user?.avatarUrl;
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
      subtitle: 'Passwords, notifications, notifications',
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
            {paymentMethods.map((pm, idx) => (
              <View key={pm._id || idx} style={[styles.paymentCard, { backgroundColor: pm.brand === 'VISA' ? '#1e1b4b' : '#475569' }]}>
                <View style={styles.paymentCardHeader}>
                  <Text style={styles.cardBrand}>{pm.brand}</Text>
                  <Text style={styles.cardType}>{pm.isPrimary ? 'Primary' : 'Secondary'}</Text>
                </View>
                <Text style={styles.cardNumber}>•••• •••• •••• {pm.last4}</Text>
                <View style={styles.paymentCardFooter}>
                  <Text style={styles.cardHolderName}>{userName.toUpperCase()}</Text>
                  <Text style={styles.cardExpiry}>{pm.expMonth}/{pm.expYear}</Text>
                </View>
              </View>
            ))}

            <Pressable 
              style={styles.addNewBtn}
              onPress={() => {
                const newPm = { brand: Math.random() > 0.5 ? 'VISA' : 'MASTERCARD', last4: Math.floor(1000 + Math.random() * 9000).toString(), expMonth: 12, expYear: 29, isPrimary: paymentMethods.length === 0 };
                updateProfile({ paymentMethods: [...paymentMethods, newPm] });
              }}
            >
              <Plus size={16} color="#5c51f3" style={{ marginRight: 6 }} />
              <Text style={styles.addNewText}>Add Dummy Payment Method</Text>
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
              </View>
            ))}

            <Pressable 
              style={styles.addNewBtn}
              onPress={() => {
                const newAddr = { label: 'New Address', street: '123 Test Ave', city: 'London', zipCode: 'W1T 1JY', country: 'United Kingdom', isPrimary: addresses.length === 0 };
                updateProfile({ addresses: [...addresses, newAddr] });
              }}
            >
              <Plus size={16} color="#5c51f3" style={{ marginRight: 6 }} />
              <Text style={styles.addNewText}>Add Dummy Delivery Address</Text>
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
            <Pressable style={styles.actionRowCard}>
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
                Head to the 'Customize' tab in your bottom bar, specify tiers, flavor profiles, message inscriptions, and select toppings. Pricing adjusts in real time!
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
              {userAvatar ? (
                <Image source={userAvatar} style={styles.avatar} contentFit="cover" />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarInitials}>{userInitials || 'MA'}</Text>
                </View>
              )}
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
    marginRight: 16,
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
});
