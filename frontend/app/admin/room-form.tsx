import { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert, KeyboardAvoidingView, Platform, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, apiFetch } from '../../src/auth';
import { colors } from '../../src/theme';

const TYPES = [
  { key: 'meeting_room', label: 'Meeting Room' },
  { key: 'conference_hall', label: 'Conference Hall' },
  { key: 'interview_cabin', label: 'Interview Cabin' },
  { key: 'desk', label: 'Desk' },
];

export default function RoomForm() {
  const { token } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [type, setType] = useState('meeting_room');
  const [capacity, setCapacity] = useState('4');
  const [floor, setFloor] = useState('');
  const [image, setImage] = useState('https://images.pexels.com/photos/260689/pexels-photo-260689.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940');
  const [amenities, setAmenities] = useState('');
  const [reqApproval, setReqApproval] = useState(false);
  const [loading, setLoading] = useState(false);

  async function save() {
    if (!name || !floor) { Alert.alert('Missing fields'); return; }
    setLoading(true);
    try {
      await apiFetch('/rooms', token, {
        method: 'POST',
        body: JSON.stringify({
          name, type, capacity: parseInt(capacity) || 1, floor,
          image, amenities: amenities.split(',').map(s => s.trim()).filter(Boolean),
          requires_approval: reqApproval,
        }),
      });
      Alert.alert('Room created', '', [{ text: 'OK', onPress: () => router.back() }]);
    } catch (e: any) { Alert.alert('Error', e.message); }
    setLoading(false);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity testID="rf-back" onPress={() => router.back()} style={styles.backBtn}><Ionicons name="chevron-back" size={22} color={colors.textPrimary} /></TouchableOpacity>
        <Text style={styles.headerTitle}>Add Room</Text>
        <View style={{ width: 40 }} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Label>Name</Label>
          <TextInput testID="rf-name" style={styles.input} value={name} onChangeText={setName} placeholder="Aurora Boardroom" placeholderTextColor={colors.textTertiary} />

          <Label>Type</Label>
          <View style={styles.types}>
            {TYPES.map(t => (
              <TouchableOpacity key={t.key} testID={`rf-type-${t.key}`} style={[styles.typeChip, type === t.key && styles.typeChipActive]} onPress={() => setType(t.key)}>
                <Text style={[styles.typeText, type === t.key && { color: colors.primary, fontWeight: '700' }]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Label>Capacity</Label>
          <TextInput testID="rf-capacity" style={styles.input} value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />

          <Label>Floor</Label>
          <TextInput testID="rf-floor" style={styles.input} value={floor} onChangeText={setFloor} placeholder="3F" placeholderTextColor={colors.textTertiary} />

          <Label>Image URL</Label>
          <TextInput testID="rf-image" style={styles.input} value={image} onChangeText={setImage} autoCapitalize="none" />

          <Label>Amenities (comma separated)</Label>
          <TextInput testID="rf-amenities" style={styles.input} value={amenities} onChangeText={setAmenities} placeholder="TV, Whiteboard" placeholderTextColor={colors.textTertiary} />

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Requires approval</Text>
            <Switch testID="rf-approval" value={reqApproval} onValueChange={setReqApproval} trackColor={{ true: colors.primary, false: colors.border }} />
          </View>

          <TouchableOpacity testID="rf-save" style={[styles.btn, loading && { opacity: 0.6 }]} disabled={loading} onPress={save}>
            <Text style={styles.btnText}>{loading ? 'Saving...' : 'Create room'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Label({ children }: any) { return <Text style={styles.label}>{children}</Text>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  scroll: { padding: 24 },
  label: { fontSize: 12, fontWeight: '700', color: colors.textTertiary, textTransform: 'uppercase', letterSpacing: 1, marginTop: 12, marginBottom: 6 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, fontSize: 14, color: colors.textPrimary },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  typeChipActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight, borderWidth: 2 },
  typeText: { fontSize: 13, color: colors.textSecondary },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, padding: 14, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  switchLabel: { fontSize: 14, color: colors.textPrimary, fontWeight: '600' },
  btn: { backgroundColor: colors.primary, padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 24 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
