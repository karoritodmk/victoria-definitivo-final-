/**
 * Estilos de app/victoria/coordinador/gestion/coordinadores/index.tsx
 * (extraídos del .tsx para mantener la pantalla ordenada).
 */
import { StyleSheet } from 'react-native';
import { VictoriaColors } from '@/constants/victoria-theme';

export const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 20 },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: VictoriaColors.darkerGreen,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  newButtonText: { color: VictoriaColors.white, fontWeight: '600', fontSize: 13 },
  cupo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  cupoTexto: { color: VictoriaColors.white, fontSize: 12, fontWeight: '600' },

  intro: { color: 'rgba(255, 255, 255, 0.75)', fontSize: 12, lineHeight: 17, marginBottom: 16 },
  errorText: { color: '#ff8a8a', marginBottom: 12 },
  vacio: { color: 'rgba(255, 255, 255, 0.7)', fontSize: 13 },

  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowInactiva: { opacity: 0.55 },
  rowMain: { flex: 1 },

  badges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 12 },
  badgePrincipal: { backgroundColor: '#e2ebd9' },
  badgePrincipalTexto: { fontSize: 10, fontWeight: '700', color: '#1a3322' },
  badgeInactivo: { backgroundColor: '#f1d9d9' },
  badgeInactivoTexto: { fontSize: 10, fontWeight: '700', color: '#7a3b3b' },
  badgeTu: { backgroundColor: 'rgba(255, 255, 255, 0.2)' },
  badgeTuTexto: { fontSize: 10, fontWeight: '700', color: VictoriaColors.white },

  accion: { padding: 8, borderRadius: 8, backgroundColor: 'rgba(255, 255, 255, 0.14)' },

  // Confirmación al desactivar
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  confirmCard: { width: '100%', maxWidth: 420, backgroundColor: '#f8f9fa', borderRadius: 20, padding: 24 },
  confirmTitulo: { fontSize: 17, fontWeight: '700', color: '#1a3322', marginBottom: 8 },
  confirmTexto: { fontSize: 13, color: '#556b5c', lineHeight: 19, marginBottom: 18 },
  confirmBotones: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  btnCancelar: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 16, backgroundColor: '#e2ebd9' },
  btnCancelarTexto: { fontSize: 13, fontWeight: '600', color: '#1a3322' },
  btnPeligro: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 16, backgroundColor: '#a33a3a' },
  btnPeligroTexto: { fontSize: 13, fontWeight: '700', color: '#ffffff' },
});

// Expo Router trata todo archivo dentro de src/app como una ruta y exige un
// export default. Esta pantalla NO se navega; el default solo evita el aviso.
export default styles;
