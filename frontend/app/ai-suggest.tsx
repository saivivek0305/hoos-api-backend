import { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, apiFetch } from '../src/auth';
import { colors } from '../src/theme';

interface Msg { role: 'user' | 'bot'; text: string; }

const QUICK = [
  '6 people, projector, today afternoon',
  'Quiet 1:1 interview room',
  'Hot desk for 2 hours',
  'Big conference hall for all-hands',
];

export default function AISuggest() {
  const { token } = useAuth();
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: 'bot', text: 'Hi! I\'m HOOS AI. Tell me what kind of room you need — capacity, purpose, time — and I\'ll suggest the best fit.' },
  ]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => { setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100); }, [msgs]);

  async function send(text?: string) {
    const m = (text ?? q).trim();
    if (!m || loading) return;
    setMsgs(p => [...p, { role: 'user', text: m }]);
    setQ('');
    setLoading(true);
    try {
      const r = await apiFetch('/ai/recommend', token, { method: 'POST', body: JSON.stringify({ query: m }) });
      setMsgs(p => [...p, { role: 'bot', text: r.reply }]);
    } catch (e: any) {
      setMsgs(p => [...p, { role: 'bot', text: 'Error: ' + e.message }]);
    }
    setLoading(false);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity testID="ai-back" onPress={() => router.back()} style={styles.backBtn}><Ionicons name="chevron-back" size={22} color={colors.textPrimary} /></TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>AI Room Assistant</Text>
          <Text style={styles.headerSub}>Powered by Claude Sonnet 4.5</Text>
        </View>
        <View style={styles.aiBadge}><Ionicons name="sparkles" size={16} color="#fff" /></View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.chat}>
          {msgs.map((m, i) => (
            <View key={i} style={[styles.bubbleWrap, m.role === 'user' && { alignItems: 'flex-end' }]}>
              <View style={[styles.bubble, m.role === 'user' ? styles.bubbleUser : styles.bubbleBot]}>
                <Text style={m.role === 'user' ? styles.userText : styles.botText}>{m.text}</Text>
              </View>
            </View>
          ))}
          {loading && (
            <View style={styles.bubbleWrap}>
              <View style={[styles.bubble, styles.bubbleBot, { flexDirection: 'row', gap: 8, alignItems: 'center' }]}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.botText}>Thinking...</Text>
              </View>
            </View>
          )}
        </ScrollView>

        {msgs.length <= 1 && (
          <View style={styles.quickRow}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
              {QUICK.map((q, i) => (
                <TouchableOpacity key={i} testID={`ai-quick-${i}`} style={styles.quickChip} onPress={() => send(q)}>
                  <Text style={styles.quickText}>{q}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.inputWrap}>
          <TextInput
            testID="ai-input"
            style={styles.input}
            value={q}
            onChangeText={setQ}
            placeholder="Ask anything..."
            placeholderTextColor={colors.textTertiary}
            onSubmitEditing={() => send()}
            returnKeyType="send"
          />
          <TouchableOpacity testID="ai-send" style={styles.sendBtn} onPress={() => send()} disabled={loading}>
            <Ionicons name="arrow-up" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  headerSub: { fontSize: 11, color: colors.textTertiary, marginTop: 2 },
  aiBadge: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  chat: { padding: 16, gap: 12 },
  bubbleWrap: { alignItems: 'flex-start' },
  bubble: { maxWidth: '85%', padding: 12, borderRadius: 16 },
  bubbleBot: { backgroundColor: colors.primaryLight, borderTopLeftRadius: 4 },
  bubbleUser: { backgroundColor: colors.primary, borderTopRightRadius: 4 },
  botText: { color: colors.textPrimary, fontSize: 14, lineHeight: 20 },
  userText: { color: '#fff', fontSize: 14, lineHeight: 20 },
  quickRow: { paddingVertical: 8 },
  quickChip: { paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.surface, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  quickText: { fontSize: 12, color: colors.textPrimary, fontWeight: '500' },
  inputWrap: { flexDirection: 'row', padding: 12, gap: 8, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  input: { flex: 1, padding: 12, borderRadius: 12, backgroundColor: colors.surfaceMuted, fontSize: 14, color: colors.textPrimary },
  sendBtn: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
