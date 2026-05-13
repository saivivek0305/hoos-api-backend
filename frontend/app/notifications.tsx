import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, apiFetch } from '../src/auth';
import { colors } from '../src/theme';

export default function Notifications() {
  const { token } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const d = await apiFetch('/notifications', token);
      setItems(d);
    } catch (e) { console.log(e); }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function markRead(id: string) {
    try {
      await apiFetch(`/notifications/${id}/read`, token, { method: 'POST' });
      load();
    } catch {}
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity testID="notif-back" onPress={() => router.back()} style={styles.backBtn}><Ionicons name="chevron-back" size={22} color={colors.textPrimary} /></TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
        <View style={{ width: 40 }} />
      </View>
      {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} /> :
        <FlatList
          data={items}
          keyExtractor={i => i.notif_id}
          contentContainerStyle={{ padding: 16 }}
          ListEmptyComponent={<View style={styles.empty}><Ionicons name="notifications-off-outline" size={36} color={colors.textTertiary} /><Text style={styles.emptyText}>You're all caught up</Text></View>}
          renderItem={({ item }) => (
            <TouchableOpacity testID={`notif-${item.notif_id}`} style={[styles.card, !item.read && styles.cardUnread]} onPress={() => markRead(item.notif_id)}>
              {!item.read && <View style={styles.dot} />}
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.body}>{item.body}</Text>
                <Text style={styles.time}>{new Date(item.created_at).toLocaleString()}</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      }
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 8 },
  cardUnread: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  title: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  body: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  time: { fontSize: 11, color: colors.textTertiary, marginTop: 4 },
  empty: { alignItems: 'center', padding: 40, gap: 8 },
  emptyText: { color: colors.textTertiary },
});
