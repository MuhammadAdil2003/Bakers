import { apiClient } from '@/services/apiClient';
import { formatCurrency } from '@/constants/currency';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  Calculator,
  Check,
  ChevronDown,
  Download,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface AICalculatorScreenProps {
  onClose: () => void;
}

export default function AICalculatorScreen({ onClose }: AICalculatorScreenProps) {
  // Scaling factors
  const [servings, setServings] = useState(24);
  const [recipe, setRecipe] = useState('Vanilla Sponge');
  const [tiers, setTiers] = useState(3);
  const [shape, setShape] = useState('Round');
  const [size, setSize] = useState('8"');

  // Dietary options
  const [keto, setKeto] = useState(true);
  const [sugarFree, setSugarFree] = useState(false);
  const [glutenFree, setGlutenFree] = useState(false);
  const [allergySafe, setAllergySafe] = useState(true);

  const decrementServings = () => setServings((current) => Math.max(1, current - 1));
  const incrementServings = () => setServings((current) => current + 1);

  // Base values for 24 servings
  const baseIngredients = [
    { name: 'All-Purpose Flour', baseWeight: 320, unit: 'g', ratio: 100, costPerUnit: 0.48 / 320 },
    { name: 'Unsalted Butter', baseWeight: 160, unit: 'g', ratio: 50, costPerUnit: 1.20 / 160 },
    { name: 'Granulated Sugar', baseWeight: 240, unit: 'g', ratio: 75, costPerUnit: 0.36 / 240 },
    { name: 'Large Eggs', baseWeight: 150, unit: 'g', ratio: 47, costPerUnit: 0.80 / 150 },
    { name: 'Whole Milk', baseWeight: 180, unit: 'ml', ratio: 56, costPerUnit: 0.25 / 180 },
    { name: 'Vanilla Extract', baseWeight: 10, unit: 'ml', ratio: 3, costPerUnit: 0.60 / 10 },
    { name: 'Baking Powder', baseWeight: 8, unit: 'g', ratio: 2.5, costPerUnit: 0.05 / 8 },
  ];

  // Scale calculations
  const scalingFactor = servings / 24;

  const scaledIngredients = baseIngredients.map((item) => {
    const weight = Math.round(item.baseWeight * scalingFactor);
    const cost = Number((item.costPerUnit * weight).toFixed(2));
    return {
      name: item.name,
      weight,
      unit: item.unit,
      ratio: item.ratio,
      cost,
    };
  });

  const totalCost = scaledIngredients.reduce((sum, item) => sum + item.cost, 0).toFixed(2);

  const [calculationResult, setCalculationResult] = useState<any>(null);

  const handleCalculatePress = async () => {
    try {
      const res = await apiClient.post('/calculator/calculate', {
        recipe,
        servings,
        tiers,
        shape,
        size,
        keto,
        sugarFree,
        glutenFree,
        allergySafe,
        ingredients: scaledIngredients.map((i) => ({
          name: i.name,
          quantity: i.weight,
          unit: i.unit,
          costPerUnit: i.weight > 0 ? i.cost / i.weight : 0,
        })),
        laborHours: tiers > 1 ? tiers * 2 : 2,
      });

      if (res.data && res.data.data) {
        setCalculationResult(res.data.data);
      } else if (res.data) {
        setCalculationResult(res.data);
      }
    } catch (err: any) {
      console.warn('Backend calculator calculation fallback:', err?.message);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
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
            <Pressable onPress={onClose} style={styles.backButton} hitSlop={12}>
              <ArrowLeft size={20} color="#ffffff" />
            </Pressable>
            <View style={styles.titleInfo}>
              <View style={styles.headerTitleRow}>
                <View style={styles.sparkleIconWrapper}>
                  <Sparkles size={16} color="#7046A5" fill="#7046A5" />
                </View>
                <Text style={styles.headerTitle}>AI Ingredient Calculator</Text>
              </View>
              <Text style={styles.headerSubtitle}>Smart recipe scaling & costing</Text>
            </View>
          </View>

          {/* AI Banner Status */}
          <View style={styles.aiStatusBanner}>
            <Sparkles size={14} color="#7046A5" style={styles.bannerIcon} />
            <Text style={styles.aiStatusText}>AI-powered scaling engine active</Text>
            <View style={styles.statusDot} />
          </View>
        </View>

        {/* Form Body */}
        <View style={styles.contentBody}>
          {/* Base Recipe Selector */}
          <Text style={styles.sectionTitle}>Base Recipe</Text>
          <Pressable style={styles.dropdownTrigger}>
            <Text style={styles.dropdownText}>{recipe}</Text>
            <ChevronDown size={18} color="#817B8D" />
          </Pressable>

          {/* Tiers / Shape / Size Grid */}
          <View style={styles.gridRow}>
            {/* Tiers Column */}
            <View style={styles.gridCol}>
              <Text style={styles.gridLabel}>Tiers</Text>
              <Pressable style={styles.dropdownTriggerSmall}>
                <Text style={styles.dropdownText}>{tiers}</Text>
              </Pressable>
            </View>
            {/* Shape Column */}
            <View style={styles.gridCol}>
              <Text style={styles.gridLabel}>Shape</Text>
              <Pressable style={styles.dropdownTriggerSmall}>
                <Text style={styles.dropdownText}>{shape}</Text>
                <ChevronDown size={14} color="#817B8D" />
              </Pressable>
            </View>
            {/* Size Column */}
            <View style={styles.gridCol}>
              <Text style={styles.gridLabel}>Size</Text>
              <Pressable style={styles.dropdownTriggerSmall}>
                <Text style={styles.dropdownText}>{size}</Text>
                <ChevronDown size={14} color="#817B8D" />
              </Pressable>
            </View>
          </View>

          {/* Servings Counter Row */}
          <View style={styles.servingsCard}>
            <View>
              <Text style={styles.servingsTitle}>Servings</Text>
              <Text style={styles.servingsValue}>{servings} portions</Text>
            </View>
            <View style={styles.counterRow}>
              <Pressable onPress={decrementServings} style={styles.counterBtn}>
                <Minus size={16} color="#817B8D" />
              </Pressable>
              <Pressable onPress={incrementServings} style={styles.counterBtnActive}>
                <Plus size={16} color="#ffffff" />
              </Pressable>
            </View>
          </View>

          {/* Dietary Options */}
          <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Dietary Options</Text>
          <View style={styles.dietaryGrid}>
            {/* Tag 1 */}
            <Pressable
              onPress={() => setKeto(!keto)}
              style={[
                styles.dietaryTag,
                {
                  backgroundColor: keto ? '#7046A5' : '#ffffff',
                  borderColor: keto ? '#7046A5' : '#EEE8F5',
                },
              ]}
            >
              <View style={[styles.dietaryCheckbox, { backgroundColor: keto ? '#7046A5' : 'transparent' }]}>
                {keto && <Check size={10} color="#ffffff" strokeWidth={3} />}
              </View>
              <Text style={[styles.dietaryText, { color: keto ? '#ffffff' : '#817B8D' }]}>Keto-Friendly</Text>
            </Pressable>

            {/* Tag 2 */}
            <Pressable
              onPress={() => setSugarFree(!sugarFree)}
              style={[
                styles.dietaryTag,
                {
                  backgroundColor: sugarFree ? '#7046A5' : '#ffffff',
                  borderColor: sugarFree ? '#7046A5' : '#EEE8F5',
                },
              ]}
            >
              <View style={[styles.dietaryCheckbox, { backgroundColor: sugarFree ? '#7046A5' : 'transparent' }]}>
                {sugarFree && <Check size={10} color="#ffffff" strokeWidth={3} />}
              </View>
              <Text style={[styles.dietaryText, { color: sugarFree ? '#ffffff' : '#817B8D' }]}>Sugar-Free</Text>
            </Pressable>

            {/* Tag 3 */}
            <Pressable
              onPress={() => setGlutenFree(!glutenFree)}
              style={[
                styles.dietaryTag,
                {
                  backgroundColor: glutenFree ? '#7046A5' : '#ffffff',
                  borderColor: glutenFree ? '#7046A5' : '#EEE8F5',
                },
              ]}
            >
              <View style={[styles.dietaryCheckbox, { backgroundColor: glutenFree ? '#7046A5' : 'transparent' }]}>
                {glutenFree && <Check size={10} color="#ffffff" strokeWidth={3} />}
              </View>
              <Text style={[styles.dietaryText, { color: glutenFree ? '#ffffff' : '#817B8D' }]}>Gluten-Free</Text>
            </Pressable>

            {/* Tag 4 */}
            <Pressable
              onPress={() => setAllergySafe(!allergySafe)}
              style={[
                styles.dietaryTag,
                {
                  backgroundColor: allergySafe ? '#7046A5' : '#ffffff',
                  borderColor: allergySafe ? '#7046A5' : '#EEE8F5',
                },
              ]}
            >
              <View style={[styles.dietaryCheckbox, { backgroundColor: allergySafe ? '#7046A5' : 'transparent' }]}>
                {allergySafe && <Check size={10} color="#ffffff" strokeWidth={3} />}
              </View>
              <Text style={[styles.dietaryText, { color: allergySafe ? '#ffffff' : '#817B8D' }]}>Allergy-Safe</Text>
            </Pressable>
          </View>

          {/* Calculate Button */}
          <Pressable onPress={handleCalculatePress} style={styles.calculateBtn}>
            <Calculator size={18} color="#ffffff" style={styles.calcIcon} />
            <Text style={styles.calculateBtnText}>Calculate Ingredients</Text>
          </Pressable>

          {/* Scaled Ingredients Header */}
          <Text style={[styles.sectionTitle, { marginTop: 24, marginBottom: 12 }]}>Scaled Ingredients</Text>

          {/* Table Container */}
          <View style={styles.tableCard}>
            {/* Table Header */}
            <View style={styles.tableHeaderRow}>
              <Text style={[styles.tableHeaderCell, { flex: 2 }]}>Ingredient</Text>
              <Text style={[styles.tableHeaderCell, { textAlign: 'right' }]}>Weight</Text>
              <Text style={[styles.tableHeaderCell, { textAlign: 'right', color: '#ddddff' }]}>Bakers%</Text>
              <Text style={[styles.tableHeaderCell, { textAlign: 'right' }]}>Cost</Text>
            </View>

            {/* Table Rows */}
            {scaledIngredients.map((item, index) => (
              <View key={index} style={styles.tableRow}>
                <Text style={[styles.tableCell, { flex: 2 }]}>{item.name}</Text>
                <Text style={[styles.tableCell, { textAlign: 'right', fontWeight: '700' }]}>
                  {item.weight}
                  {item.unit}
                </Text>
                <Text style={[styles.tableCell, { textAlign: 'right', color: '#817B8D' }]}>
                  {item.ratio}%
                </Text>
                <Text style={[styles.tableCell, { textAlign: 'right', color: '#7046A5', fontWeight: '700' }]}>
                  {formatCurrency(item.cost)}
                </Text>
              </View>
            ))}

            {/* Total Cost Block (Base) */}
            <View style={styles.totalCostBlock}>
              <Text style={styles.totalCostTitle}>Base Ingredients Cost</Text>
              <Text style={styles.totalCostValue}>{formatCurrency(Number(totalCost))}</Text>
            </View>
          </View>

          {/* Dynamic Backend Calculation Breakdown */}
          {calculationResult && calculationResult.breakdown && (
            <View style={{ backgroundColor: '#ffffff', borderRadius: 16, borderWidth: 1, borderColor: '#EEE8F5', overflow: 'hidden', marginBottom: 20 }}>
              <View style={{ backgroundColor: '#7046A5', paddingVertical: 10, paddingHorizontal: 16 }}>
                <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '700', fontFamily: 'DM Sans' }}>Dynamic Pricing Breakdown</Text>
              </View>
              <View style={{ padding: 16 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text style={{ fontSize: 12, color: '#817B8D', fontFamily: 'DM Sans' }}>Ingredients Cost</Text>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#292536', fontFamily: 'DM Sans' }}>{formatCurrency(calculationResult.breakdown.ingredientsCost)}</Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text style={{ fontSize: 12, color: '#817B8D', fontFamily: 'DM Sans' }}>Labor Cost</Text>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#292536', fontFamily: 'DM Sans' }}>{formatCurrency(calculationResult.breakdown.laborCost)}</Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text style={{ fontSize: 12, color: '#817B8D', fontFamily: 'DM Sans' }}>Packaging</Text>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#292536', fontFamily: 'DM Sans' }}>{formatCurrency(calculationResult.breakdown.packagingCost)}</Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text style={{ fontSize: 12, color: '#817B8D', fontFamily: 'DM Sans' }}>Overhead</Text>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#292536', fontFamily: 'DM Sans' }}>{formatCurrency(calculationResult.breakdown.overheadCost)}</Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text style={{ fontSize: 12, color: '#817B8D', fontFamily: 'DM Sans' }}>Desired Profit</Text>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#292536', fontFamily: 'DM Sans' }}>{formatCurrency(calculationResult.breakdown.profit)}</Text>
                </View>
                <View style={{ height: 1, backgroundColor: '#EEE8F5', marginVertical: 10 }} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#292536', fontFamily: 'DM Sans' }}>Suggested Retail Price</Text>
                  <Text style={{ fontSize: 18, fontWeight: '700', color: '#7046A5', fontFamily: 'DM Sans' }}>{formatCurrency(calculationResult.suggestedPrice)}</Text>
                </View>
              </View>
            </View>
          )}

          {/* Export Outline Button */}
          <Pressable style={styles.exportBtn}>
            <Download size={16} color="#7046A5" style={styles.exportIcon} />
            <Text style={styles.exportBtnText}>Export Recipe Sheet</Text>
          </Pressable>

        </View>
      </ScrollView>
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
  },
  header: {
    backgroundColor: '#7046A5',
    paddingTop: 34,
    paddingBottom: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    marginBottom: 20,
    overflow: 'hidden',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  backButton: {
    marginRight: 16,
  },
  titleInfo: {
    flex: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sparkleIconWrapper: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'serif',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#EEE8F5',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  aiStatusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 14,
    marginHorizontal: 24,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  bannerIcon: {
    marginRight: 8,
  },
  aiStatusText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'DM Sans',
    flex: 1,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#28a745',
  },
  contentBody: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
    marginBottom: 8,
  },
  dropdownTrigger: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#EEE8F5',
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 48,
    marginBottom: 20,
  },
  dropdownText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#292536',
    fontFamily: 'DM Sans',
  },
  gridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 20,
  },
  gridCol: {
    flex: 1,
  },
  gridLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#817B8D',
    marginBottom: 6,
    fontFamily: 'DM Sans',
  },
  dropdownTriggerSmall: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#EEE8F5',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  servingsCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EEE8F5',
  },
  servingsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#817B8D',
    fontFamily: 'DM Sans',
  },
  servingsValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  counterBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#EEE8F5',
  },
  counterBtnActive: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#7046A5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dietaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 24,
  },
  dietaryTag: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  dietaryCheckbox: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dietaryText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  calculateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#7046A5',
    borderRadius: 14,
    height: 50,
    gap: 8,
  },
  calcIcon: {
    marginTop: 0.5,
  },
  calculateBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  tableCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    overflow: 'hidden',
    marginBottom: 20,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#7046A5',
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  tableHeaderCell: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'DM Sans',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#FAF8FC',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  tableCell: {
    flex: 1,
    fontSize: 12,
    color: '#292536',
    fontFamily: 'DM Sans',
  },
  totalCostBlock: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#7046A5',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  totalCostTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  totalCostValue: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#7046A5',
    borderRadius: 14,
    height: 50,
    gap: 8,
  },
  exportIcon: {
    marginTop: 0.5,
  },
  exportBtnText: {
    color: '#7046A5',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
});
