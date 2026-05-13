import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, TextInput, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, apiFetch } from '../../src/auth';
import { colors } from '../../src/theme';

// Generate 9-21h slots
const SLOTS = Array.from({ length: 12 }, (_, i) => 9 + i);

function fmtDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default function RoomDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const router = useRouter();
  const [room, setRoom] = useState<any>(null);
  const [date, setDate] = useState(fmtDate(new Date()));
  const [bookings, setBookings] = useState<any[]>([]);
  const [startHour, setStartHour] = useState<number | null>(null);
  const [endHour, setEndHour] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await apiFetch(`/rooms/${id}`, token);
        setRoom(r);
        const av = await apiFetch(`/rooms/${id}/availability?date=${date}`, token);
        setBookings(av);
      } catch (e) { console.log(e); }
    })();
  }, [id, date]);

  function isBlocked(hour: number): boolean {
    return bookings.some(b => {
      const sh = new Date(b.start_time).getUTCHours();
      const eh = new Date(b.end_time).getUTCHours();
      return hour >= sh && hour < eh;
    });
  }

  function onSlotPress(h: number) {
    if (startHour === null) { setStartHour(h); setEndHour(h + 1); }
    else if (h === startHour) { setStartHour(null); setEndHour(null); }
    else if (h > startHour) { setEndHour(h + 1); }
    else { setStartHour(h); setEndHour(h + 1); }
  }

  async function book() {
    if (!title.trim()) { Alert.alert('Title required'); return; }
    if (startHour === null || endHour === null) { Alert.alert('Pick time slot'); return; }
    setSubmitting(true);
    try {
      const start = `${date}T${String(startHour).padStart(2, '0')}:00:00+00:00`;
      const end = `${date}T${String(endHour).padStart(2, '0')}:00:00+00:00`;
      const res = await apiFetch('/bookings', token, {
        method: 'POST',
        body: JSON.stringify({
          room_id: id, title, purpose, attendees: [], start_time: start, end_time: end,
        }),
      });
      Alert.alert('Booked', `Status: ${res.status}`, [
        { text: 'View', onPress: () => router.replace(`/booking/${res.booking_id}`) },
      ]);
    } catch (e: any) {
      Alert.alert('Booking failed', e.message);
    }
    setSubmitting(false);
  }

  function shiftDate(days: number) {
    const d = new Date(date);
    d.setUTCDate(d.getUTCDate() + days);
    setDate(fmtDate(d));
    setStartHour(null); setEndHour(null);
  }

  if (!room) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.primary} /></View></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
          <View style={styles.imageWrap}>
            <Image source={{ uri: room.image }} style={styles.image} />
            <TouchableOpacity testID="room-back" style={styles.backFloat} onPress={() => router.back()}>
              <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <View style={styles.content}>
            <Text style={styles.title}>{room.name}</Text>
            <Text style={styles.type}>{room.type.replace('_', ' ')}</Text>
            <View style={styles.metaRow}>
              <View style={styles.metaPill}><Ionicons name="people" size={14} color={colors.textPrimary} /><Text style={styles.metaPillText}>{room.capacity}</Text></View>
              <View style={styles.metaPill}><Ionicons name="location" size={14} color={colors.textPrimary} /><Text style={styles.metaPillText}>{room.floor}</Text></View>
              {room.requires_approval && <View style={[styles.metaPill, { backgroundColor: colors.warningBg }]}><Ionicons name="shield-checkmark" size={14} color={colors.warningText} /><Text style={[styles.metaPillText, { color: colors.warningText }]}>Approval</Text></View>}
            </View>

            {room.amenities?.length > 0 && (
              <>
                <Text style={styles.sectionLabel}>Amenities</Text>
                <View style={styles.amenities}>{room.amenities.map((a: string) => <View key={a} style={styles.amChip}><Text style={styles.amText}>{a}</Text></View>)}</View>
              </>
            )}

            <Text style={styles.sectionLabel}>Select date</Text>
            <View style={styles.dateRow}>
              <TouchableOpacity testID="date-prev" style={styles.dateBtn} onPress={() => shiftDate(-1)}><Ionicons name="chevron-back" size={20} color={colors.textPrimary} /></TouchableOpacity>
              <Text style={styles.dateText}>{new Date(date).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</Text>
              <TouchableOpacity testID="date-next" style={styles.dateBtn} onPress={() => shiftDate(1)}><Ionicons name="chevron-forward" size={20} color={colors.textPrimary} /></TouchableOpacity>
            </View>

            <Text style={styles.sectionLabel}>Time slots</Text>
            <View style={styles.slots}>
              {SLOTS.map(h => {
                const blocked = isBlocked(h);
                const selected = startHour !== null && endHour !== null && h >= startHour && h < endHour;
                return (
                  <TouchableOpacity
                    key={h}
                    testID={`slot-${h}`}
                    style={[styles.slot, blocked && styles.slotBlocked, selected && styles.slotSelected]}
                    disabled={blocked}
                    onPress={() => onSlotPress(h)}
                  >
                    <Text style={[styles.slotText, blocked && styles.slotTextBlocked, selected && styles.slotTextSelected]}>{h}:00</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionLabel}>Booking title</Text>
            <TextInput testID="booking-title" style={styles.input} value={title} onChangeText={setTitle} placeholder="Team standup" placeholderTextColor={colors.textTertiary} />
            <TextInput testID="booking-purpose" style={[styles.input, { marginTop: 8, minHeight: 80 }]} value={purpose} onChangeText={setPurpose} placeholder="Purpose (optional)" multiline placeholderTextColor={colors.textTertiary} />
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            testID="confirm-booking"
            style={[styles.primaryBtn, submitting && { opacity: 0.6 }]}
            disabled={submitting}
            onPress={book}
          >
            {submitting ? <ActivityIndicator color="#fff" /> :
              <Text style={styles.primaryBtnText}>
                {startHour !== null ? `Book ${startHour}:00 — ${endHour}:00` : 'Select time slot'}
              </Text>
            }
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  imageWrap: { width: '100%', height: 240, backgroundColor: colors.surfaceMuted },
  image: { width: '100%', height: '100%' },
  backFloat: { position: 'absolute', top: 12, left: 16, width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  content: { padding: 24 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  type: { fontSize: 13, color: colors.textTertiary, textTransform: 'capitalize', marginTop: 4, letterSpacing: 1 },
  metaRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.surfaceMuted },
  metaPillText: { fontSize: 12, fontWeight: '600', color: colors.textPrimary },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: colors.textTertiary, textTransform: 'uppercase', letterSpacing: 1, marginTop: 24, marginBottom: 10 },
  amenities: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.primaryLight },
  amText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  dateRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 8 },
  dateBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dateText: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  slotSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight, borderWidth: 2 },
  slotBlocked: { backgroundColor: colors.surfaceMuted, opacity: 0.5 },
  slotText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  slotTextSelected: { color: colors.primary, fontWeight: '700' },
  slotTextBlocked: { color: colors.textTertiary, textDecorationLine: 'line-through' },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, fontSize: 14, color: colors.textPrimary },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
