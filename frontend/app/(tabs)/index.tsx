import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, apiFetch } from '../../src/auth';
import { colors, statusColor } from '../../src/theme';

interface Room { room_id: string; name: string; type: string; capacity: number; image: string; floor: string; }
interface Booking { booking_id: string; title: string; start_time: string; end_time: string; status: string; room_id: string; }

export default function Home() {
  const { user, token } = useAuth();
  const router = useRouter();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, b] = await Promise.all([
        apiFetch('/rooms', token),
        apiFetch('/bookings/mine', token),
      ]);
      setRooms(r);
      setBookings(b);
    } catch (e) { console.log(e); }
    setLoading(false);
  }, [token]);

  useEffect(() => { load(); }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const upcoming = bookings.filter(b => ['approved', 'pending', 'checked_in'].includes(b.status)).slice(0, 3);
  const myStats = {
    upcoming: bookings.filter(b => ['approved', 'pending'].includes(b.status)).length,
    total: bookings.length,
  };

  if (loading) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.primary} /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.greet}>Hello,</Text>
            <Text style={styles.name} testID="home-username">{user?.name}</Text>
          </View>
          <TouchableOpacity testID="home-notifications" style={styles.bell} onPress={() => router.push('/notifications')}>
            <Ionicons name="notifications-outline" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity testID="home-ai-card" style={styles.aiCard} onPress={() => router.push('/ai-suggest')}>
          <View style={styles.aiIcon}><Ionicons name="sparkles" size={20} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.aiTitle}>AI Room Suggestions</Text>
            <Text style={styles.aiSub}>Find the perfect room for your need</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
        </TouchableOpacity>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{myStats.upcoming}</Text>
            <Text style={styles.statLabel}>Upcoming</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{rooms.length}</Text>
            <Text style={styles.statLabel}>Rooms available</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{myStats.total}</Text>
            <Text style={styles.statLabel}>Total bookings</Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Upcoming bookings</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/bookings')}>
            <Text style={styles.sectionLink}>See all</Text>
          </TouchableOpacity>
        </View>
        {upcoming.length === 0 ? (
          <View style={styles.emptyCard}><Text style={styles.emptyText}>No upcoming bookings</Text></View>
        ) : (
          upcoming.map(b => {
            const s = statusColor[b.status] || statusColor.pending;
            return (
              <TouchableOpacity
                key={b.booking_id}
                testID={`home-booking-${b.booking_id}`}
                style={styles.bookingCard}
                onPress={() => router.push(`/booking/${b.booking_id}`)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.bookingTitle}>{b.title}</Text>
                  <Text style={styles.bookingTime}>
                    {new Date(b.start_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: s.bg }]}>
                  <Text style={[styles.badgeText, { color: s.fg }]}>{b.status.replace('_', ' ')}</Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Popular rooms</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/rooms')}>
            <Text style={styles.sectionLink}>Browse</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 24 }}>
          {rooms.slice(0, 5).map(r => (
            <TouchableOpacity
              key={r.room_id}
              testID={`home-room-${r.room_id}`}
              style={styles.roomTile}
              onPress={() => router.push(`/room/${r.room_id}`)}
            >
              <Image source={{ uri: r.image }} style={styles.roomTileImg} />
              <View style={{ padding: 12 }}>
                <Text style={styles.roomTileName} numberOfLines={1}>{r.name}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                  <Ionicons name="people-outline" size={12} color={colors.textTertiary} />
                  <Text style={styles.roomTileMeta}>{r.capacity}</Text>
                  <Text style={styles.roomTileMeta}>·</Text>
                  <Text style={styles.roomTileMeta}>{r.floor}</Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 24, paddingBottom: 48 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  greet: { fontSize: 14, color: colors.textTertiary },
  name: { fontSize: 24, fontWeight: '800', color: colors.textPrimary, marginTop: 2 },
  bell: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  aiCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.primary, padding: 16, borderRadius: 16, marginBottom: 24 },
  aiIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  aiTitle: { fontSize: 15, fontWeight: '700', color: '#fff' },
  aiSub: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  statCard: { flex: 1, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14 },
  statValue: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  statLabel: { fontSize: 11, color: colors.textTertiary, marginTop: 4, fontWeight: '600' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 28, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.textPrimary },
  sectionLink: { fontSize: 13, color: colors.primary, fontWeight: '600' },
  emptyCard: { backgroundColor: colors.surface, borderRadius: 12, padding: 24, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  emptyText: { fontSize: 14, color: colors.textTertiary },
  bookingCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 8 },
  bookingTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  bookingTime: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  roomTile: { width: 200, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  roomTileImg: { width: '100%', height: 100, backgroundColor: colors.surfaceMuted },
  roomTileName: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  roomTileMeta: { fontSize: 11, color: colors.textTertiary, fontWeight: '500' },
});
