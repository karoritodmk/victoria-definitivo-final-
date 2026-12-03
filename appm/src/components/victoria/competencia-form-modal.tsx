import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { VictoriaColors } from '@/constants/victoria-theme';
import type { Usuario } from '@/lib/aprendices';
import {
  crearCompetencia,
  subirArchivoCompetencia,
  TRIMESTRES_COMPETENCIA,
  type TrimestreCompetencia,
} from '@/lib/competencias-ficha';
import {
  type DocumentoElegido,
  elegirDocumento,
  formatearTamano,
  tipoDeDocumento,
} from '@/lib/documentos';
import { crearAsignacion } from '@/lib/instructor';
import { obtenerInstructores } from '@/lib/instructores';
import { styles } from './competencias-modales.styles';

type Props = {
  visible: boolean;
  onClose: () => void;
  idFicha: number;
  idPrograma: number;
  /** Trimestre que aparece marcado al abrir (el filtro activo de la pantalla). */
  trimestreInicial?: TrimestreCompetencia | null;
  /** Se llama cuando la competencia quedó creada (con o sin documento). */
  onCreada: (nombre: string, conDocumento: boolean) => void;
  /** Se llama si la competencia se creó pero el documento falló, para refrescar la lista. */
  onCambio: () => void;
};

/**
 * "Añadir Competencia": nombre, información principal, trimestre, el instructor
 * que la dicta y, si se quiere, el documento de actividades (PDF o Word) que
 * luego se previsualiza con el botón "Actividades".
 *
 * Al elegir instructor se guarda en la competencia Y se asigna a ESTA ficha en
 * el trimestre elegido (tabla asignacion_instructor), que es lo que hace que la
 * materia le aparezca al instructor en su panel.
 */
