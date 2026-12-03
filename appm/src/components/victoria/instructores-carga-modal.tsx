import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { VictoriaColors } from '@/constants/victoria-theme';
import {
  elegirListado,
  formatearTamanoListado,
  type ListadoElegido,
  MENSAJE_FORMATOS_LISTADO,
  type ResultadoListado,
  subirListadoInstructores,
} from '@/lib/aprendices-carga';
import { type Coordinacion, obtenerCoordinaciones } from '@/lib/coordinaciones';
import { styles } from './aprendiz-modales.styles';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Se llama en cuanto termina la carga, para que la lista se actualice detrás del modal. */
  onProcesado: (resultado: ResultadoListado) => void;
};

/** Plantilla de ejemplo (la primera fila son los encabezados). */
const PLANTILLA =
  'nombre,apellido,tipo_documento,numero_documento,fecha_nacimiento,correo_personal,correo_sena,telefono,tipo_instructor,especialidad,coordinacion\n' +
  'Laura,Gómez,CC,1012345678,1985-03-21,laura.gomez@gmail.com,lgomez@sena.edu.co,3001234567,planta,Bases de datos,\n' +
  'Carlos,Rojas,CC,79876543,1990-11-02,carlos.rojas@gmail.com,crojas@sena.edu.co,3109876543,transversal,Inglés,\n';

/** Descarga la plantilla como .csv (solo en web: en el celular no hay descargas directas). */
function descargarPlantilla() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const blob = new Blob(['\ufeff' + PLANTILLA], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = 'plantilla_instructores.csv';
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  URL.revokeObjectURL(url);
}

/**
 * "Cargar listado" de INSTRUCTORES (solo coordinador): sube un archivo plano
 * (.csv, .tsv, .txt o .xlsx). Cada instructor recibe en su correo personal su
 * usuario y una contraseña temporal aleatoria. Al terminar muestra cuántos se
 * crearon y, de los que fallaron, la fila y el motivo.
 */
