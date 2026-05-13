import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, apiFetch } from '../../src/auth';
import { colors, statusColor } from '../../src/theme';

interface Booking {
  booking_id: string; title: string; room_id: string;
  start_time: string; end_time: string; status: string; user_name: string;
}

export default function Bookings() {
  const { token, user } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<'mine' | 'pending'>('mine');
  const [items, setItems] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const isStaff = user?.role === 'admin' || user?.role === 'hr';

  const load = useCallback(async () => {
    try {
      if (tab === 'mine') {
        const d = await apiFetch('/bookings/mine', token);
        setItems(d);
      } else {
        const d = await apiFetch('/bookings?status=pending', token);
        setItems(d);
      }
    } catch (e) { console.log(e); }
    setLoading(false);
  }, [tab, token]);

  useEffect(() => { load(); }, [load]);

  async function approve(id: string) {
    try {
      await apiFetch(`/bookings/${id}/approve`, token, { method: 'POST' });
      load();
    } catch (e: any) { alert(e.message); }
  }

  async function reject(id: string) {
    try {
      await apiFetch(`/bookings/${id}/reject`, token, { method: 'POST' });
      load();
    } catch (e: any) { alert(e.message); }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}><Text style={styles.h1}>Bookings</Text></View>

      {isStaff && (
        <View style={styles.tabs}>
          <TouchableOpacity testID="bookings-tab-mine" style={[styles.tab, tab === 'mine' && styles.tabActive]} onPress={() => setTab('mine')}>
            <Text style={[styles.tabText, tab === 'mine' && styles.tabTextActive]}>My bookings</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="bookings-tab-pending" style={[styles.tab, tab === 'pending' && styles.tabActive]} onPress={() => setTab('pending')}>
            <Text style={[styles.tabText, tab === 'pending' && styles.tabTextActive]}>Approvals</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={i => i.booking_id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
          ListEmptyComponent={<View style={styles.emptyCard}><Ionicons name="calendar-outline" size={36} color={colors.textTertiary} /><Text style={styles.emptyText}>No bookings yet</Text></View>}
          renderItem={({ item }) => {
            const s = statusColor[item.status] || statusColor.pending;
            return (
              <TouchableOpacity
                testID={`booking-${item.booking_id}`}
                style={styles.card}
                onPress={() => router.push(`/booking/${item.booking_id}`)}
              >
                <View style={styles.cardHead}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{item.title}</Text>
                  <View style={[styles.badge, { backgroundColor: s.bg }]}>
                    <Text style={[styles.badgeText, { color: s.fg }]}>{item.status.replace('_', ' ')}</Text>
                  </View>
                </View>
                {tab === 'pending' && (
                  <Text style={styles.cardUser}>by {item.user_name}</Text>
                )}
                <View style={styles.cardMeta}>
                  <Ionicons name="time-outline" size={14} color={colors.textSecondary} />
                  <Text style={styles.cardMetaText}>{new Date(item.start_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</Text>
                </View>
                {tab === 'pending' && (
                  <View style={styles.actions}>
                    <TouchableOpacity testID={`approve-${item.booking_id}`} style={[styles.actBtn, { backgroundColor: colors.successBg }]} onPress={() => approve(item.booking_id)}>
                      <Text style={[styles.actText, { color: colors.successText }]}>Approve</Text>
                    </TouchableOpacity>
                    <TouchableOpacity testID={`reject-${item.booking_id}`} style={[styles.actBtn, { backgroundColor: colors.dangerBg }]} onPress={() => reject(item.booking_id)}>
                      <Text style={[styles.actText, { color: colors.dangerText }]}>Reject</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 },
  h1: { fontSize: 28, fontWeight: '800', color: colors.textPrimary },
  tabs: { flexDirection: 'row', marginHorizontal: 24, marginBottom: 12, backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: colors.surface },
  tabText: { fontSize: 13, fontWeight: '600', color: colors.textTertiary },
  tabTextActive: { color: colors.textPrimary },
  list: { padding: 24, gap: 12 },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 16, marginBottom: 12 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  cardUser: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  cardMetaText: { fontSize: 12, color: colors.textSecondary },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  actBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  actText: { fontSize: 13, fontWeight: '700' },
  emptyCard: { alignItems: 'center', padding: 32, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, gap: 8 },
  emptyText: { color: colors.textTertiary, fontSize: 14 },
});
