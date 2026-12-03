import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  caja: {
    backgroundColor: 'rgba(143, 164, 126, 0.35)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(20, 53, 32, 0.25)',
    padding: 16,
    gap: 8,
  },
  titulo: { fontSize: 15, fontWeight: '700', color: '#143520' },
  linea: { fontSize: 13, lineHeight: 19, color: '#1c352d' },
  claveEtiqueta: { fontSize: 12, color: '#1c352d', opacity: 0.8, marginTop: 4 },
  clave: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 2,
    color: '#143520',
    ...({ userSelect: 'all' } as object),
  },
  aviso: { fontSize: 12, lineHeight: 17, color: '#7a4b00' },
});
