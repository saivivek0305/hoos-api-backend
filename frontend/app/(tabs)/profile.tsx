import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/auth';
import { colors } from '../../src/theme';

export default function Profile() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function doLogout() {
    console.log('[HOOS] doLogout invoked');
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      console.log('[HOOS] logout() resolved');
    } catch (e) {
      console.log('[HOOS] logout error', e);
    }
    router.replace('/(auth)/login');
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.h1}>Profile</Text>

        <View style={styles.userCard}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{user?.name?.[0]?.toUpperCase()}</Text></View>
          <Text testID="profile-name" style={styles.userName}>{user?.name}</Text>
          <Text style={styles.userEmail}>{user?.email}</Text>
          <View style={styles.roleBadge}><Text style={styles.roleText}>{user?.role?.toUpperCase()}</Text></View>
        </View>

        <View style={styles.section}>
          <TouchableOpacity testID="profile-notifications" style={styles.row} onPress={() => router.push('/notifications')}>
            <View style={styles.rowIcon}><Ionicons name="notifications-outline" size={20} color={colors.primary} /></View>
            <Text style={styles.rowText}>Notifications</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </TouchableOpacity>
          <TouchableOpacity testID="profile-ai" style={styles.row} onPress={() => router.push('/ai-suggest')}>
            <View style={styles.rowIcon}><Ionicons name="sparkles-outline" size={20} color={colors.primary} /></View>
            <Text style={styles.rowText}>AI Room Suggestions</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </TouchableOpacity>
          {user?.role === 'admin' && (
            <TouchableOpacity testID="profile-admin" style={styles.row} onPress={() => router.push('/admin/room-form')}>
              <View style={styles.rowIcon}><Ionicons name="add-circle-outline" size={20} color={colors.primary} /></View>
              <Text style={styles.rowText}>Add Room</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </TouchableOpacity>
          )}
        </View>

        <Pressable testID="profile-logout" style={styles.logoutBtn} onPress={doLogout} disabled={signingOut}>
          {signingOut ? (
            <ActivityIndicator color={colors.dangerText} />
          ) : (
            <View style={styles.logoutInner}>
              <Ionicons name="log-out-outline" size={20} color={colors.dangerText} />
              <Text style={styles.logoutText}>Sign out</Text>
            </View>
          )}
        </Pressable>

        <Text style={styles.footer}>HOOS v1.0 · Hybrid Office OS</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 24, paddingBottom: 48 },
  h1: { fontSize: 28, fontWeight: '800', color: colors.textPrimary, marginBottom: 20 },
  userCard: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 24, alignItems: 'center', marginBottom: 24 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  avatarText: { fontSize: 32, fontWeight: '800', color: '#fff' },
  userName: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  userEmail: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
  roleBadge: { marginTop: 12, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.primaryLight },
  roleText: { fontSize: 11, fontWeight: '800', color: colors.primary, letterSpacing: 1 },
  section: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  logoutBtn: { padding: 16, backgroundColor: colors.dangerBg, borderRadius: 12, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  logoutInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { fontSize: 15, fontWeight: '700', color: colors.dangerText },
  footer: { textAlign: 'center', fontSize: 12, color: colors.textTertiary, marginTop: 24 },
});
