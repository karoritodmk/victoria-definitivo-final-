import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ConfirmarEliminarModal } from '@/components/victoria/confirmar-eliminar-modal';
import { CredencialesAviso } from '@/components/victoria/credenciales-aviso';
import { HojaVidaModal, nombreDeHojaVida } from '@/components/victoria/hoja-vida-modal';
import { styles } from '@/components/victoria/instructor-perfil.styles';
import { VictoriaScreenShell } from '@/components/victoria/screen-shell';
import { useVictoriaToast } from '@/components/victoria/toast';
import { ExitButton, FloatingActionPill } from '@/components/victoria/ui';
import { VictoriaColors } from '@/constants/victoria-theme';
import { elegirDocumento } from '@/lib/documentos';
import { reenviarCredenciales } from '@/lib/aprendices';
import { eliminarInstructor } from '@/lib/instructores';
import {
  actualizarContratoInstructor,
  type ComentarioInstructor,
  enviarComentarioInstructor,
  ESTADOS_CONTRATO,
  type InstructorPerfil,
  obtenerComentariosInstructor,
  obtenerPerfilInstructor,
  subirHojaVidaInstructor,
  TIPOS_CONTRATO,
} from '@/lib/instructor-perfil';
import { useRoleGuard } from '@/lib/role-guard';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "7 de octubre, 2026". El backend guarda la hora en UTC sin zona. */
function formatearFecha(valor: string): string {
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(valor) ? valor : `${valor}Z`);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} de ${MESES[d.getMonth()]}, ${d.getFullYear()}`;
}

/** Desplegable en línea: la lista de opciones aparece justo debajo del campo. */
function Selector({
  etiqueta,
  valor,
  opciones,
  abierto,
  onToggle,
  onElegir,
}: {
  etiqueta: string;
  valor: string;
  opciones: readonly string[];
  abierto: boolean;
  onToggle: () => void;
  onElegir: (v: string) => void;
}) {
  // Si hay un valor antiguo escrito a mano que no está en la lista, se muestra igual.
  const lista = ['', ...opciones, ...(valor && !opciones.includes(valor) ? [valor] : [])];
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <Pressable style={styles.select} onPress={onToggle} accessibilityRole="button">
        <Text style={styles.selectTexto}>{valor || 'Sin asignar'}</Text>
        <Ionicons name={abierto ? 'chevron-up' : 'chevron-down'} size={16} color="#556b5c" />
      </Pressable>
      {abierto ? (
        <View style={styles.opciones}>
          {lista.map((o) => (
            <Pressable
              key={o || 'sin'}
              style={[styles.opcion, valor === o && styles.opcionActiva]}
              onPress={() => onElegir(o)}>
              <Text style={[styles.opcionTexto, valor === o && styles.opcionTextoActiva]}>{o || 'Sin asignar'}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Perfil del instructor visto por el coordinador: datos personales,
 * información contractual (tipo y estado del contrato) y comentarios.
 * Se abre desde "Instructor jefe" de una ficha o desde la pestaña Instructores.
 */
export default function CoordinadorInstructorPerfilScreen() {
  const perfil = useRoleGuard(['coordinador']);
  const { idInstructor, idSede, desde } = useLocalSearchParams<{
    idInstructor: string;
    idSede?: string;
    desde?: string;
  }>();
  const idNum = Number(idInstructor);
  const { mostrarExito, mostrarError } = useVictoriaToast();

  const [instructor, setInstructor] = useState<InstructorPerfil | null>(null);
  const [comentarios, setComentarios] = useState<ComentarioInstructor[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [avisoReenvio, setAvisoReenvio] = useState<{ correo: string; enviado: boolean; clave: string | null } | null>(null);

  // Contrato
  const [tipo, setTipo] = useState('');
  const [estado, setEstado] = useState('');
  const [abierto, setAbierto] = useState<'tipo' | 'estado' | null>(null);
  const [guardandoContrato, setGuardandoContrato] = useState(false);
  const [exitoContrato, setExitoContrato] = useState(false);
  const [errorContrato, setErrorContrato] = useState<string | null>(null);

  // Hoja de vida
  const [verHoja, setVerHoja] = useState(false);
  const [subiendoHoja, setSubiendoHoja] = useState(false);
  const [errorHoja, setErrorHoja] = useState<string | null>(null);

  // Comentarios
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [exitoComentario, setExitoComentario] = useState(false);
  const [errorComentario, setErrorComentario] = useState<string | null>(null);

  const cargar = useCallback(() => {
    if (!perfil) return;
    if (!idNum || Number.isNaN(idNum)) {
      setError('No se especificó un instructor válido.');
      return;
    }
    setError(null);
    obtenerPerfilInstructor(idNum)
      .then((p) => {
        setInstructor(p);
        setTipo(p.tipo_contrato ?? '');
        setEstado(p.estado_contrato ?? '');
      })
      .catch((err: any) => setError(err?.message ?? 'No se pudo cargar el instructor.'));
    obtenerComentariosInstructor(idNum)
      .then(setComentarios)
      .catch(() => setComentarios([]));
  }, [perfil, idNum]);

  useFocusEffect(cargar);

  if (perfil === undefined) {
    return (
      <VictoriaScreenShell>
        <ActivityIndicator color={VictoriaColors.white} style={styles.loader} />
      </VictoriaScreenShell>
    );
  }
  if (!perfil) return null;

  const [backHref, backTexto] =
    desde === 'fichas'
      ? ['/victoria/coordinador/fichas', 'Fichas']
      : idSede
        ? [`/victoria/coordinador/sedes/${idSede}/instructores`, 'Instructores de la sede']
        : ['/victoria/coordinador/instructores', 'Instructores TODOS'];

  const cambioTipo = (instructor?.tipo_contrato ?? '') !== tipo;
  const cambioEstado = (instructor?.estado_contrato ?? '') !== estado;
  const hayCambios = cambioTipo || cambioEstado;

  async function actualizarContrato() {
    if (!instructor || !hayCambios) return;
    setErrorContrato(null);
    setGuardandoContrato(true);
    try {
      // Solo viaja lo que cambió, para no tocar el otro campo.
      const cambios: { tipo_contrato?: string | null; estado_contrato?: string | null } = {};
      if (cambioTipo) cambios.tipo_contrato = tipo || null;
      if (cambioEstado) cambios.estado_contrato = estado || null;
      const actualizado = await actualizarContratoInstructor(idNum, cambios);
      setInstructor(actualizado);
      setTipo(actualizado.tipo_contrato ?? '');
      setEstado(actualizado.estado_contrato ?? '');
      setAbierto(null);
      setExitoContrato(true);
      mostrarExito(`Contrato de ${actualizado.nombre_completo} actualizado con éxito`);
      setTimeout(() => setExitoContrato(false), 1800);
    } catch (err: any) {
      const mensaje = err?.message ?? 'No se pudo actualizar el contrato.';
      setErrorContrato(mensaje);
      mostrarError(mensaje);
    } finally {
      setGuardandoContrato(false);
    }
  }

  // Sirve para "Adjuntar hoja de vida" (no hay ninguna) y "Reemplazar hoja de vida".
  async function elegirYSubirHoja() {
    if (subiendoHoja) return;
    setErrorHoja(null);
    try {
      const archivo = await elegirDocumento();
      if (!archivo) return; // canceló
      setSubiendoHoja(true);
      const nueva = await subirHojaVidaInstructor(idNum, archivo);
      setInstructor((prev) =>
        prev ? { ...prev, hoja_vida_url: nueva.hoja_vida_url, hoja_vida_nombre: nueva.hoja_vida_nombre } : prev
      );
      mostrarExito('Hoja de vida actualizada correctamente');
    } catch (err: any) {
      const mensaje = err?.message ?? 'No se pudo subir la hoja de vida.';
      setErrorHoja(mensaje);
      mostrarError(mensaje);
    } finally {
      setSubiendoHoja(false);
    }
  }

  async function enviarComentario() {
    const limpio = texto.trim();
    if (!limpio) {
      setErrorComentario('Escribe un comentario antes de enviarlo.');
      return;
    }
    setErrorComentario(null);
    setEnviando(true);
    try {
      const nuevo = await enviarComentarioInstructor(idNum, limpio);
      setComentarios((prev) => [nuevo, ...(prev ?? [])]);
      setTexto('');
      setExitoComentario(true);
      mostrarExito('Comentario enviado');
      setTimeout(() => setExitoComentario(false), 1800);
    } catch (err: any) {
      const mensaje = err?.message ?? 'No se pudo enviar el comentario.';
      setErrorComentario(mensaje);
      mostrarError(mensaje);
    } finally {
      setEnviando(false);
    }
  }

  const total = comentarios?.length ?? 0;
  const nombreHojaCompleto = nombreDeHojaVida(instructor?.hoja_vida_url, instructor?.hoja_vida_nombre);
  const nombreHojaVisible = nombreHojaCompleto ? nombreHojaCompleto.replace(/\.[^.]+$/, '') : null;

  return (
    <VictoriaScreenShell>
      <Pressable onPress={() => router.push(backHref as never)} accessibilityRole="link">
        <Text style={styles.volver}>← Volver a {backTexto}</Text>
      </Pressable>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!instructor && !error ? <ActivityIndicator color={VictoriaColors.white} style={styles.loader} /> : null}

      {instructor ? (
        <View style={styles.layout}>
          <View style={styles.main}>
            {/* ---------- Perfil ---------- */}
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.cardIcon}>
                  <Ionicons name="layers-outline" size={18} color={VictoriaColors.white} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.nombre}>{instructor.nombre_completo}</Text>
                  <Text style={styles.subLinea}>Perfil del instructor</Text>
                </View>
              </View>

              <Text style={styles.seccion}>DATOS PERSONALES</Text>
              <View style={styles.dato}>
                <Ionicons name="mail-outline" size={18} color="#556b5c" />
                <Text style={styles.datoEtiqueta}>Correo:</Text>
                <Text
                  style={[styles.datoValor, styles.datoLink]}
                  onPress={() => Linking.openURL(`mailto:${instructor.correo_sena}`)}>
                  {instructor.correo_sena}
                </Text>
              </View>
              <View style={styles.dato}>
                <Ionicons name="call-outline" size={18} color="#556b5c" />
                <Text style={styles.datoEtiqueta}>Teléfono:</Text>
                <Text style={styles.datoValor}>{instructor.telefono || 'No registrado'}</Text>
              </View>
              <View style={styles.dato}>
                <Ionicons name="ribbon-outline" size={18} color="#556b5c" />
                <Text style={styles.datoEtiqueta}>Especialidad:</Text>
                <Text style={styles.datoValor}>{instructor.especialidad || 'No registrada'}</Text>
              </View>

              <View style={styles.divider} />

              <Text style={styles.seccion}>INFORMACION CONTRACTUAL</Text>
              <Selector
                etiqueta="Tipo de contrato"
                valor={tipo}
                opciones={TIPOS_CONTRATO}
                abierto={abierto === 'tipo'}
                onToggle={() => setAbierto(abierto === 'tipo' ? null : 'tipo')}
                onElegir={(v) => {
                  setTipo(v);
                  setAbierto(null);
                }}
              />
              <Selector
                etiqueta="Estado del contrato"
                valor={estado}
                opciones={ESTADOS_CONTRATO}
                abierto={abierto === 'estado'}
                onToggle={() => setAbierto(abierto === 'estado' ? null : 'estado')}
                onElegir={(v) => {
                  setEstado(v);
                  setAbierto(null);
                }}
              />
              {instructor.hoja_vida_url ? (
                // Con hoja de vida: queda el nombre del archivo; al tocarlo se abre la vista previa.
                <Pressable style={styles.hojaVidaPill} onPress={() => setVerHoja(true)} accessibilityRole="button">
                  <Ionicons name="document-text-outline" size={18} color={VictoriaColors.darkGreen} />
                  <Text style={styles.hojaVidaPillTexto} numberOfLines={1}>
                    {nombreHojaVisible}
                  </Text>
                  <Ionicons name="eye-outline" size={16} color={VictoriaColors.darkGreen} />
                </Pressable>
              ) : (
                // Sin hoja de vida: botoncito para adjuntarla. Al subirse desaparece.
                <View style={styles.adjuntarBloque}>
                  <Pressable
                    style={[styles.botonAdjuntar, subiendoHoja && styles.botonDeshabilitado]}
                    onPress={elegirYSubirHoja}
                    disabled={subiendoHoja}
                    accessibilityRole="button">
                    {subiendoHoja ? (
                      <ActivityIndicator color={VictoriaColors.darkGreen} size="small" />
                    ) : (
                      <Ionicons name="cloud-upload-outline" size={16} color={VictoriaColors.darkGreen} />
                    )}
                    <Text style={styles.botonAdjuntarTexto}>
                      {subiendoHoja ? 'Subiendo…' : 'Adjuntar hoja de vida'}
                    </Text>
                  </Pressable>
                  <Text style={styles.ayuda}>PDF o Word, máximo 15 MB.</Text>
                </View>
              )}
              {errorHoja ? <Text style={styles.errorForm}>{errorHoja}</Text> : null}
              {errorContrato ? <Text style={styles.errorForm}>{errorContrato}</Text> : null}
              <Pressable
                style={[
                  styles.boton,
                  exitoContrato && styles.botonExito,
                  (!hayCambios || guardandoContrato) && !exitoContrato && styles.botonDeshabilitado,
                ]}
                onPress={actualizarContrato}
                disabled={!hayCambios || guardandoContrato}>
                {exitoContrato ? (
                  <View style={styles.botonFila}>
                    <Ionicons name="checkmark-circle" size={18} color={VictoriaColors.white} />
                    <Text style={styles.botonTexto}>¡Contrato actualizado!</Text>
                  </View>
                ) : guardandoContrato ? (
                  <View style={styles.botonFila}>
                    <ActivityIndicator color={VictoriaColors.white} size="small" />
                    <Text style={styles.botonTexto}>Actualizando...</Text>
                  </View>
                ) : (
                  <View style={styles.botonFila}>
                    <Ionicons name="document-text-outline" size={16} color={VictoriaColors.white} />
                    <Text style={styles.botonTexto}>Actualizar estado</Text>
                  </View>
                )}
              </Pressable>
            </View>

            {/* ---------- Comentarios ---------- */}
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.cardIcon}>
                  <Ionicons name="chatbox-outline" size={16} color={VictoriaColors.white} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.comentTitulo}>Comentarios</Text>
                  <Text style={styles.subLinea}>
                    {comentarios ? `${total} comentario${total === 1 ? '' : 's'}` : 'Cargando...'}
                  </Text>
                </View>
              </View>

              <TextInput
                value={texto}
                onChangeText={setTexto}
                placeholder="Escribe un comentario para el instructor"
                placeholderTextColor="#6b7d70"
                multiline
                maxLength={1000}
                style={styles.comentInput}
              />
              <Text style={styles.contador}>{texto.length}/1000</Text>
              {errorComentario ? <Text style={styles.errorForm}>{errorComentario}</Text> : null}
              <Pressable
                style={[
                  styles.boton,
                  exitoComentario && styles.botonExito,
                  enviando && !exitoComentario && styles.botonDeshabilitado,
                ]}
                onPress={enviarComentario}
                disabled={enviando}>
                {exitoComentario ? (
                  <View style={styles.botonFila}>
                    <Ionicons name="checkmark-circle" size={18} color={VictoriaColors.white} />
                    <Text style={styles.botonTexto}>¡Comentario enviado!</Text>
                  </View>
                ) : enviando ? (
                  <View style={styles.botonFila}>
                    <ActivityIndicator color={VictoriaColors.white} size="small" />
                    <Text style={styles.botonTexto}>Enviando...</Text>
                  </View>
                ) : (
                  <View style={styles.botonFila}>
                    <Ionicons name="paper-plane-outline" size={16} color={VictoriaColors.white} />
                    <Text style={styles.botonTexto}>Enviar comentario</Text>
                  </View>
                )}
              </Pressable>

              {comentarios && comentarios.length === 0 ? (
                <Text style={styles.sinComentarios}>Todavía no hay comentarios sobre este instructor.</Text>
              ) : null}
              {(comentarios ?? []).map((c) => (
                <View key={c.id_comentario} style={styles.comentario}>
                  <View style={styles.comentCabecera}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarTexto}>{(c.nombre_autor.trim()[0] ?? '?').toUpperCase()}</Text>
                    </View>
                    <View>
                      <Text style={styles.comentAutor}>{c.nombre_autor}</Text>
                      <Text style={styles.comentFecha}>{formatearFecha(c.fecha_creacion)}</Text>
                    </View>
                  </View>
                  <Text style={styles.comentTexto}>{c.texto}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.side}>
            {instructor.tipo_instructor === 'transversal' ? (
              // Los transversales no manejan portafolio: el botón queda apagado.
              <FloatingActionPill label="Portafolio no disponible" disabled />
            ) : (
              <FloatingActionPill
                label="Ir a Portafolio"
                href={`/victoria/coordinador/instructores/${idNum}/portafolio`}
              />
            )}
          </View>
        </View>
      ) : null}

      {instructor ? (
        <View style={extra.acciones}>
          <Pressable
            style={[extra.reenviar, reenviando && { opacity: 0.6 }]}
            disabled={reenviando}
            accessibilityRole="button"
            onPress={async () => {
              setReenviando(true);
              setAvisoReenvio(null);
              try {
                const r = await reenviarCredenciales(idNum);
                setAvisoReenvio({ correo: r.correo, enviado: r.correo_enviado, clave: r.contrasena_temporal });
                mostrarExito('Se generó una contraseña temporal nueva');
              } catch (err: any) {
                mostrarError(err?.message ?? 'No se pudo reenviar la contraseña.');
              } finally {
                setReenviando(false);
              }
            }}>
            <Ionicons name="mail-outline" size={16} color="#ffffff" />
            <Text style={extra.eliminarTexto}>{reenviando ? 'Enviando...' : 'Reenviar contraseña'}</Text>
          </Pressable>
          <Pressable style={extra.eliminar} onPress={() => setConfirmandoEliminar(true)} accessibilityRole="button">
            <Ionicons name="trash-outline" size={16} color="#ffffff" />
            <Text style={extra.eliminarTexto}>Eliminar instructor</Text>
          </Pressable>
        </View>
      ) : null}
      {avisoReenvio && instructor ? (
        <View style={{ marginTop: 12, maxWidth: 520 }}>
          <CredencialesAviso
            correo={avisoReenvio.correo}
            documento={instructor.numero_documento}
            enviado={avisoReenvio.enviado}
            contrasena={avisoReenvio.clave}
          />
        </View>
      ) : null}

      <ConfirmarEliminarModal
        visible={confirmandoEliminar}
        titulo={`¿Eliminar a ${instructor?.nombre_completo ?? 'este instructor'}?`}
        mensaje="Se eliminará su cuenta junto con sus asignaciones, tareas, portafolio y notas. Las fichas que dirigía quedarán sin director. Esta acción no se puede deshacer."
        onCancelar={() => setConfirmandoEliminar(false)}
        onConfirmar={async () => {
          await eliminarInstructor(idNum);
          mostrarExito('Instructor eliminado');
          router.replace(backHref as never);
        }}
      />

      <HojaVidaModal
        visible={verHoja && !!instructor?.hoja_vida_url}
        onClose={() => setVerHoja(false)}
        nombreInstructor={instructor?.nombre_completo ?? ''}
        url={instructor?.hoja_vida_url ?? null}
        nombreArchivo={nombreHojaCompleto ?? 'hoja_de_vida'}
        subiendo={subiendoHoja}
        onReemplazar={elegirYSubirHoja}
      />

      <ExitButton />
    </VictoriaScreenShell>
  );
}

const extra = StyleSheet.create({
  acciones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 24,
  },
  reenviar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1c352d',
    borderRadius: 50,
    paddingVertical: 11,
    paddingHorizontal: 20,
  },
  eliminar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#9b2c2c',
    borderRadius: 50,
    paddingVertical: 11,
    paddingHorizontal: 20,
  },
  eliminarTexto: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
});
