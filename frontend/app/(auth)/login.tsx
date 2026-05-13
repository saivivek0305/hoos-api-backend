import { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, Link } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/auth';
import { colors } from '../../src/theme';

export default function Login() {
  const { login, googleSession, user } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) router.replace('/(tabs)');
  }, [user]);

  // Web: handle redirect hash for Google session
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const hash = window.location.hash;
    const search = window.location.search;
    let sid: string | null = null;
    if (hash.includes('session_id=')) sid = new URLSearchParams(hash.slice(1)).get('session_id');
    else if (search.includes('session_id=')) sid = new URLSearchParams(search).get('session_id');
    if (sid) {
      window.history.replaceState(null, '', window.location.pathname);
      handleSession(sid);
    }
  }, []);

  async function handleSession(sid: string) {
    setLoading(true);
    try {
      // Exchange session_id for session_token
      const r = await fetch('https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data', {
        headers: { 'X-Session-ID': sid },
      });
      if (!r.ok) throw new Error('Session exchange failed');
      const d = await r.json();
      await googleSession(d.session_token);
      router.replace('/(tabs)');
    } catch (e: any) {
      Alert.alert('Google sign-in failed', e.message);
    }
    setLoading(false);
  }

  async function doLogin() {
    if (!email || !password) {
      Alert.alert('Missing', 'Enter email and password');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
      router.replace('/(tabs)');
    } catch (e: any) {
      Alert.alert('Login failed', e.message);
    }
    setLoading(false);
  }

  async function googleLogin() {
    setLoading(true);
    try {
      const redirectUrl = Platform.OS === 'web'
        ? window.location.origin + '/(auth)/login'
        : Linking.createURL('auth');
      const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
      if (Platform.OS === 'web') {
        window.location.href = authUrl;
        return;
      }
      const res = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
      if (res.type === 'success' && res.url) {
        const url = new URL(res.url);
        const sid = url.searchParams.get('session_id')
          || new URLSearchParams(url.hash.slice(1)).get('session_id');
        if (sid) await handleSession(sid);
      }
    } catch (e: any) {
      Alert.alert('Google sign-in failed', e.message);
    }
    setLoading(false);
  }

  function fillDemo(role: 'admin' | 'hr' | 'employee') {
    if (role === 'admin') { setEmail('admin@hoos.com'); setPassword('admin123'); }
    else if (role === 'hr') { setEmail('hr@hoos.com'); setPassword('hr123456'); }
    else { setEmail('employee@hoos.com'); setPassword('emp12345'); }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.logoWrap}>
            <View style={styles.logoBadge}><Ionicons name="business" size={28} color="#fff" /></View>
            <Text style={styles.brand}>HOOS</Text>
            <Text style={styles.tagline}>Hybrid Office Operating System</Text>
          </View>

          <Text style={styles.h1}>Welcome back</Text>
          <Text style={styles.sub}>Sign in to manage your workspace</Text>

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              testID="login-email-input"
              style={styles.input}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              placeholder="you@company.com"
              placeholderTextColor={colors.textTertiary}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              testID="login-password-input"
              style={styles.input}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={colors.textTertiary}
            />
          </View>

          <TouchableOpacity
            testID="login-submit-button"
            style={[styles.primaryBtn, loading && { opacity: 0.6 }]}
            onPress={doLogin}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Sign in</Text>}
          </TouchableOpacity>

          <View style={styles.divider}><View style={styles.line} /><Text style={styles.dividerText}>OR</Text><View style={styles.line} /></View>

          <TouchableOpacity
            testID="login-google-button"
            style={styles.googleBtn}
            onPress={googleLogin}
            disabled={loading}
          >
            <Ionicons name="logo-google" size={20} color={colors.textPrimary} />
            <Text style={styles.googleBtnText}>Continue with Google</Text>
          </TouchableOpacity>

          <Link href="/(auth)/signup" asChild>
            <TouchableOpacity testID="login-goto-signup" style={styles.linkBtn}>
              <Text style={styles.linkText}>
                Don't have an account? <Text style={{ color: colors.primary, fontWeight: '700' }}>Sign up</Text>
              </Text>
            </TouchableOpacity>
          </Link>

          <View style={styles.demoBox}>
            <Text style={styles.demoTitle}>Quick demo</Text>
            <View style={styles.demoRow}>
              <TouchableOpacity testID="demo-admin" style={styles.demoChip} onPress={() => fillDemo('admin')}><Text style={styles.demoChipText}>Admin</Text></TouchableOpacity>
              <TouchableOpacity testID="demo-hr" style={styles.demoChip} onPress={() => fillDemo('hr')}><Text style={styles.demoChipText}>HR</Text></TouchableOpacity>
              <TouchableOpacity testID="demo-employee" style={styles.demoChip} onPress={() => fillDemo('employee')}><Text style={styles.demoChipText}>Employee</Text></TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 24, paddingBottom: 48 },
  logoWrap: { alignItems: 'center', marginTop: 16, marginBottom: 32 },
  logoBadge: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  brand: { fontSize: 28, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.5 },
  tagline: { fontSize: 13, color: colors.textTertiary, marginTop: 4, letterSpacing: 1, textTransform: 'uppercase' },
  h1: { fontSize: 28, fontWeight: '800', color: colors.textPrimary, marginBottom: 4 },
  sub: { fontSize: 15, color: colors.textSecondary, marginBottom: 24 },
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, fontSize: 15, color: colors.textPrimary },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { marginHorizontal: 12, fontSize: 12, color: colors.textTertiary, fontWeight: '600' },
  googleBtn: { flexDirection: 'row', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', gap: 10 },
  googleBtnText: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  linkBtn: { alignItems: 'center', marginTop: 20 },
  linkText: { fontSize: 14, color: colors.textSecondary },
  demoBox: { marginTop: 28, padding: 16, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  demoTitle: { fontSize: 12, fontWeight: '700', color: colors.textTertiary, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 10 },
  demoRow: { flexDirection: 'row', gap: 8 },
  demoChip: { flex: 1, paddingVertical: 10, borderRadius: 8, backgroundColor: colors.primaryLight, alignItems: 'center' },
  demoChipText: { fontSize: 13, fontWeight: '700', color: colors.primary },
});
