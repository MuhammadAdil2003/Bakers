import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Linking,
  ScrollView,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { BakeryHeader, headerIconStyle } from '@/components/BakeryHeader';
import { ArrowLeft, Send, Sparkles, BookOpen, ExternalLink, ShoppingCart, Star, Check, Minus, Plus, Cake, GraduationCap, PlayCircle, Mic, Square, Volume2, VolumeX } from 'lucide-react-native';
import * as Speech from 'expo-speech';
import { apiClient } from '@/services/apiClient';
import { useAppStore } from '@/store/useAppStore';

interface Citation {
  source_id: string;
  version_id?: string;
  title: string;
  section?: string;
}

interface TutorialLink {
  tutorial_id: string;
  title: string;
  url: string;
}

interface ProductCard {
  id: string;
  name: string;
  price: number;
  discount: number;
  final_price: number;
  in_stock: boolean;
  rating?: number | null;
  category?: string;
  shop?: string | null;
  has_image?: boolean;
}

// Courses / tutorials recommended from the backend catalogue.
interface CourseCard {
  kind: 'course' | 'tutorial';
  id: string;
  title: string;
  summary?: string;
  price?: number | null;
  level?: string | null;
  lessons?: number;
  duration?: string | null;
  image?: string | null;
  url?: string | null;
  provider?: string | null;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: Citation[];
  tutorial_links?: TutorialLink[];
  products?: ProductCard[];
  courses?: CourseCard[];
  status?: string;
}

// Voice input: expo-speech-recognition (Google's speech recognition service on Android, Apple's on iOS,
// the Web Speech API in the browser). It is native code, so it needs a development build; in Expo Go
// the module is missing and the mic button is simply hidden instead of crashing the chat.
type SpeechRecognitionLib = typeof import('expo-speech-recognition');
let speechRecognition: SpeechRecognitionLib | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  speechRecognition = require('expo-speech-recognition') as SpeechRecognitionLib;
} catch {
  speechRecognition = null;
}
const useSpeechEvent: SpeechRecognitionLib['useSpeechRecognitionEvent'] =
  speechRecognition?.useSpeechRecognitionEvent ?? ((() => undefined) as SpeechRecognitionLib['useSpeechRecognitionEvent']);

// Languages the customer can speak in (toggle next to the mic).
const VOICE_LANGS = [
  { code: 'en-US', label: 'EN' },
  { code: 'ur-PK', label: 'اردو' },
];

