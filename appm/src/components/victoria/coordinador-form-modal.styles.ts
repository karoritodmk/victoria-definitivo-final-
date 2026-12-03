/**
 * Estilos de components/victoria/coordinador-form-modal.tsx
 * (misma familia visual que los modales de Gestión: tarjeta clara, campos con borde).
 */
import { StyleSheet } from 'react-native';
import { VictoriaColors } from '@/constants/victoria-theme';

export const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: { width: '100%', maxWidth: 520, maxHeight: '92%', backgroundColor: '#f8f9fa', borderRadius: 24, padding: 24 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  titulo: { fontSize: 18, fontWeight: '700', color: '#1a3322' },
  loader: { marginVertical: 20 },

  seccion: { fontSize: 11, letterSpacing: 0.5, color: VictoriaColors.darkerGreen, marginTop: 8, marginBottom: 8, fontWeight: '700' },
  etiqueta: { fontSize: 12, color: '#556b5c', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    marginBottom: 12,
    fontSize: 14,
    color: '#1a3322',
    backgroundColor: '#ffffff',
    ...({ outlineStyle: 'none' } as object),
  },
  inputFecha: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 14,
    marginBottom: 12,
    backgroundColor: '#ffffff',
  },
  fila: { flexDirection: 'row', gap: 10 },
  columna: { flex: 1 },
  ayuda: { fontSize: 11, color: '#889b8a', marginBottom: 12, lineHeight: 15 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingVertical: 7, paddingHorizontal: 13, borderRadius: 20, backgroundColor: '#e2ebd9' },
  chipActivo: { backgroundColor: VictoriaColors.darkerGreen },
  chipTexto: { fontSize: 12, fontWeight: '600', color: '#1a3322' },
  chipTextoActivo: { color: '#ffffff' },

  claveFila: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  claveInput: { flex: 1, marginBottom: 0 },
  claveBoton: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#e2ebd9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  claveBotonTexto: { fontSize: 12, fontWeight: '600', color: '#1a3322' },

  permiso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#eef3ee',
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
    marginBottom: 6,
  },
  permisoTextos: { flex: 1 },
  permisoTitulo: { fontSize: 13, fontWeight: '700', color: '#1a3322' },
  permisoDetalle: { fontSize: 11, color: '#556b5c', marginTop: 2, lineHeight: 15 },

  error: { color: '#b3261e', fontSize: 12, marginTop: 6, marginBottom: 4 },
  guardar: { backgroundColor: VictoriaColors.darkerGreen, borderRadius: 20, paddingVertical: 12, alignItems: 'center', marginTop: 10 },
  guardarDeshabilitado: { opacity: 0.5 },
  guardarTexto: { color: '#ffffff', fontWeight: '700', fontSize: 14 },

  // Confirmación al quitar el permiso de principal
  confirmaCaja: { marginTop: 10, backgroundColor: '#fbeeee', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#e6c4c4' },
  confirmaTitulo: { fontSize: 14, fontWeight: '700', color: '#7a3b3b', marginBottom: 6 },
  confirmaTexto: { fontSize: 12, color: '#6b4a4a', lineHeight: 17, marginBottom: 12 },
  confirmaBotones: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  confirmaCancelar: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 16, backgroundColor: '#e2ebd9' },
  confirmaCancelarTexto: { fontSize: 13, fontWeight: '600', color: '#1a3322' },
  confirmaPeligro: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 16, backgroundColor: '#a33a3a' },
  confirmaPeligroTexto: { fontSize: 13, fontWeight: '700', color: '#ffffff' },
});
