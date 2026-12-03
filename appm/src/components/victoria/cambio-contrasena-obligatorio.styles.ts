/**
 * Estilos de components/victoria/cambio-contrasena-obligatorio.tsx
 * (misma familia visual que los modales de Gestión: tarjeta clara sobre fondo oscuro).
 */
import { StyleSheet } from 'react-native';
import { VictoriaColors } from '@/constants/victoria-theme';

export const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: { width: '100%', maxWidth: 440, maxHeight: '92%', backgroundColor: '#f8f9fa', borderRadius: 24, padding: 24 },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  titulo: { flex: 1, fontSize: 18, fontWeight: '700', color: '#1a3322' },
  texto: { fontSize: 13, color: '#556b5c', lineHeight: 19, marginBottom: 14 },
  salir: { alignSelf: 'center', marginTop: 14, paddingVertical: 6, paddingHorizontal: 12 },
  salirTexto: { fontSize: 12, color: VictoriaColors.darkerGreen, textDecorationLine: 'underline' },
});

export default styles;
