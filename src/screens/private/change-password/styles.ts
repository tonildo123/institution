import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#efeae2' },
  content: { padding: 24, paddingTop: 48, flexGrow: 1 },
  card: { backgroundColor: '#ffffff', borderRadius: 16, padding: 20 },
  title: { fontSize: 22, fontWeight: '700', color: '#111b21', marginBottom: 8 },
  subtitle: { fontSize: 15, color: '#54656f', marginBottom: 20, lineHeight: 21 },
  label: { fontSize: 13, fontWeight: '600', color: '#54656f', marginBottom: 6, marginTop: 12 },
  input: {
    borderWidth: 1, borderColor: '#d1d7db', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 16, color: '#111b21', backgroundColor: '#ffffff',
  },
  toggle: { alignSelf: 'flex-end', paddingVertical: 10 },
  toggleText: { color: '#0c6b58', fontSize: 14, fontWeight: '600' },
  error: { color: '#c62828', fontSize: 14, marginTop: 8 },
  button: { backgroundColor: '#0c6b58', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  logout: { alignItems: 'center', paddingVertical: 16 },
  logoutText: { color: '#54656f', fontSize: 15 },
});
