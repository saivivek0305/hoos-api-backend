import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { useAuth, apiFetch } from '../../src/auth';
import { colors, statusColor } from '../../src/theme';

export default function BookingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const router = useRouter();
  const [b, setB] = useState<any>(null);
  const [room, setRoom] = useState<any>(null);
  const [code, setCode] = useState('');

  async function load() {
    try {
      const data = await apiFetch(`/bookings/${id}`, token);
      setB(data);
      const r = await apiFetch(`/rooms/${data.room_id}`, token);
      setRoom(r);
    } catch (e: any) { Alert.alert('Error', e.message); }
  }
  useEffect(() => { load(); }, [id]);

  async function cancel() {
    Alert.alert('Cancel booking?', 'This cannot be undone', [
      { text: 'No', style: 'cancel' },
      { text: 'Yes', style: 'destructive', onPress: async () => {
        try {
          await apiFetch(`/bookings/${id}/cancel`, token, { method: 'POST' });
          load();
        } catch (e: any) { Alert.alert('Error', e.message); }
      } },
    ]);
  }

  async function checkin() {
    try {
      await apiFetch(`/bookings/${id}/checkin`, token, { method: 'POST', body: JSON.stringify({ code: code || b.check_in_code }) });
      Alert.alert('Checked in!');
      load();
    } catch (e: any) { Alert.alert('Check-in failed', e.message); }
  }

  if (!b || !room) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.primary} /></View></SafeAreaView>;
  const s = statusColor[b.status] || statusColor.pending;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity testID="booking-back" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Booking</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <View style={[styles.statusBox, { backgroundColor: s.bg }]}>
          <Text style={[styles.statusText, { color: s.fg }]}>{b.status.replace('_', ' ').toUpperCase()}</Text>
        </View>

        <Text style={styles.title}>{b.title}</Text>
        <Text style={styles.sub}>{room.name} · {room.floor}</Text>

        <View style={styles.card}>
          <Row icon="time-outline" label="Start" value={new Date(b.start_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} />
          <Row icon="hourglass-outline" label="End" value={new Date(b.end_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} />
          <Row icon="person-outline" label="Booked by" value={b.user_name} />
          {b.purpose && <Row icon="document-text-outline" label="Purpose" value={b.purpose} />}
        </View>

        {b.status === 'approved' && (
          <View style={styles.qrCard}>
            <Text style={styles.qrTitle}>Check-in code</Text>
            <View style={styles.qrWrap}>
              <QRCode value={`hoos:${b.booking_id}:${b.check_in_code}`} size={180} color={colors.textPrimary} backgroundColor={colors.surface} />
            </View>
            <Text style={styles.code} testID="booking-code">{b.check_in_code}</Text>
            <Text style={styles.qrHint}>Show this code at the room to check in</Text>
            <TextInput
              testID="checkin-code-input"
              placeholder="Enter code to check in"
              placeholderTextColor={colors.textTertiary}
              style={styles.codeInput}
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
            />
            <TouchableOpacity testID="checkin-btn" style={styles.primaryBtn} onPress={checkin}>
              <Text style={styles.primaryBtnText}>Check in</Text>
            </TouchableOpacity>
          </View>
        )}

        {b.status === 'checked_in' && (
          <View style={[styles.qrCard, { alignItems: 'center' }]}>
            <Ionicons name="checkmark-circle" size={48} color={colors.successText} />
            <Text style={{ marginTop: 8, fontSize: 16, fontWeight: '700', color: colors.successText }}>Checked in</Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 4 }}>at {new Date(b.checked_in_at).toLocaleTimeString()}</Text>
          </View>
        )}

        {!['cancelled', 'completed'].includes(b.status) && (
          <TouchableOpacity testID="cancel-booking" style={styles.cancelBtn} onPress={cancel}>
            <Ionicons name="close-circle-outline" size={18} color={colors.dangerText} />
            <Text style={styles.cancelText}>Cancel booking</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={18} color={colors.textTertiary} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  statusBox: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, marginBottom: 12 },
  statusText: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  sub: { fontSize: 14, color: colors.textSecondary, marginTop: 4, marginBottom: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { fontSize: 11, color: colors.textTertiary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  rowValue: { fontSize: 14, color: colors.textPrimary, fontWeight: '600', marginTop: 2 },
  qrCard: { marginTop: 20, padding: 24, backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  qrTitle: { fontSize: 12, fontWeight: '700', color: colors.textTertiary, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 16 },
  qrWrap: { padding: 16, backgroundColor: '#fff', borderRadius: 12 },
  code: { fontSize: 32, fontWeight: '800', color: colors.primary, letterSpacing: 8, marginTop: 16 },
  qrHint: { fontSize: 12, color: colors.textTertiary, marginTop: 6, textAlign: 'center' },
  codeInput: { width: '100%', marginTop: 16, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, textAlign: 'center', fontSize: 18, letterSpacing: 4, color: colors.textPrimary },
  primaryBtn: { width: '100%', backgroundColor: colors.primary, paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 10 },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  cancelBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 20, padding: 14, backgroundColor: colors.dangerBg, borderRadius: 12 },
  cancelText: { fontSize: 14, fontWeight: '700', color: colors.dangerText },
});
