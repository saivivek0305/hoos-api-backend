import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, apiFetch } from '../../src/auth';
import { colors } from '../../src/theme';

export default function Analytics() {
  const { token } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try {
      const d = await apiFetch('/analytics/dashboard', token);
      setData(d);
    } catch (e) { console.log(e); }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  if (loading) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.primary} /></View></SafeAreaView>;

  const maxCount = Math.max(1, ...(data?.popular_rooms || []).map((p: any) => p.count));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Text style={styles.h1}>Analytics</Text>
        <Text style={styles.sub}>Workspace performance at a glance</Text>

        <View style={styles.grid}>
          <Metric label="Total bookings" value={data.total_bookings} icon="calendar" />
          <Metric label="Active rooms" value={data.total_rooms} icon="grid" />
          <Metric label="Approved" value={data.approved} icon="checkmark-circle" />
          <Metric label="Pending" value={data.pending} icon="time" />
          <Metric label="Checked in" value={data.checked_in} icon="qr-code" />
          <Metric label="Cancelled" value={data.cancelled} icon="close-circle" />
        </View>

        <View style={styles.bigCard}>
          <Text style={styles.cardLabel}>Utilization</Text>
          <Text style={styles.cardValue}>{data.utilization}%</Text>
          <View style={styles.barBg}><View style={[styles.barFill, { width: `${Math.min(100, data.utilization)}%` }]} /></View>
        </View>
        <View style={styles.bigCard}>
          <Text style={styles.cardLabel}>No-show rate</Text>
          <Text style={[styles.cardValue, { color: data.no_show_rate > 20 ? colors.dangerText : colors.successText }]}>{data.no_show_rate}%</Text>
          <View style={styles.barBg}><View style={[styles.barFill, { width: `${Math.min(100, data.no_show_rate)}%`, backgroundColor: data.no_show_rate > 20 ? colors.dangerText : colors.successText }]} /></View>
        </View>

        <Text style={styles.sectionTitle}>Popular rooms</Text>
        <View style={styles.bigCard}>
          {(data.popular_rooms || []).length === 0 ? (
            <Text style={{ color: colors.textTertiary, textAlign: 'center', padding: 16 }}>No data yet</Text>
          ) : (
            data.popular_rooms.map((p: any, i: number) => (
              <View key={i} style={styles.popRow}>
                <Text style={styles.popName}>{p.room}</Text>
                <View style={styles.popBarWrap}>
                  <View style={[styles.popBarFill, { width: `${(p.count / maxCount) * 100}%` }]} />
                </View>
                <Text style={styles.popCount}>{p.count}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Metric({ label, value, icon }: { label: string; value: any; icon: any }) {
  return (
    <View style={styles.metric}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 24, paddingBottom: 48 },
  h1: { fontSize: 28, fontWeight: '800', color: colors.textPrimary, marginTop: 12 },
  sub: { fontSize: 14, color: colors.textSecondary, marginBottom: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  metric: { width: '48%', backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 6 },
  metricValue: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  metricLabel: { fontSize: 11, color: colors.textTertiary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  bigCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 20, marginBottom: 12 },
  cardLabel: { fontSize: 12, color: colors.textTertiary, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  cardValue: { fontSize: 32, fontWeight: '800', color: colors.textPrimary, marginTop: 6, marginBottom: 10 },
  barBg: { height: 8, backgroundColor: colors.surfaceMuted, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 999 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.textPrimary, marginTop: 20, marginBottom: 12 },
  popRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 6 },
  popName: { width: 100, fontSize: 13, color: colors.textPrimary, fontWeight: '600' },
  popBarWrap: { flex: 1, height: 12, backgroundColor: colors.surfaceMuted, borderRadius: 999, overflow: 'hidden' },
  popBarFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 999 },
  popCount: { width: 30, textAlign: 'right', fontSize: 13, fontWeight: '700', color: colors.textPrimary },
});
