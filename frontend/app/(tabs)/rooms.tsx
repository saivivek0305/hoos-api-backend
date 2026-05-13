import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Image, TextInput, RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, apiFetch } from '../../src/auth';
import { colors } from '../../src/theme';

interface Room {
  room_id: string; name: string; type: string; capacity: number;
  image: string; floor: string; amenities: string[];
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'meeting_room', label: 'Meeting' },
  { key: 'conference_hall', label: 'Conference' },
  { key: 'interview_cabin', label: 'Interview' },
  { key: 'desk', label: 'Desks' },
];

export default function Rooms() {
  const { token, user } = useAuth();
  const router = useRouter();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filter !== 'all') params.set('type', filter);
      if (q) params.set('q', q);
      const r = await apiFetch(`/rooms?${params}`, token);
      setRooms(r);
    } catch (e) { console.log(e); }
    setLoading(false);
  }, [token, filter, q]);

  useEffect(() => { load(); }, [load]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.h1}>Rooms</Text>
        {user?.role === 'admin' && (
          <TouchableOpacity testID="rooms-add-button" style={styles.addBtn} onPress={() => router.push('/admin/room-form')}>
            <Ionicons name="add" size={20} color="#fff" />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.textTertiary} style={{ marginLeft: 12 }} />
        <TextInput
          testID="rooms-search-input"
          style={styles.search}
          value={q}
          onChangeText={setQ}
          placeholder="Search rooms..."
          placeholderTextColor={colors.textTertiary}
        />
      </View>

      <View style={{ paddingLeft: 24 }}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={FILTERS}
          keyExtractor={i => i.key}
          contentContainerStyle={{ gap: 8, paddingRight: 24 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              testID={`rooms-filter-${item.key}`}
              style={[styles.chip, filter === item.key && styles.chipActive]}
              onPress={() => setFilter(item.key)}
            >
              <Text style={[styles.chipText, filter === item.key && styles.chipTextActive]}>{item.label}</Text>
            </TouchableOpacity>
          )}
        />
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <FlatList
          data={rooms}
          keyExtractor={i => i.room_id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
          ListEmptyComponent={<View style={styles.emptyCard}><Text style={styles.emptyText}>No rooms found</Text></View>}
          renderItem={({ item }) => (
            <TouchableOpacity
              testID={`room-card-${item.room_id}`}
              style={styles.card}
              onPress={() => router.push(`/room/${item.room_id}`)}
            >
              <Image source={{ uri: item.image }} style={styles.cardImg} />
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle}>{item.name}</Text>
                <Text style={styles.cardType}>{item.type.replace('_', ' ')}</Text>
                <View style={styles.metaRow}>
                  <View style={styles.metaItem}><Ionicons name="people-outline" size={14} color={colors.textSecondary} /><Text style={styles.metaText}>{item.capacity}</Text></View>
                  <View style={styles.metaItem}><Ionicons name="location-outline" size={14} color={colors.textSecondary} /><Text style={styles.metaText}>{item.floor}</Text></View>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 },
  h1: { fontSize: 28, fontWeight: '800', color: colors.textPrimary },
  addBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  searchWrap: { marginHorizontal: 24, marginBottom: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12 },
  search: { flex: 1, padding: 12, fontSize: 14, color: colors.textPrimary },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  chipTextActive: { color: '#fff' },
  list: { padding: 24, gap: 12 },
  card: { flexDirection: 'row', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, overflow: 'hidden', marginBottom: 12 },
  cardImg: { width: 110, height: 110, backgroundColor: colors.surfaceMuted },
  cardBody: { flex: 1, padding: 14, justifyContent: 'space-between' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  cardType: { fontSize: 12, color: colors.textTertiary, textTransform: 'capitalize', marginTop: 2 },
  metaRow: { flexDirection: 'row', gap: 12, marginTop: 8 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12, color: colors.textSecondary, fontWeight: '500' },
  emptyCard: { padding: 32, alignItems: 'center', backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  emptyText: { color: colors.textTertiary },
});