export function InstructoresCargaModal({ visible, onClose, onProcesado }: Props) {
  const [archivo, setArchivo] = useState<ListadoElegido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [resultado, setResultado] = useState<ResultadoListado | null>(null);
  const [coordinaciones, setCoordinaciones] = useState<Coordinacion[]>([]);
  const [idCoordinacion, setIdCoordinacion] = useState<number | null>(null);

  useEffect(() => {
    if (!visible) return;
    setArchivo(null);
    setError(null);
    setSubiendo(false);
    setResultado(null);
    setIdCoordinacion(null);
    obtenerCoordinaciones()
      .then(setCoordinaciones)
      .catch(() => setCoordinaciones([]));
  }, [visible]);

  async function elegir() {
    setError(null);
    try {
      const elegido = await elegirListado();
      if (elegido) {
        setArchivo(elegido);
        setResultado(null);
      }
    } catch (err: any) {
      setError(err?.message ?? 'No se pudo elegir el archivo.');
    }
  }

  async function subir() {
    if (!archivo) return setError('Primero elige el archivo con el listado.');
    setError(null);
    setSubiendo(true);
    try {
      const res = await subirListadoInstructores(idCoordinacion, archivo);
      setResultado(res);
      onProcesado(res);
    } catch (err: any) {
      setError(err?.message ?? 'No se pudo procesar el archivo.');
    } finally {
      setSubiendo(false);
    }
  }

  const todoBien = resultado && resultado.errores.length === 0 && resultado.creados.length > 0;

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
                <Text style={styles.title}>Cargar listado</Text>
                <Text style={styles.subtitle}>Instructores · Carga masiva</Text>
              </View>
              <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Cerrar">
                <Ionicons name="close" size={22} color={VictoriaColors.textOnLight} />
              </Pressable>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <View style={styles.infoBox}>
              <Text style={styles.infoTitulo}>Cómo debe ser el archivo</Text>
              <Text style={styles.infoLinea}>{MENSAJE_FORMATOS_LISTADO}</Text>
              <Text style={styles.infoLinea}>
                La primera fila son los encabezados. En texto plano el separador puede ser coma, punto y
                coma, tabulador o barra vertical (|).
              </Text>
              <Text style={styles.infoLinea}>
                Columnas: nombre*, apellido, tipo_documento (si falta, CC), numero_documento*,
                fecha_nacimiento* (AAAA-MM-DD o DD/MM/AAAA), correo_personal*, correo_sena*, telefono,
                tipo_instructor (planta, tecnico o transversal; si falta, planta), especialidad y
                coordinacion (nombre exacto; si falta se usa la que elijas abajo).
              </Text>
              <Text style={styles.infoLinea}>
                Cada instructor recibe en su correo personal su usuario (el documento) y una contraseña
                temporal aleatoria, que deberá cambiar en su primer ingreso.
              </Text>
              {Platform.OS === 'web' ? (
                <Pressable onPress={descargarPlantilla} accessibilityRole="button" style={extra.plantilla}>
                  <Ionicons name="download-outline" size={15} color={VictoriaColors.darkGreen} />
                  <Text style={extra.plantillaTexto}>Descargar plantilla de ejemplo (.csv)</Text>
                </Pressable>
              ) : null}
            </View>

            {coordinaciones.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={extra.etiqueta}>Coordinación por defecto (opcional)</Text>
                <View style={extra.chips}>
                  {coordinaciones.map((c) => {
                    const activo = idCoordinacion === c.id_coordinacion;
                    return (
                      <Pressable
                        key={c.id_coordinacion}
                        onPress={() => setIdCoordinacion(activo ? null : c.id_coordinacion)}
                        disabled={subiendo}
                        style={[extra.chip, activo && extra.chipActivo]}>
                        <Text style={[extra.chipTexto, activo && extra.chipTextoActivo]}>
                          {c.nombre_coordinacion}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Pressable
              style={[styles.uploadBox, archivo && styles.uploadBoxListo]}
              onPress={elegir}
              disabled={subiendo}
              accessibilityRole="button">
              <Ionicons
                name={archivo ? 'checkmark-circle' : 'cloud-upload-outline'}
                size={archivo ? 28 : 26}
                color={archivo ? '#2e7d43' : '#6b7d70'}
              />
              <Text style={[styles.uploadText, archivo && styles.uploadTextListo]} numberOfLines={2}>
                {archivo ? archivo.name : 'Elegir archivo con el listado de instructores'}
              </Text>
              <Text style={styles.uploadHint}>
                {archivo
                  ? `${formatearTamanoListado(archivo.size)} · listo para subir · toca para cambiarlo`
                  : '.csv · .tsv · .txt · .xlsx'}
              </Text>
            </Pressable>

            {resultado ? (
              <View style={[styles.resultado, todoBien ? styles.resultadoOk : styles.resultadoMixto]}>
                <Text style={styles.resultadoTitulo}>
                  {resultado.creados.length > 0
                    ? `✓ ${resultado.creados.length} instructor${resultado.creados.length === 1 ? '' : 'es'} creado${resultado.creados.length === 1 ? '' : 's'}`
                    : 'No se creó ningún instructor'}
                  {resultado.errores.length > 0
                    ? ` · ${resultado.errores.length} fila${resultado.errores.length === 1 ? '' : 's'} con error`
                    : ''}
                </Text>
                {resultado.creados.length > 0 && (resultado.correos_en_cola ?? 0) > 0 ? (
                  <Text style={styles.resultadoLinea}>
                    ✉ Se están enviando {resultado.correos_en_cola} correo
                    {resultado.correos_en_cola === 1 ? '' : 's'} con las credenciales (puede tardar unos
                    segundos).
                  </Text>
                ) : null}
                {resultado.credenciales && resultado.credenciales.length > 0 ? (
                  <>
                    <Text style={styles.resultadoLinea}>
                      El servidor no tiene el correo configurado: estas contraseñas temporales se muestran
                      SOLO ahora. Entrégalas a cada instructor (usuario = su documento):
                    </Text>
                    <ScrollView style={styles.resultadoErrores} nestedScrollEnabled>
                      {resultado.credenciales.map((x) => (
                        <Text key={x.documento} style={styles.resultadoLinea} selectable>
                          {x.documento} · {x.nombre} · {x.contrasena_temporal}
                        </Text>
                      ))}
                    </ScrollView>
                  </>
                ) : null}
                {resultado.errores.length > 0 ? (
                  <ScrollView style={styles.resultadoErrores} nestedScrollEnabled>
                    {resultado.errores.map((e, i) => (
                      <Text key={i} style={styles.resultadoLinea}>
                        Fila {e.fila}: {e.error}
                      </Text>
                    ))}
                  </ScrollView>
                ) : null}
                {resultado.errores.length > 0 ? (
                  <Text style={styles.resultadoLinea}>
                    Corrige esas filas en tu archivo y vuelve a subirlo: los instructores ya creados se
                    omitirán como «ya existe».
                  </Text>
                ) : null}
              </View>
            ) : null}

            <Pressable
              style={[styles.submit, todoBien && styles.submitExito, subiendo && styles.submitDisabled]}
              onPress={resultado ? onClose : subir}
              disabled={subiendo}>
              {subiendo ? (
                <View style={styles.submitRow}>
                  <ActivityIndicator color={VictoriaColors.white} size="small" />
                  <Text style={styles.submitText}>Procesando listado...</Text>
                </View>
              ) : resultado ? (
                <Text style={styles.submitText}>Listo</Text>
              ) : (
                <Text style={styles.submitText}>Subir listado</Text>
              )}
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const extra = StyleSheet.create({
  plantilla: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  plantillaTexto: {
    fontSize: 12,
    fontWeight: '600',
    color: VictoriaColors.darkGreen,
    textDecorationLine: 'underline',
  },
  etiqueta: { fontSize: 12, color: VictoriaColors.textOnLight, marginLeft: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(28, 53, 45, 0.15)',
    borderRadius: 50,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  chipActivo: { backgroundColor: VictoriaColors.darkGreen, borderColor: VictoriaColors.darkGreen },
  chipTexto: { fontSize: 13, color: VictoriaColors.textOnLight },
  chipTextoActivo: { color: VictoriaColors.white, fontWeight: '600' },
});