export function CompetenciaFormModal({
  visible,
  onClose,
  idFicha,
  idPrograma,
  trimestreInicial,
  onCreada,
  onCambio,
}: Props) {
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [trimestre, setTrimestre] = useState<TrimestreCompetencia | null>(null);
  const [archivo, setArchivo] = useState<DocumentoElegido | null>(null);
  const [instructores, setInstructores] = useState<Usuario[] | null>(null);
  const [idInstructor, setIdInstructor] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [exito, setExito] = useState(false);
  // Si la competencia se creó pero el documento falló: reintentar solo sube el documento.
  const [idCreado, setIdCreado] = useState<number | null>(null);
  // Qué pasos ya quedaron hechos, para que "Reintentar" solo repita los que fallaron.
  const [docHecho, setDocHecho] = useState(false);
  const [asignacionHecha, setAsignacionHecha] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setNombre('');
    setDescripcion('');
    setTrimestre(trimestreInicial ?? null);
    setArchivo(null);
    setError(null);
    setErrorArchivo(null);
    setGuardando(false);
    setExito(false);
    setIdCreado(null);
    setDocHecho(false);
    setAsignacionHecha(false);
    setIdInstructor(null);
    setInstructores(null);
    obtenerInstructores()
      .then(setInstructores)
      .catch(() => setInstructores([]));
  }, [visible, trimestreInicial]);

  async function elegir() {
    setErrorArchivo(null);
    try {
      const elegido = await elegirDocumento();
      if (elegido) setArchivo(elegido);
    } catch (err: any) {
      setErrorArchivo(err?.message ?? 'Solo se permiten archivos PDF o Word.');
    }
  }

  async function guardar() {
    setError(null);
    setErrorArchivo(null);
    if (idCreado === null) {
      if (!nombre.trim()) return setError('El nombre de la competencia es obligatorio.');
      if (!trimestre) return setError('Elige el trimestre de la competencia.');
    }
    setGuardando(true);

    // 1) La competencia (con su instructor, si se eligió).
    let id = idCreado;
    if (id === null) {
      try {
        const nueva = await crearCompetencia({
          nombre: nombre.trim(),
          descripcion: descripcion.trim() || undefined,
          trimestre: trimestre as TrimestreCompetencia,
          id_programa: idPrograma,
          id_instructor: idInstructor,
        });
        id = nueva.id_competencia;
        setIdCreado(id);
      } catch (err: any) {
        setError(err?.message ?? 'No se pudo crear la competencia.');
        setGuardando(false);
        return;
      }
    }

    // 2) Documento y asignación a la ficha: si alguno falla, la competencia ya existe.
    const pendientes: string[] = [];
    if (archivo && !docHecho) {
      try {
        await subirArchivoCompetencia(id, archivo);
        setDocHecho(true);
      } catch (err: any) {
        pendientes.push(`el documento NO se subió: ${err?.message ?? 'error desconocido'}`);
      }
    }
    if (idInstructor !== null && !asignacionHecha) {
      try {
        await crearAsignacion({
          id_instructor: idInstructor,
          id_ficha: idFicha,
          id_competencia: id,
          trimestre: Number(String(trimestre).slice(1)), // 'T2' -> 2
        });
        setAsignacionHecha(true);
      } catch (err: any) {
        pendientes.push(`no se pudo asignar el instructor a la ficha: ${err?.message ?? 'error desconocido'}`);
      }
    }
    if (pendientes.length > 0) {
      onCambio();
      setErrorArchivo(`La competencia se creó, pero ${pendientes.join(' y ')}.`);
      setGuardando(false);
      return;
    }

    setExito(true);
    await new Promise((r) => setTimeout(r, 900));
    setGuardando(false);
    onClose();
    onCreada(nombre.trim(), !!archivo);
  }

  const bloqueado = idCreado !== null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <View>
                <Text style={styles.title}>Añadir Competencia</Text>
                <Text style={styles.subtitle}>Competencias · Ficha {idFicha}</Text>
              </View>
              <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Cerrar">
                <Ionicons name="close" size={22} color={VictoriaColors.textOnLight} />
              </Pressable>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <TextInput
              value={nombre}
              onChangeText={setNombre}
              placeholder="Nombre de la competencia *"
              placeholderTextColor="#6b7d70"
              maxLength={120}
              editable={!bloqueado}
              style={styles.input}
            />
            <TextInput
              value={descripcion}
              onChangeText={setDescripcion}
              placeholder="Información principal de la competencia"
              placeholderTextColor="#6b7d70"
              multiline
              maxLength={300}
              editable={!bloqueado}
              style={styles.area}
            />
            <Text style={styles.ayuda}>{descripcion.length}/300 caracteres</Text>

            <Text style={styles.etiqueta}>Trimestre *</Text>
            <View style={styles.chips}>
              {TRIMESTRES_COMPETENCIA.map((t) => (
                <Pressable
                  key={t}
                  style={[styles.chip, trimestre === t && styles.chipActivo]}
                  onPress={() => !bloqueado && setTrimestre(t)}>
                  <Text style={[styles.chipText, trimestre === t && styles.chipTextActivo]}>{t}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.etiqueta}>Instructor que la dicta (opcional)</Text>
            {!instructores ? <ActivityIndicator color={VictoriaColors.darkGreen} /> : null}
            {instructores && instructores.length === 0 ? (
              <Text style={styles.ayuda}>No hay instructores registrados todavía.</Text>
            ) : null}
            {instructores && instructores.length > 0 ? (
              <ScrollView style={extra.listaInstructores} nestedScrollEnabled showsVerticalScrollIndicator>
                {instructores.map((i) => {
                  const nombreInstructor = `${i.nombre} ${i.apellido ?? ''}`.trim();
                  const elegido = idInstructor === i.id_usuario;
                  return (
                    <Pressable
                      key={i.id_usuario}
                      style={[styles.opcion, elegido && styles.opcionActiva]}
                      disabled={bloqueado}
                      onPress={() => setIdInstructor(elegido ? null : i.id_usuario)}>
                      <Text style={styles.opcionTexto}>{nombreInstructor}</Text>
                      {elegido ? <Ionicons name="checkmark-circle" size={18} color="#2e7d43" /> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
            {idInstructor !== null ? (
              <Text style={styles.ayuda}>
                Quedará asignado a la ficha {idFicha}
                {trimestre ? ` en ${trimestre}` : ''}: la materia le aparecerá en su panel. Toca de nuevo su
                nombre para quitarlo.
              </Text>
            ) : null}

            <Pressable
              style={[styles.uploadBox, archivo && styles.uploadBoxListo]}
              onPress={elegir}
              disabled={guardando}
              accessibilityRole="button">
              <Ionicons
                name={archivo ? 'checkmark-circle' : 'cloud-upload-outline'}
                size={archivo ? 28 : 26}
                color={archivo ? '#2e7d43' : '#6b7d70'}
              />
              <Text style={[styles.uploadText, archivo && styles.uploadTextListo]} numberOfLines={2}>
                {archivo ? archivo.name : 'Cargar archivo de actividades de la competencia (PDF o Word)'}
              </Text>
              <Text style={styles.uploadHint}>
                {archivo
                  ? `${tipoDeDocumento(archivo.name)}${archivo.size ? ` · ${formatearTamano(archivo.size)}` : ''} · listo: se sube al guardar · toca para cambiarlo`
                  : 'Opcional · .pdf, .doc o .docx · máximo 15 MB'}
              </Text>
            </Pressable>
            {errorArchivo ? <Text style={styles.error}>{errorArchivo}</Text> : null}

            <Pressable
              style={[styles.submit, exito && styles.submitExito, guardando && !exito && styles.submitDisabled]}
              onPress={guardar}
              disabled={guardando || exito}>
              {exito ? (
                <View style={styles.submitRow}>
                  <Ionicons name="checkmark-circle" size={20} color={VictoriaColors.white} />
                  <Text style={styles.submitText}>¡Competencia añadida!</Text>
                </View>
              ) : guardando ? (
                <View style={styles.submitRow}>
                  <ActivityIndicator color={VictoriaColors.white} size="small" />
                  <Text style={styles.submitText}>{archivo ? 'Guardando y subiendo documento...' : 'Guardando...'}</Text>
                </View>
              ) : (
                <Text style={styles.submitText}>
                  {bloqueado ? 'Reintentar lo pendiente' : 'Añadir competencia'}
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const extra = StyleSheet.create({
  listaInstructores: { maxHeight: 170 },
});