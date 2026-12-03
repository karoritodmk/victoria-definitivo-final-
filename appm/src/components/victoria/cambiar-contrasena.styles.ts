/**
 * Estilos de components/victoria/cambiar-contrasena.tsx
 * (misma estética que las casillas de mi-perfil-instructor-modal.styles.ts).
 */
import { StyleSheet } from 'react-native';
import { VictoriaColors, VictoriaRadius } from '@/constants/victoria-theme';

export const styles = StyleSheet.create({
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: VictoriaRadius.pill,
    backgroundColor: 'rgba(28, 53, 45, 0.1)',
  },
  cabeceraTexto: { flex: 1, fontSize: 13, fontWeight: '600', color: VictoriaColors.darkGreen },
  cuerpo: { gap: 8, marginTop: 6 },
  etiqueta: { fontSize: 12, color: VictoriaColors.textOnLight, marginLeft: 6 },
  campoFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: 'rgba(143, 164, 126, 0.5)',
    borderRadius: VictoriaRadius.pill,
    borderWidth: 1,
    borderColor: 'rgba(20, 53, 32, 0.25)',
    paddingVertical: 9,
    paddingHorizontal: 16,
    fontSize: 13,
    color: VictoriaColors.darkGreen,
    ...({ outlineStyle: 'none' } as object),
  },
  ojo: { padding: 6 },
  criterios: { gap: 3, marginLeft: 6, marginTop: 2 },
  criterioFila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  criterioTexto: { fontSize: 11, color: 'rgba(28, 53, 45, 0.7)' },
  criterioTextoOk: { color: '#2e7d32' },
  error: { color: '#b3261e', fontSize: 12 },
  boton: {
    backgroundColor: VictoriaColors.darkGreen,
    borderRadius: VictoriaRadius.pill,
    paddingVertical: 11,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  botonDeshabilitado: { opacity: 0.45 },
  botonTexto: { color: VictoriaColors.white, fontSize: 13, fontWeight: '600' },
});