import React, { useState, useRef } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Send, Sparkles, BookOpen, ExternalLink } from 'lucide-react-native';
import { apiClient } from '@/services/apiClient';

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

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: Citation[];
  tutorial_links?: TutorialLink[];
  status?: string;
}

interface AIChatbotScreenProps {
  onClose: () => void;
}

export default function AIChatbotScreen({ onClose }: AIChatbotScreenProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Assalam o Alaikum! Ask me about approved cakes, recipes, ingredients, or baking tutorials in English, Urdu, or Roman Urdu.',
    },
  ]);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const sendMessage = async () => {
    const trimmed = input.trim();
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
        text: data?.answer || 'Sorry, I do not have this information yet.',
        citations: data?.citations || [],
        tutorial_links: data?.tutorial_links || [],
        status: data?.status,
      };

      setMessages((prev) => [...prev, botMsg]);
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
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*[-*]\s+/gm, '• ')
      .trim();

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isUser = item.role === 'user';
    return (
      <View style={[styles.msgRow, isUser ? styles.msgRowUser : styles.msgRowBot]}>
        <View style={[styles.bubble, isUser ? styles.userBubble : styles.botBubble]}>
          <Text style={[styles.msgText, isUser ? styles.userText : styles.botText]}>
            {isUser ? item.text : formatCleanText(item.text)}
          </Text>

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
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={onClose} style={styles.backBtn} hitSlop={10}>
          <ArrowLeft size={22} color="#1F1F1F" />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Sparkles size={18} color="#7046A5" />
          <Text style={styles.headerTitle}>Smart Baking AI</Text>
        </View>
        <View style={{ width: 32 }} />
      </View>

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
          <Text style={styles.loadingText}>Checking approved recipes...</Text>
        </View>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={10}
      >
        <View style={styles.inputBar}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder="Ask about cakes, recipes, or baking..."
            placeholderTextColor="#8E8E93"
            multiline
            maxLength={1000}
            onSubmitEditing={sendMessage}
          />
          <Pressable
            onPress={sendMessage}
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
  container: { flex: 1, backgroundColor: '#FAF7FD' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EFE8F8',
  },
  backBtn: { padding: 4 },
  headerTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#1F1F1F' },
  listContent: { padding: 16, gap: 12 },
  msgRow: { flexDirection: 'row', width: '100%' },
  msgRowUser: { justifyContent: 'flex-end' },
  msgRowBot: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '84%', borderRadius: 16, padding: 12 },
  userBubble: { backgroundColor: '#7046A5', borderBottomRightRadius: 4 },
  botBubble: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#EFE8F8',
  },
  msgText: { fontSize: 14, lineHeight: 20 },
  userText: { color: '#FFFFFF' },
  botText: { color: '#1F1F1F' },
  citationsBox: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F0EAF8',
  },
  citationsHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  citationsTitle: { fontSize: 11, fontWeight: '700', color: '#7046A5' },
  citationItem: { fontSize: 11, color: '#555555', marginTop: 2 },
  tutorialsBox: { marginTop: 8, gap: 4 },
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
    borderTopColor: '#EFE8F8',
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    backgroundColor: '#F6F2FA',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1F1F1F',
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
});
