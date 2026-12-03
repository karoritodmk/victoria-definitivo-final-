import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { CambiarContrasena } from '@/components/victoria/cambiar-contrasena';
import { VictoriaColors } from '@/constants/victoria-theme';
import { cerrarSesion } from '@/lib/auth';
import type { RolCuenta } from '@/lib/cambiar-contrasena';
import { styles } from './cambio-contrasena-obligatorio.styles';

/**
 * Ventana que NO se puede cerrar: aparece cuando el perfil trae
 * `debe_cambiar_contrasena` (cuenta creada, o clave restablecida, por otra
 * persona). Se queda hasta que la contraseña temporal se cambia; la única otra
 * salida es cerrar sesión. Es una ayuda de pantalla: la bandera la apaga el
 * backend al cambiar la contraseña (PUT /api/{rol}/perfil/contrasena).
 */
export function CambioContrasenaObligatorio({
  rol,
  onCambiada,
}: {
  rol: RolCuenta | null;
  onCambiada: () => void;
}) {
  async function salir() {
    await cerrarSesion();
    router.replace('/login');
  }

  return (
    <Modal visible={rol !== null} transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.cabecera}>
            <Ionicons name="key-outline" size={22} color={VictoriaColors.darkerGreen} />
            <Text style={styles.titulo}>Cambia tu contraseña temporal</Text>
          </View>
          <Text style={styles.texto}>
            Tu cuenta fue creada con una contraseña temporal que conoce otra persona. Por seguridad, elige una propia
            para continuar. Como contraseña actual escribe la temporal que te entregaron.
          </Text>
          <ScrollView keyboardShouldPersistTaps="handled">
            {rol ? <CambiarContrasena rol={rol} forzado onCambiada={onCambiada} /> : null}
          </ScrollView>
          <Pressable style={styles.salir} onPress={salir} accessibilityRole="button">
            <Text style={styles.salirTexto}>Cerrar sesión</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
