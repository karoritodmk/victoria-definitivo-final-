import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { VictoriaColors } from '@/constants/victoria-theme';
import { type Coordinacion, obtenerCoordinaciones } from '@/lib/coordinaciones';
import {
  type Coordinador,
  type CoordinadorCambios,
  contrasenaInvalida,
  crearCoordinador,
  editarCoordinador,
  generarContrasenaTemporal,
  TIPOS_DOCUMENTO,
} from '@/lib/coordinadores';
import { obtenerSedesGestion, type Sede } from '@/lib/sedes';
import { styles } from './coordinador-form-modal.styles';

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_TELEFONO = /^[0-9+()\-\s]{7,20}$/;
const REGEX_DOCUMENTO = /^[A-Za-z0-9]{4,20}$/;
const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const PLACEHOLDER = '#8a8a8a';

function fechaValida(valor: string): boolean {
  if (!REGEX_FECHA.test(valor)) return false;
  const d = new Date(`${valor}T00:00:00`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

/**
 * Ventana para CREAR o EDITAR un coordinador (solo la ven los coordinadores
 * principales). Sin `coordinador` -> crear; con `coordinador` -> editar.
 *
 * - El «usuario» con el que entra es su número de documento.
 * - La contraseña la define quien lo crea (temporal); al editar, escribir una
 *   nueva la RESTABLECE y dejarla vacía la conserva.
 * - «Puede gestionar coordinadores» es el permiso de principal: máximo
 *   `maximoPrincipales` en total (el backend lo valida; aquí solo se avisa).
 */
export function CoordinadorFormModal({
  visible,
  onClose,
  onGuardado,
  coordinador,
  principalesActuales,
  maximoPrincipales,
}: {
  visible: boolean;
  onClose: () => void;
  onGuardado: (mensaje: string) => void;
  coordinador: Coordinador | null;
  principalesActuales: number;
  maximoPrincipales: number;
}) {
  const editando = coordinador !== null;

  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [tipoDocumento, setTipoDocumento] = useState('CC');
  const [numeroDocumento, setNumeroDocumento] = useState('');
  const [fechaNacimiento, setFechaNacimiento] = useState('');
  const [correoPersonal, setCorreoPersonal] = useState('');
  const [correoSena, setCorreoSena] = useState('');
  const [telefono, setTelefono] = useState('');
  const [idCoordinacion, setIdCoordinacion] = useState<number | null>(null);
  const [idSede, setIdSede] = useState<number | null>(null);
  const [contrasena, setContrasena] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [esPrincipal, setEsPrincipal] = useState(false);

  const [coordinaciones, setCoordinaciones] = useState<Coordinacion[] | null>(null);
  const [sedes, setSedes] = useState<Sede[] | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Quitar el permiso de principal pide una confirmación aparte (no basta un clic en el interruptor).
  const [confirmandoQuitarPermiso, setConfirmandoQuitarPermiso] = useState(false);

  // Cada vez que se abre: se rellena (editar) o se limpia (crear), y se traen coordinaciones y sedes.
  useEffect(() => {
    if (!visible) return;
    setNombre(coordinador?.nombre ?? '');
    setApellido(coordinador?.apellido ?? '');
    setTipoDocumento(coordinador?.tipo_documento ?? 'CC');
    setNumeroDocumento(coordinador?.numero_documento ?? '');
    setFechaNacimiento(coordinador?.fecha_nacimiento?.slice(0, 10) ?? '');
    setCorreoPersonal(coordinador?.correo_personal ?? '');
    setCorreoSena(coordinador?.correo_sena ?? '');
    setTelefono(coordinador?.telefono ?? '');
    setIdCoordinacion(coordinador?.id_coordinacion ?? null);
    setIdSede(coordinador?.id_sede ?? null);
    setContrasena('');
    setVerClave(false);
    setEsPrincipal(coordinador?.es_coordinador_principal ?? false);
    setError(null);
    setConfirmandoQuitarPermiso(false);

    let cancelado = false;
    obtenerCoordinaciones()
      .then((r) => !cancelado && setCoordinaciones(r))
      .catch(() => !cancelado && setCoordinaciones([]));
    obtenerSedesGestion()
      .then((r) => !cancelado && setSedes(r))
      .catch(() => !cancelado && setSedes([]));
    return () => {
      cancelado = true;
    };
  }, [visible, coordinador]);

  // ¿Se puede encender el permiso? Solo si queda cupo (o ya lo tenía) y la cuenta está activa.
  const yaEraPrincipal = coordinador?.es_coordinador_principal ?? false;
  const cupoLleno = !yaEraPrincipal && principalesActuales >= maximoPrincipales;
  const cuentaInactiva = editando && (coordinador?.estado ?? 'activo').toLowerCase() !== 'activo';
  const permisoBloqueado = cupoLleno || cuentaInactiva;

  function validar(): string | null {
    if (!nombre.trim()) return 'El nombre es obligatorio.';
    if (!REGEX_DOCUMENTO.test(numeroDocumento.trim())) {
      return 'El documento debe tener entre 4 y 20 caracteres, solo letras y números.';
    }
    if (!fechaValida(fechaNacimiento.trim())) return 'La fecha de nacimiento debe tener el formato AAAA-MM-DD.';
    if (!REGEX_CORREO.test(correoPersonal.trim())) return 'Escribe un correo personal válido.';
    if (!REGEX_CORREO.test(correoSena.trim())) return 'Escribe un correo SENA válido.';
    if (telefono.trim() && !REGEX_TELEFONO.test(telefono.trim())) return 'El teléfono debe tener entre 7 y 20 dígitos.';
    if (!editando || contrasena) {
      if (!contrasena) return 'La contraseña temporal es obligatoria.';
      const faltas = contrasenaInvalida(contrasena);
      if (faltas) return faltas;
    }
    return null;
  }

  // Al editar solo se envía lo que cambió.
  function cambiosRealizados(): CoordinadorCambios {
    if (!coordinador) return {};
    const c: CoordinadorCambios = {};
    if (nombre.trim() !== coordinador.nombre) c.nombre = nombre.trim();
    if (apellido.trim() !== (coordinador.apellido ?? '')) c.apellido = apellido.trim() || null;
    if (tipoDocumento !== coordinador.tipo_documento) c.tipo_documento = tipoDocumento;
    if (numeroDocumento.trim() !== coordinador.numero_documento) c.numero_documento = numeroDocumento.trim();
    if (fechaNacimiento.trim() !== coordinador.fecha_nacimiento.slice(0, 10)) c.fecha_nacimiento = fechaNacimiento.trim();
    if (correoPersonal.trim() !== coordinador.correo_personal) c.correo_personal = correoPersonal.trim();
    if (correoSena.trim() !== coordinador.correo_sena) c.correo_sena = correoSena.trim();
    if (telefono.trim() !== (coordinador.telefono ?? '')) c.telefono = telefono.trim() || null;
    if (idCoordinacion !== coordinador.id_coordinacion) c.id_coordinacion = idCoordinacion;
    if (idSede !== coordinador.id_sede) c.id_sede = idSede;
    if (esPrincipal !== coordinador.es_coordinador_principal) c.es_coordinador_principal = esPrincipal;
    if (contrasena) c.contrasena = contrasena;
    return c;
  }

  const hayCambios = !editando || Object.keys(cambiosRealizados()).length > 0;

  async function guardar(permisoConfirmado = false) {
    if (guardando || !hayCambios) return;
    const problema = validar();
    if (problema) {
      setError(problema);
      return;
    }
    if (editando && yaEraPrincipal && !esPrincipal && !permisoConfirmado) {
      setConfirmandoQuitarPermiso(true);
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      if (!coordinador) {
        await crearCoordinador({
          nombre: nombre.trim(),
          apellido: apellido.trim() || undefined,
          tipo_documento: tipoDocumento,
          numero_documento: numeroDocumento.trim(),
          fecha_nacimiento: fechaNacimiento.trim(),
          correo_personal: correoPersonal.trim(),
          correo_sena: correoSena.trim(),
          telefono: telefono.trim() || undefined,
          id_coordinacion: idCoordinacion ?? undefined,
          id_sede: idSede ?? undefined,
          contrasena,
          es_coordinador_principal: esPrincipal,
        });
        onGuardado(`Coordinador creado. Su usuario es ${numeroDocumento.trim()} y entra con la contraseña temporal que le asignaste.`);
      } else {
        await editarCoordinador(coordinador.id_usuario, cambiosRealizados());
        onGuardado('Coordinador actualizado correctamente');
      }
      onClose();
    } catch (err: any) {
      setError(err?.message ?? 'No se pudo guardar.');
    } finally {
      setGuardando(false);
      setConfirmandoQuitarPermiso(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <Text style={styles.titulo}>{editando ? 'Editar coordinador' : 'Añadir coordinador'}</Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Cerrar">
              <Ionicons name="close" size={20} color="#556b5c" />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={styles.seccion}>DATOS PERSONALES</Text>

            <View style={styles.fila}>
              <View style={styles.columna}>
                <TextInput value={nombre} onChangeText={setNombre} placeholder="Nombre *" placeholderTextColor={PLACEHOLDER} style={styles.input} maxLength={100} />
              </View>
              <View style={styles.columna}>
                <TextInput value={apellido} onChangeText={setApellido} placeholder="Apellido" placeholderTextColor={PLACEHOLDER} style={styles.input} maxLength={100} />
              </View>
            </View>

            <Text style={styles.etiqueta}>Tipo de documento</Text>
            <View style={styles.chips}>
              {TIPOS_DOCUMENTO.map((t) => (
                <Pressable key={t} onPress={() => setTipoDocumento(t)} style={[styles.chip, tipoDocumento === t && styles.chipActivo]}>
                  <Text style={[styles.chipTexto, tipoDocumento === t && styles.chipTextoActivo]}>{t}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={numeroDocumento}
              onChangeText={setNumeroDocumento}
              placeholder="Número de documento *"
              placeholderTextColor={PLACEHOLDER}
              style={styles.input}
              autoCapitalize="characters"
              maxLength={20}
            />
            <Text style={styles.ayuda}>Este número es el «usuario» con el que el coordinador inicia sesión.</Text>

            <Text style={styles.etiqueta}>Fecha de nacimiento *</Text>
            {Platform.OS === 'web' ? (
              <View style={styles.inputFecha}>
                <input
                  type="date"
                  value={fechaNacimiento}
                  onChange={(e) => setFechaNacimiento(e.target.value)}
                  style={{
                    width: '100%',
                    border: 'none',
                    outline: 'none',
                    background: 'transparent',
                    fontSize: 14,
                    color: '#1a3322',
                    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
                  }}
                />
              </View>
            ) : (
              <TextInput
                value={fechaNacimiento}
                onChangeText={setFechaNacimiento}
                placeholder="AAAA-MM-DD"
                placeholderTextColor={PLACEHOLDER}
                style={styles.input}
                maxLength={10}
              />
            )}

            <TextInput value={correoPersonal} onChangeText={setCorreoPersonal} placeholder="Correo personal *" placeholderTextColor={PLACEHOLDER} style={styles.input} autoCapitalize="none" keyboardType="email-address" maxLength={100} />
            <TextInput value={correoSena} onChangeText={setCorreoSena} placeholder="Correo SENA *" placeholderTextColor={PLACEHOLDER} style={styles.input} autoCapitalize="none" keyboardType="email-address" maxLength={100} />
            <TextInput value={telefono} onChangeText={setTelefono} placeholder="Teléfono" placeholderTextColor={PLACEHOLDER} style={styles.input} keyboardType="phone-pad" maxLength={20} />

            <Text style={styles.seccion}>ASIGNACIÓN (OPCIONAL)</Text>
            {coordinaciones === null || sedes === null ? (
              <ActivityIndicator color={VictoriaColors.darkerGreen} style={styles.loader} />
            ) : (
              <>
                <Text style={styles.etiqueta}>Coordinación</Text>
                <View style={styles.chips}>
                  <Pressable onPress={() => setIdCoordinacion(null)} style={[styles.chip, idCoordinacion === null && styles.chipActivo]}>
                    <Text style={[styles.chipTexto, idCoordinacion === null && styles.chipTextoActivo]}>Ninguna</Text>
                  </Pressable>
                  {coordinaciones.map((c) => (
                    <Pressable key={c.id_coordinacion} onPress={() => setIdCoordinacion(c.id_coordinacion)} style={[styles.chip, idCoordinacion === c.id_coordinacion && styles.chipActivo]}>
                      <Text style={[styles.chipTexto, idCoordinacion === c.id_coordinacion && styles.chipTextoActivo]}>{c.nombre_coordinacion}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.etiqueta}>Sede</Text>
                <View style={styles.chips}>
                  <Pressable onPress={() => setIdSede(null)} style={[styles.chip, idSede === null && styles.chipActivo]}>
                    <Text style={[styles.chipTexto, idSede === null && styles.chipTextoActivo]}>Ninguna</Text>
                  </Pressable>
                  {sedes.map((s) => (
                    <Pressable key={s.id_sede} onPress={() => setIdSede(s.id_sede)} style={[styles.chip, idSede === s.id_sede && styles.chipActivo]}>
                      <Text style={[styles.chipTexto, idSede === s.id_sede && styles.chipTextoActivo]}>{s.nombre}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}

            <Text style={styles.seccion}>{editando ? 'RESTABLECER CONTRASEÑA (OPCIONAL)' : 'CONTRASEÑA TEMPORAL *'}</Text>
            <View style={styles.claveFila}>
              <TextInput
                value={contrasena}
                onChangeText={setContrasena}
                placeholder={editando ? 'Déjala vacía para conservar la actual' : 'Contraseña'}
                placeholderTextColor={PLACEHOLDER}
                style={[styles.input, styles.claveInput]}
                secureTextEntry={!verClave}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Pressable style={styles.claveBoton} onPress={() => setVerClave((v) => !v)} accessibilityLabel={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                <Ionicons name={verClave ? 'eye-off-outline' : 'eye-outline'} size={16} color="#1a3322" />
              </Pressable>
              <Pressable
                style={styles.claveBoton}
                onPress={() => {
                  setContrasena(generarContrasenaTemporal());
                  setVerClave(true); // se muestra para poder entregársela
                }}>
                <Ionicons name="key-outline" size={16} color="#1a3322" />
                <Text style={styles.claveBotonTexto}>Generar</Text>
              </Pressable>
            </View>
            <Text style={styles.ayuda}>
              Mínimo 8 caracteres, con mayúscula, minúscula, número y carácter especial. Se guarda cifrada: anótala
              antes de guardar, porque después no se puede volver a ver.
            </Text>

            <Text style={styles.seccion}>PERMISOS</Text>
            <View style={styles.permiso}>
              <View style={styles.permisoTextos}>
                <Text style={styles.permisoTitulo}>Puede gestionar coordinadores</Text>
                <Text style={styles.permisoDetalle}>
                  {cuentaInactiva
                    ? 'Reactiva la cuenta antes de darle este permiso.'
                    : cupoLleno
                      ? `Ya hay ${maximoPrincipales} coordinadores principales. Quita el permiso a uno para dárselo a este.`
                      : `Coordinadores principales: ${principalesActuales} de ${maximoPrincipales}. Sin este permiso es un coordinador normal: ve todo lo mismo, pero no administra otros coordinadores.`}
                </Text>
              </View>
              <Switch
                value={esPrincipal}
                onValueChange={setEsPrincipal}
                disabled={permisoBloqueado}
                trackColor={{ false: '#c9d3c9', true: VictoriaColors.darkerGreen }}
              />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            {confirmandoQuitarPermiso ? (
              <View style={styles.confirmaCaja}>
                <Text style={styles.confirmaTitulo}>¿Quitar el permiso de principal a {nombre.trim() || 'este coordinador'}?</Text>
                <Text style={styles.confirmaTexto}>
                  Dejará de poder crear, editar y desactivar coordinadores desde este mismo momento. Podrás devolverle
                  el permiso mientras haya cupo ({principalesActuales} de {maximoPrincipales} principales hoy). Una vez
                  sin el permiso, su cuenta también se podrá desactivar.
                </Text>
                <View style={styles.confirmaBotones}>
                  <Pressable
                    style={styles.confirmaCancelar}
                    onPress={() => setConfirmandoQuitarPermiso(false)}
                    disabled={guardando}>
                    <Text style={styles.confirmaCancelarTexto}>Cancelar</Text>
                  </Pressable>
                  <Pressable style={styles.confirmaPeligro} onPress={() => guardar(true)} disabled={guardando}>
                    {guardando ? (
                      <ActivityIndicator color="#ffffff" size="small" />
                    ) : (
                      <Text style={styles.confirmaPeligroTexto}>Sí, quitar permiso</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                style={[styles.guardar, (guardando || !hayCambios) && styles.guardarDeshabilitado]}
                onPress={() => guardar()}
                disabled={guardando || !hayCambios}>
                {guardando ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.guardarTexto}>{editando ? 'Guardar cambios' : 'Añadir coordinador'}</Text>
                )}
              </Pressable>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
