import { apiClient } from '@/services/apiClient';
import { useAppStore } from '@/store/useAppStore';
import { formatCurrency } from '@/constants/currency';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import {
  ArrowLeft,
  Check,
  Eye,
  Minus,
  Plus,
  RefreshCw,
} from 'lucide-react-native';
import { BakeryHeader, headerIconStyle } from '@/components/BakeryHeader';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface CustomizeScreenProps {
  onBack?: () => void;
  showBack?: boolean;
}

export default function CustomizeScreen({ onBack, showBack = false }: CustomizeScreenProps) {
  const router = useRouter();
  const { addToCart, setToastMessage } = useAppStore();
  // Option selections
  const [activeStep, setActiveStep] = useState('Size & Shape');
  const [size, setSize] = useState('8"');
  const [shape, setShape] = useState('Round');
  const [tiers, setTiers] = useState(2);
  const [flavor, setFlavor] = useState('Vanilla Bean');
  const [message, setMessage] = useState('Happy Birthday, Emma!');

  // Toppings multi-select
  const [toppings, setToppings] = useState<string[]>(['Sprinkles', 'Edible Flowers']);

  const toggleTopping = (name: string) => {
    if (toppings.includes(name)) {
      setToppings(toppings.filter((t) => t !== name));
    } else {
      setToppings([...toppings, name]);
    }
  };

  // Pricing calculations
  const getPrice = () => {
    let base = 40;

    // Size cost
    if (size === '8"') base += 10;
    else if (size === '10"') base += 20;
    else if (size === '12"') base += 30;

    // Tiers cost
    base += (tiers - 1) * 15;

    // Toppings cost
    base += toppings.length * 4;

    return base;
  };

  const handleCustomRequestSubmit = async () => {
    try {
      await apiClient.post('/customizations/request', {
        flavor,
        size,
        tiers,
        shape,
        toppings,
        message,
        description: message ? `Custom Cake Message: "${message}"` : 'Custom Cake Order',
      });
    } catch (err: any) {
      console.warn('Backend custom request submission fallback:', err?.message);
    } finally {
      addToCart({
        id: `custom:${Date.now()}`,
        title: `Custom ${shape} Cake (${size}, ${flavor})`,
        price: getPrice(),
        image: '',
        bakerName: 'BakeCraft',
      });
      setToastMessage('Custom cake added to your cart');
      Alert.alert('Added to Cart', `Your custom ${tiers}-tier ${flavor} cake (${size}) has been added to your cart.`);
    }
  };

  const handleReset = () => {
    setActiveStep('Size & Shape');
    setSize('8"');
    setShape('Round');
    setTiers(2);
    setFlavor('Vanilla Bean');
    setMessage('Happy Birthday, Emma!');
    setToppings(['Sprinkles', 'Edible Flowers']);
  };

  const handleBack = () => {
    if (onBack) onBack();
    else router.back();
  };

  const totalPrice = getPrice();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />
      <LinearGradient colors={['#FAF6FF', '#F3EAFB', '#ECE0FA']} style={styles.container}>
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          bounces={true}
          showsVerticalScrollIndicator={false}
        >
          <BakeryHeader
            eyebrow="Design your dream cake"
            title="Custom Cakes"
            subtitle="Personalized cake ordering — pick size, flavour & toppings"
            waveColor="#FAF6FF"
            left={
              showBack ? (
                <Pressable
                  onPress={handleBack}
                  style={headerIconStyle}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                >
                  <ArrowLeft size={18} color="#FFFFFF" />
                </Pressable>
              ) : undefined
            }
            right={
              <Pressable
                onPress={handleReset}
                style={headerIconStyle}
                accessibilityRole="button"
                accessibilityLabel="Reset"
              >
                <RefreshCw size={16} color="#ffffff" />
              </Pressable>
            }
          />

        {/* Cake Preview Card */}
        <View style={styles.previewCard}>
          <Image
            source="https://storage.googleapis.com/banani-generated-images/generated-images/0f6702f8-b737-4daf-8304-68d14358b2a8.jpg"
            style={styles.previewImage}
            contentFit="cover"
          />
          <Pressable style={styles.previewBtn}>
            <Eye size={14} color="#7046A5" style={styles.previewBtnIcon} />
            <Text style={styles.previewBtnText}>Preview</Text>
          </Pressable>
        </View>

        {/* Steps Horizontal Pill Row */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stepsContainer}
        >
          {['Size & Shape', 'Flavors', 'Toppings', 'Message'].map((step) => {
            const isActive = activeStep === step;
            return (
              <Pressable
                key={step}
                onPress={() => setActiveStep(step)}
                style={[
                  styles.stepPill,
                  {
                    backgroundColor: isActive ? '#7046A5' : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.stepText,
                    { color: isActive ? '#ffffff' : '#817B8D' },
                  ]}
                >
                  {step}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Customization Details Block */}
        <View style={styles.contentBody}>

          {/* Size Section */}
          <Text style={styles.sectionTitle}>Size</Text>
          <View style={styles.optionsRow}>
            {['6"', '8"', '10"', '12"'].map((val) => {
              const isActive = size === val;
              return (
                <Pressable
                  key={val}
                  onPress={() => setSize(val)}
                  style={[
                    styles.optionGridBtn,
                    {
                      backgroundColor: isActive ? '#7046A5' : '#ffffff',
                      borderColor: isActive ? '#7046A5' : '#EEE8F5',
                    },
                  ]}
                >
                  <Text style={[styles.optionGridBtnText, { color: isActive ? '#ffffff' : '#7046A5' }]}>
                    {val}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Shape Section */}
          <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Shape</Text>
          <View style={styles.optionsRow}>
            {['Round', 'Square', 'Heart', 'Hexagon'].map((val) => {
              const isActive = shape === val;
              return (
                <Pressable
                  key={val}
                  onPress={() => setShape(val)}
                  style={[
                    styles.optionGridBtn,
                    {
                      backgroundColor: isActive ? '#7046A5' : '#ffffff',
                      borderColor: isActive ? '#7046A5' : '#EEE8F5',
                    },
                  ]}
                >
                  <Text style={[styles.optionGridBtnText, { color: isActive ? '#ffffff' : '#817B8D' }]}>
                    {val}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Tiers Section */}
          <View style={styles.tiersRow}>
            <Text style={styles.sectionTitle}>Tiers</Text>
            <View style={styles.counterRow}>
              <Pressable
                onPress={() => setTiers((prev) => (prev > 1 ? prev - 1 : 1))}
                style={styles.counterBtn}
              >
                <Minus size={16} color="#817B8D" />
              </Pressable>
              <Text style={styles.counterValue}>{tiers}</Text>
              <Pressable
                onPress={() => setTiers((prev) => prev + 1)}
                style={styles.counterBtnActive}
              >
                <Plus size={16} color="#ffffff" />
              </Pressable>
            </View>
          </View>

          {/* Flavor Section */}
          <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Flavor</Text>
          <View style={styles.flavorGrid}>
            {['Vanilla Bean', 'Chocolate Fudge', 'Strawberry', 'Lemon Zest', 'Red Velvet', 'Matcha'].map((val) => {
              const isActive = flavor === val;
              return (
                <Pressable
                  key={val}
                  onPress={() => setFlavor(val)}
                  style={[
                    styles.flavorGridBtn,
                    {
                      backgroundColor: isActive ? '#7046A5' : '#ffffff',
                      borderColor: isActive ? '#7046A5' : '#EEE8F5',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.flavorText,
                      { color: isActive ? '#ffffff' : '#817B8D' },
                    ]}
                    numberOfLines={1}
                  >
                    {val}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Toppings Section */}
          <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Toppings</Text>
          <View style={styles.toppingsGrid}>
            {['Sprinkles', 'Fresh Berries', 'Gold Leaf', 'Edible Flowers', 'Macarons', 'Choco Drip'].map((val) => {
              const isActive = toppings.includes(val);
              return (
                <Pressable
                  key={val}
                  onPress={() => toggleTopping(val)}
                  style={[
                    styles.toppingTag,
                    {
                      backgroundColor: isActive ? '#7046A5' : '#ffffff',
                      borderColor: isActive ? '#7046A5' : '#EEE8F5',
                    },
                  ]}
                >
                  {isActive && <Check size={10} color="#ffffff" strokeWidth={3} style={styles.checkIcon} />}
                  <Text style={[styles.toppingTagText, { color: isActive ? '#ffffff' : '#817B8D' }]}>
                    {val}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Frosting Message Section */}
          <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Frosting Message</Text>
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.textInput}
              value={message}
              onChangeText={setMessage}
              maxLength={40}
              placeholder="Enter message on cake..."
              placeholderTextColor="#817B8D"
            />
            <Text style={styles.charCounter}>{message.length}/40</Text>
          </View>
        </View>

        {/* Padding under inputs to make space for bottom sticky footer */}
        <View style={{ height: 260 }} />
      </ScrollView>

      {/* Floating Add to Cart Sticky Footer */}
      <View style={styles.footerStickyCard}>
        <View>
          <Text style={styles.footerPriceLabel}>Total Price</Text>
          <Text style={styles.footerPriceValue}>{formatCurrency(Number(totalPrice))}</Text>
        </View>
        <Pressable onPress={handleCustomRequestSubmit} style={styles.addToCartBtn}>
          <Text style={styles.addToCartBtnText}>Add to Cart</Text>
        </Pressable>
      </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#4D1F86',
  },
  container: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    width: '100%',
  },
  header: {
    backgroundColor: '#7046A5',
    paddingTop: 34,
    paddingBottom: 18,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    marginBottom: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  headerWatermark: {
    position: 'absolute',
    top: -10,
    right: 12,
    opacity: 0.16,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'serif',
  },
  headerIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCard: {
    height: 200,
    marginHorizontal: 18,
    marginTop: 6,
    borderRadius: 24,
    shadowColor: '#3B2952',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.12,
    shadowRadius: 9,
    elevation: 4,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 20,
    backgroundColor: '#EEE8F5',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewBtn: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  previewBtnIcon: {
    marginRight: 4,
  },
  previewBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#7046A5',
    fontFamily: 'DM Sans',
  },
  stepsContainer: {
    paddingHorizontal: 20,
    marginBottom: 20,
    gap: 8,
  },
  stepPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
  },
  stepText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  contentBody: {
    paddingHorizontal: 18,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
    marginBottom: 12,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  optionGridBtn: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionGridBtnText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  tiersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  counterBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#EEE8F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterBtnActive: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#7046A5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'DM Sans',
    width: 16,
    textAlign: 'center',
  },
  flavorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  flavorGridBtn: {
    width: '31%',
    height: 48,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  flavorText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  toppingsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  toppingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  toppingTagText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  checkIcon: {
    marginRight: 4,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEE8F5',
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 48,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: '#292536',
    fontFamily: 'DM Sans',
  },
  charCounter: {
    fontSize: 11,
    color: '#817B8D',
    fontFamily: 'DM Sans',
  },
  footerStickyCard: {
    position: 'absolute',
    bottom: 80, // floats above the bottom navigation bar
    left: 20,
    right: 20,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  footerPriceLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#817B8D',
    fontFamily: 'DM Sans',
  },
  footerPriceValue: {
    fontSize: 22,
    fontWeight: '700',
    color: '#7046A5',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  addToCartBtn: {
    backgroundColor: '#7046A5',
    paddingHorizontal: 24,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addToCartBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
});
