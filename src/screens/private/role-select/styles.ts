import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#efeae2' },
  content: { padding: 24, paddingTop: 48, flexGrow: 1 },
  title: { fontSize: 22, fontWeight: '700', color: '#111b21', marginBottom: 8 },
  subtitle: { fontSize: 15, color: '#54656f', marginBottom: 24, lineHeight: 21 },
  option: {
    backgroundColor: '#ffffff', borderRadius: 14, padding: 18, marginBottom: 12,
    borderWidth: 1, borderColor: '#d1d7db',
  },
  optionTitle: { fontSize: 17, fontWeight: '700', color: '#0c6b58' },
  optionDetail: { fontSize: 14, color: '#54656f', marginTop: 4 },
  logout: { alignItems: 'center', paddingVertical: 16, marginTop: 8 },
  logoutText: { color: '#54656f', fontSize: 15 },
});
