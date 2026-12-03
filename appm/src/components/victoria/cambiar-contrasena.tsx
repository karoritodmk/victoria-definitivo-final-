import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { useVictoriaToast } from '@/components/victoria/toast';
import { VictoriaColors } from '@/constants/victoria-theme';
import { cambiarContrasena, type RolCuenta } from '@/lib/cambiar-contrasena';
import { styles } from './cambiar-contrasena.styles';

const PLACEHOLDER = 'rgba(28, 53, 45, 0.5)';

/** Mismos criterios que al crear una cuenta (schemas/usuario.py). */
const CRITERIOS: { texto: string; cumple: (v: string) => boolean }[] = [
  { texto: 'Mínimo 8 caracteres', cumple: (v) => v.length >= 8 },
  { texto: 'Al menos una mayúscula', cumple: (v) => /[A-Z]/.test(v) },
  { texto: 'Al menos una minúscula', cumple: (v) => /[a-z]/.test(v) },
  { texto: 'Al menos un número', cumple: (v) => /[0-9]/.test(v) },
  { texto: 'Al menos un carácter especial', cumple: (v) => /[^A-Za-z0-9]/.test(v) },
];

/**
 * Sección plegable "Cambiar contraseña" para la ventana de Mi perfil de
 * cualquier rol: pide la contraseña actual, la nueva y su confirmación.
 *
 * Con `forzado` (cambio obligatorio de la contraseña temporal) no es plegable:
 * se muestra siempre abierta, sin cabecera, y avisa con `onCambiada` al terminar.
 */
export function CambiarContrasena({
  rol,
  forzado = false,
  onCambiada,
}: {
  rol: RolCuenta;
  forzado?: boolean;
  onCambiada?: () => void;
}) {
  const { mostrarExito } = useVictoriaToast();
  const [abierto, setAbierto] = useState(forzado);
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [ver, setVer] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const criteriosOk = CRITERIOS.every((c) => c.cumple(nueva));
  const coincide = nueva.length > 0 && nueva === confirmar;
  const puedeGuardar = actual.length > 0 && criteriosOk && coincide && !guardando;

  function limpiar() {
    setActual('');
    setNueva('');
    setConfirmar('');
    setVer(false);
    setError(null);
  }

  async function guardar() {
    if (!puedeGuardar) return;
    if (nueva === actual) {
      setError('La nueva contraseña debe ser distinta a la actual.');
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await cambiarContrasena(rol, actual, nueva);
      mostrarExito('Contraseña actualizada correctamente');
      limpiar();
      if (!forzado) setAbierto(false);
      onCambiada?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setGuardando(false);
    }
  }

  function campo(etiqueta: string, valor: string, cambiar: (v: string) => void, extra?: ReactNode) {
    return (
      <View>
        <Text style={styles.etiqueta}>{etiqueta}</Text>
        <View style={styles.campoFila}>
          <TextInput
            value={valor}
            onChangeText={cambiar}
            placeholder={etiqueta}
            placeholderTextColor={PLACEHOLDER}
            secureTextEntry={!ver}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={72}
            style={styles.input}
          />
          {extra}
        </View>
      </View>
    );
  }

  return (
    <View>
      {forzado ? null : (
        <Pressable
          style={styles.cabecera}
          onPress={() => {
            if (abierto) limpiar();
            setAbierto(!abierto);
          }}
          accessibilityRole="button">
          <Ionicons name="key-outline" size={18} color={VictoriaColors.darkGreen} />
          <Text style={styles.cabeceraTexto}>Cambiar contraseña</Text>
          <Ionicons name={abierto ? 'chevron-up' : 'chevron-down'} size={16} color={VictoriaColors.darkGreen} />
        </Pressable>
      )}

      {abierto ? (
        <View style={styles.cuerpo}>
          {campo(
            'Contraseña actual',
            actual,
            setActual,
            <Pressable
              style={styles.ojo}
              onPress={() => setVer(!ver)}
              accessibilityLabel={ver ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}>
              <Ionicons name={ver ? 'eye-off-outline' : 'eye-outline'} size={18} color={VictoriaColors.darkGreen} />
            </Pressable>
          )}
          {campo('Nueva contraseña', nueva, setNueva)}
          <View style={styles.criterios}>
            {CRITERIOS.map((c) => {
              const ok = c.cumple(nueva);
              return (
                <View key={c.texto} style={styles.criterioFila}>
                  <Ionicons
                    name={ok ? 'checkmark-circle' : 'ellipse-outline'}
                    size={13}
                    color={ok ? '#2e7d32' : 'rgba(28, 53, 45, 0.5)'}
                  />
                  <Text style={[styles.criterioTexto, ok && styles.criterioTextoOk]}>{c.texto}</Text>
                </View>
              );
            })}
          </View>
          {campo('Confirmar nueva contraseña', confirmar, setConfirmar)}
          {confirmar.length > 0 && !coincide ? <Text style={styles.error}>Las contraseñas no coinciden.</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            style={[styles.boton, !puedeGuardar && styles.botonDeshabilitado]}
            onPress={guardar}
            disabled={!puedeGuardar}
            accessibilityRole="button">
            {guardando ? (
              <ActivityIndicator color={VictoriaColors.white} size="small" />
            ) : (
              <>
                <Ionicons name="lock-closed-outline" size={15} color={VictoriaColors.white} />
                <Text style={styles.botonTexto}>Actualizar contraseña</Text>
              </>
            )}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}