// Plain text for text-to-speech (expo-speech: Google TTS on Android): no markdown, bullets or links.
const speakableText = (raw: string) =>
  raw
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/[_#|>`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, Speech.maxSpeechInputLength || 4000);
const speechLanguageFor = (text: string) => (/[\u0600-\u06FF]/.test(text) ? 'ur-PK' : 'en-US');

const formatRs = (n: number) => `Rs. ${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
// Images come from GET /products/:id/image, which serves base64, /uploads and external images alike.
const productImageUrl = (id: string) => `${apiClient.defaults.baseURL}/products/${id}/image`;

interface AIChatbotScreenProps {
  onClose: () => void;
  /** Opens the course in the Courses tab (the chat closes first). */
  onOpenCourse?: (courseId: string) => void;
}

export default function AIChatbotScreen({ onClose, onOpenCourse }: AIChatbotScreenProps) {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Assalam o Alaikum! Batayein kaunsa cake chahiye aur budget kitna hai (e.g. "mujhe 2500 tak ka cake chahiye"). Recipes, orders aur baking tips bhi pooch sakte hain, English, Urdu ya Roman Urdu mein.',
    },
  ]);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const router = useRouter();
  const { addToCart, cartCount } = useAppStore();
  const [added, setAdded] = useState<Record<string, number>>({});
  const [qtys, setQtys] = useState<Record<string, number>>({});
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Voice
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const finalTranscript = useRef('');

  const speakMessage = (msg: ChatMessage) => {
    if (speakingId === msg.id) {
      Speech.stop();
      setSpeakingId(null);
      return;
    }
    const text = speakableText(msg.text);
    if (!text) return;
    Speech.stop();
    const clear = () => setSpeakingId((cur) => (cur === msg.id ? null : cur));
    Speech.speak(text, { language: speechLanguageFor(text), onDone: clear, onStopped: clear, onError: clear });
    setSpeakingId(msg.id);
  };

  useSpeechEvent('start', () => {
    setListening(true);
    setVoiceError(null);
  });
  useSpeechEvent('result', (event) => {
    const transcript = event.results[0]?.transcript ?? '';
    setInput(transcript);
    if (event.isFinal) finalTranscript.current = transcript;
  });
  useSpeechEvent('end', () => {
    setListening(false);
    const spoken = finalTranscript.current.trim();
    finalTranscript.current = '';
    if (spoken) void sendMessage(spoken, true);
  });
  useSpeechEvent('error', (event) => {
    setListening(false);
    if (event.error === 'aborted' || event.error === 'no-speech') return;
    setVoiceError(
      event.error === 'not-allowed'
        ? 'Microphone permission is off. Allow it in Settings to use voice.'
        : event.error === 'language-not-supported'
          ? 'This language is not available for voice on this phone.'
          : event.error === 'network'
            ? 'Voice needs an internet connection.'
            : `Voice input failed (${event.message || event.error}).`
    );
  });

  // Stop talking / listening when the chat closes.
  useEffect(
    () => () => {
      Speech.stop();
      try {
        speechRecognition?.ExpoSpeechRecognitionModule.abort();
      } catch {
        // not listening
      }
    },
    []
  );

  const startListening = async () => {
    if (!speechRecognition || loading) return;
    const sr = speechRecognition.ExpoSpeechRecognitionModule;
    setVoiceError(null);
    Speech.stop();
    setSpeakingId(null);
    const perm = await sr.requestPermissionsAsync();
    if (!perm.granted) {
      setVoiceError('Microphone permission is off. Allow it in Settings to use voice.');
      return;
    }
    if (!sr.isRecognitionAvailable()) {
      setVoiceError('Speech recognition is not available on this device (install or update the Google app).');
      return;
    }
    finalTranscript.current = '';
    setInput('');
    sr.start({ lang: VOICE_LANGS[voiceLang].code, interimResults: true, continuous: false, addsPunctuation: true });
  };

  const stopListening = () => {
    // "end" follows, which sends what was heard.
    speechRecognition?.ExpoSpeechRecognitionModule.stop();
  };

  const qtyOf = (id: string) => qtys[id] || 1;
  const changeQty = (id: string, delta: number) =>
    setQtys((prev) => ({ ...prev, [id]: Math.min(20, Math.max(1, (prev[id] || 1) + delta)) }));

  // The chatbot only suggests; adding to the cart is the customer's own tap, through the normal cart.
  const handleAddToCart = async (p: ProductCard) => {
    const qty = qtyOf(p.id);
    await addToCart(
      { id: p.id, title: p.name, price: p.final_price, image: p.has_image ? productImageUrl(p.id) : '', bakerName: p.shop || undefined },
      qty
    );
    setAdded((prev) => ({ ...prev, [p.id]: (prev[p.id] || 0) + qty }));
    setQtys((prev) => ({ ...prev, [p.id]: 1 }));
  };

  const openProduct = (p: ProductCard) => {
    onClose();
    router.push({ pathname: '/details', params: { id: p.id } });
  };

  const openLearning = (c: CourseCard) => {
    if (c.kind === 'tutorial') {
      if (c.url) Linking.openURL(c.url);
      return;
    }
    if (onOpenCourse) onOpenCourse(c.id);
    else {
      onClose();
      router.push({ pathname: '/', params: { tab: 'courses' } });
    }
  };

  const sendMessage = async (override?: string, fromVoice = false) => {
    const trimmed = (override ?? input).trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await apiClient.post(
        '/chat',
        {
          conversation_id: conversationId,
          message: trimmed,
        },
        { timeout: 95000 }
      );

      const data = res.data?.data;
      if (data?.conversation_id) {
        setConversationId(data.conversation_id);
      }

      const botMsg: ChatMessage = {
        id: data?.message_id || `a_${Date.now()}`,
        role: 'assistant',
        text:
          data?.answer ||
          "I'm here to assist you with BakeHouse & baking! Please ask about verified recipes, ingredients, shop cakes & prices, baking courses, or your orders, and I'll be happy to help.",
        citations: data?.citations || [],
        tutorial_links: data?.tutorial_links || [],
        products: data?.products || [],
        courses: data?.courses || [],
        status: data?.status,
      };

      setMessages((prev) => [...prev, botMsg]);
      // Asked by voice: read the answer aloud too.
      if (fromVoice) speakMessage(botMsg);
    } catch (err: any) {
      const errText =
        err?.response?.data?.message ||
        'Unable to reach the baking assistant right now. Please try again.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: errText,
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const formatCleanText = (raw: string) =>
    raw
      .replace(/^\s*[-_*]{3,}\s*$/gm, '')
      .replace(/^\s*[-*]\s+/gm, '• ')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*([^*\n]+)\*/g, '$1')
      .replace(/~~(.*?)~~/g, '$1')
      .replace(/(^|\s)_(.+?)_(?=\s|$)/g, '$1$2')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isUser = item.role === 'user';
    return (
      <View style={[styles.msgRow, isUser ? styles.msgRowUser : styles.msgRowBot]}>
        <View style={[styles.bubble, isUser ? styles.userBubble : styles.botBubble, !isUser && ((item.products?.length || 0) > 0 || (item.courses?.length || 0) > 0) && styles.wideBubble]}>
          <Text style={[styles.msgText, isUser ? styles.userText : styles.botText]}>
            {isUser ? item.text : formatCleanText(item.text)}
          </Text>

          {!isUser && (
            <Pressable
              onPress={() => speakMessage(item)}
              style={styles.speakBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={speakingId === item.id ? 'Stop reading' : 'Read aloud'}
            >
              {speakingId === item.id ? <VolumeX size={14} color="#7046A5" /> : <Volume2 size={14} color="#7046A5" />}
              <Text style={styles.speakText}>{speakingId === item.id ? 'Stop' : 'Listen'}</Text>
            </Pressable>
          )}

          {!isUser && item.products && item.products.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.productsRow} style={styles.productsScroll}>
              {item.products.map((p) => {
                const addedQty = added[p.id] || 0;
                const showImage = p.has_image && !brokenImages[p.id];
                return (
                  <View key={p.id} style={styles.productCard}>
                    <Pressable onPress={() => openProduct(p)}>
                      <View style={styles.imageWrap}>
                        {showImage ? (
                          <Image
                            source={{ uri: productImageUrl(p.id) }}
                            style={styles.productImage}
                            contentFit="cover"
                            transition={200}
                            onError={() => setBrokenImages((prev) => ({ ...prev, [p.id]: true }))}
                          />
                        ) : (
                          <View style={[styles.productImage, styles.imagePlaceholder]}>
                            <Cake size={36} color="#B995D7" />
                          </View>
                        )}
                        {p.discount > 0 && (
                          <View style={styles.discountBadge}>
                            <Text style={styles.discountBadgeText}>{p.discount}% OFF</Text>
                          </View>
                        )}
                        {!p.in_stock && (
                          <View style={styles.soldOutOverlay}>
                            <Text style={styles.soldOutText}>Out of stock</Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.cardBody}>
                        <Text style={styles.productName} numberOfLines={2}>{p.name}</Text>
                        <View style={styles.metaRow}>
                          {p.rating ? (
                            <>
                              <Star size={12} color="#F1AB38" fill="#F1AB38" />
                              <Text style={styles.ratingText}>{p.rating}</Text>
                            </>
                          ) : null}
                          {p.shop ? <Text style={styles.meta} numberOfLines={1}>{p.rating ? ' · ' : ''}{p.shop}</Text> : null}
                        </View>
                        <View style={styles.priceRow}>
                          <Text style={styles.productPrice}>{formatRs(p.final_price)}</Text>
                          {p.discount > 0 && <Text style={styles.oldPrice}>{formatRs(p.price)}</Text>}
                        </View>
                      </View>
                    </Pressable>

                    {p.in_stock ? (
                      <View style={styles.cardActions}>
                        <View style={styles.qtyRow}>
                          <Pressable onPress={() => changeQty(p.id, -1)} style={styles.qtyBtn} hitSlop={6}>
                            <Minus size={14} color="#7046A5" />
                          </Pressable>
                          <Text style={styles.qtyText}>{qtyOf(p.id)}</Text>
                          <Pressable onPress={() => changeQty(p.id, 1)} style={styles.qtyBtn} hitSlop={6}>
                            <Plus size={14} color="#7046A5" />
                          </Pressable>
                        </View>
                        <Pressable onPress={() => handleAddToCart(p)} style={[styles.cartBtn, addedQty > 0 && styles.cartBtnDone]}>
                          {addedQty > 0 ? <Check size={14} color="#FFFFFF" /> : <ShoppingCart size={14} color="#FFFFFF" />}
                          <Text style={styles.cartBtnText}>{addedQty > 0 ? `In cart (${addedQty}) · Add more` : 'Add to cart'}</Text>
                        </Pressable>
                      </View>
                    ) : (
                      <View style={styles.cardActions}>
                        <Text style={styles.outOfStock}>Currently unavailable</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}

          {!isUser && item.courses && item.courses.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.productsRow} style={styles.productsScroll}>
              {item.courses.map((c) => {
                const showImage = Boolean(c.image) && !brokenImages[`course:${c.id}`];
                const meta = [c.level ? c.level.charAt(0).toUpperCase() + c.level.slice(1) : null, c.lessons ? `${c.lessons} lessons` : null, c.duration]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <Pressable key={`${c.kind}:${c.id}`} style={styles.productCard} onPress={() => openLearning(c)}>
                    <View style={styles.imageWrap}>
                      {showImage ? (
                        <Image
                          source={{ uri: c.image as string }}
                          style={styles.productImage}
                          contentFit="cover"
                          transition={200}
                          onError={() => setBrokenImages((prev) => ({ ...prev, [`course:${c.id}`]: true }))}
                        />
                      ) : (
                        <View style={[styles.productImage, styles.imagePlaceholder]}>
                          {c.kind === 'course' ? <GraduationCap size={36} color="#B995D7" /> : <PlayCircle size={36} color="#B995D7" />}
                        </View>
                      )}
                      <View style={styles.kindBadge}>
                        <Text style={styles.kindBadgeText}>{c.kind === 'course' ? 'COURSE' : 'TUTORIAL'}</Text>
                      </View>
                    </View>
                    <View style={styles.cardBody}>
                      <Text style={styles.productName} numberOfLines={2}>{c.title}</Text>
                      {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
                      {c.kind === 'tutorial' && c.provider ? <Text style={styles.meta} numberOfLines={1}>{c.provider}</Text> : null}
                      {c.summary ? <Text style={styles.courseSummary} numberOfLines={2}>{c.summary}</Text> : null}
                      {c.kind === 'course' && (
                        <Text style={styles.productPrice}>{c.price ? formatRs(c.price) : 'Free'}</Text>
                      )}
                    </View>
                    <View style={styles.cardActions}>
                      <View style={styles.cartBtn}>
                        {c.kind === 'course' ? <BookOpen size={14} color="#FFFFFF" /> : <ExternalLink size={14} color="#FFFFFF" />}
                        <Text style={styles.cartBtnText}>{c.kind === 'course' ? 'View course' : 'Open tutorial'}</Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {!isUser && item.tutorial_links && item.tutorial_links.length > 0 && (
            <View style={styles.tutorialsBox}>
              {item.tutorial_links.map((t) => (
                <Pressable
                  key={t.tutorial_id}
                  onPress={() => Linking.openURL(t.url)}
                  style={styles.tutorialLink}
                >
                  <ExternalLink size={12} color="#7046A5" />
                  <Text style={styles.tutorialText}>{t.title}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <StatusBar style="light" />
      <BakeryHeader
        eyebrow="Ask me anything"
        title="Smart Baking AI"
        subtitle="Recipes, products & courses in one chat"
        style={{ paddingTop: insets.top + 12 }}
        left={
          <Pressable onPress={onClose} style={headerIconStyle} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <ArrowLeft size={20} color="#ffffff" />
          </Pressable>
        }
        right={
          <View style={headerIconStyle}>
            <ShoppingCart size={19} color="#ffffff" />
            {cartCount > 0 && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartCount > 99 ? '99+' : cartCount}</Text>
              </View>
            )}
          </View>
        }
      />

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
      />

      {loading && (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color="#7046A5" />
          <Text style={styles.loadingText}>Checking the shop and recipes...</Text>
        </View>
      )}

      {(listening || voiceError) && (
        <View style={styles.loadingRow}>
          {listening ? <Mic size={14} color="#E5484D" /> : null}
          <Text style={[styles.loadingText, voiceError ? styles.voiceErrorText : null]}>
            {listening ? `Listening (${VOICE_LANGS[voiceLang].label})... tap stop when done` : voiceError}
          </Text>
        </View>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={10}
      >
        <View style={styles.inputBar}>
          {speechRecognition && (
            <Pressable
              onPress={() => setVoiceLang((i) => (i + 1) % VOICE_LANGS.length)}
              disabled={listening}
              style={styles.langBtn}
              accessibilityRole="button"
              accessibilityLabel="Voice language"
            >
              <Text style={styles.langText}>{VOICE_LANGS[voiceLang].label}</Text>
            </Pressable>
          )}
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder={listening ? 'Listening...' : 'Ask about cakes, recipes, or baking...'}
            placeholderTextColor="#817B8D"
            multiline
            maxLength={1000}
            onSubmitEditing={() => sendMessage()}
          />
          {speechRecognition && (
            <Pressable
              onPress={listening ? stopListening : startListening}
              disabled={loading}
              style={[styles.micBtn, listening && styles.micBtnActive, loading && styles.sendBtnDisabled]}
              accessibilityRole="button"
              accessibilityLabel={listening ? 'Stop listening' : 'Speak your question'}
            >
              {listening ? <Square size={16} color="#FFFFFF" fill="#FFFFFF" /> : <Mic size={18} color="#7046A5" />}
            </Pressable>
          )}
          <Pressable
            onPress={() => sendMessage()}
            disabled={loading || !input.trim()}
            style={[
              styles.sendBtn,
              (!input.trim() || loading) && styles.sendBtnDisabled,
            ]}
          >
            <Send size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAF8FC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1ECF5',
  },
  backBtn: { padding: 4 },
  headerTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#292536' },
  listContent: { padding: 16, gap: 12 },
  msgRow: { flexDirection: 'row', width: '100%' },
  msgRowUser: { justifyContent: 'flex-end' },
  msgRowBot: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '84%', borderRadius: 20, padding: 12 },
  wideBubble: { maxWidth: '96%', width: '96%' },
  kindBadge: { position: 'absolute', top: 8, left: 8, backgroundColor: '#7046A5', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  kindBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  courseSummary: { fontSize: 11, color: '#756390', marginTop: 4, lineHeight: 15 },
  userBubble: { backgroundColor: '#7046A5', borderBottomRightRadius: 4 },
  botBubble: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#F1ECF5',
  },
  msgText: { fontSize: 14, lineHeight: 20 },
  userText: { color: '#FFFFFF' },
  botText: { color: '#292536' },
  citationsBox: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1ECF5',
  },
  citationsHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  citationsTitle: { fontSize: 11, fontWeight: '700', color: '#7046A5' },
  citationItem: { fontSize: 11, color: '#756390', marginTop: 2 },
  tutorialsBox: { marginTop: 8, gap: 4 },
  productsScroll: { marginTop: 10, marginHorizontal: -4 },
  productsRow: { gap: 10, paddingHorizontal: 4, paddingBottom: 4 },
  productCard: {
    width: 190,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F1ECF5',
    overflow: 'hidden',
    shadowColor: '#7046A5',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  imageWrap: { position: 'relative' },
  productImage: { width: '100%', height: 130, backgroundColor: '#EEE8F5' },
  imagePlaceholder: { justifyContent: 'center', alignItems: 'center' },
  discountBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: '#E5484D',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  discountBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  soldOutOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  soldOutText: { fontSize: 12, fontWeight: '700', color: '#E5484D' },
  cardBody: { paddingHorizontal: 10, paddingTop: 8, gap: 3 },
  productName: { fontSize: 14, fontWeight: '700', color: '#292536', minHeight: 36, fontFamily: 'serif' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 16 },
  ratingText: { fontSize: 12, fontWeight: '600', color: '#292536' },
  meta: { fontSize: 11, color: '#756390', flexShrink: 1 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  productPrice: { fontSize: 16, fontWeight: '800', color: '#7046A5' },
  oldPrice: { fontSize: 12, color: '#817B8D', textDecorationLine: 'line-through' },
  cardActions: { padding: 10, gap: 8 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4D9EA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyText: { fontSize: 14, fontWeight: '700', color: '#292536', minWidth: 18, textAlign: 'center' },
  cartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#7046A5',
    paddingVertical: 9,
    borderRadius: 20,
  },
  cartBtnDone: { backgroundColor: '#2E9E5B' },
  cartBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  outOfStock: { fontSize: 12, color: '#E5484D', textAlign: 'center', paddingVertical: 8 },
  cartBadgeWrap: { width: 32, alignItems: 'center', justifyContent: 'center' },
  cartBadge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#9E55E8',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  tutorialLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tutorialText: { fontSize: 12, color: '#7046A5', textDecorationLine: 'underline' },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  loadingText: { fontSize: 12, color: '#7046A5' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1ECF5',
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    backgroundColor: '#EEE8F5',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#292536',
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#7046A5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: { opacity: 0.45 },
  micBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#EEE8F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  micBtnActive: { backgroundColor: '#E5484D' },
  langBtn: {
    height: 42,
    minWidth: 42,
    paddingHorizontal: 8,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: '#E4D9EA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  langText: { fontSize: 12, fontWeight: '700', color: '#7046A5' },
  voiceErrorText: { color: '#E5484D' },
  speakBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 8 },
  speakText: { fontSize: 11, fontWeight: '600', color: '#7046A5' },
});
