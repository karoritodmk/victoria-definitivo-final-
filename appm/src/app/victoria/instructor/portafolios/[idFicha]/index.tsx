import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { VictoriaScreenShell } from '@/components/victoria/screen-shell';
import { ExitButton } from '@/components/victoria/ui';
import { VictoriaColors } from '@/constants/victoria-theme';
import {
  AprendizResumen,
  crearAprendiz,
  InstructorApiError,
  NuevoAprendiz,
  obtenerAprendices,
  obtenerPortafolios,
  PortafolioFicha,
  subirAdjunto,
} from '@/lib/instructor';
// ⚠️ Ajusta la ruta al nombre real del archivo de lib donde pegaste
// elegirListado / subirListadoAprendices (el que tiene EXTENSIONES_LISTADO).
import {
  elegirListado,
  MENSAJE_FORMATOS_LISTADO,
  ResultadoListado,
  subirListadoAprendices,
} from '@/lib/aprendices-carga';
import { useRoleGuard } from '@/lib/role-guard';
import { styles, modalStyles } from './index.styles';

export default function InstructorAprendicesScreen() {
  const perfil = useRoleGuard(['instructor']);
  const { idFicha: idFichaParam } = useLocalSearchParams<{ idFicha: string }>();
  const idFicha = Number(idFichaParam);

  const [ficha, setFicha] = useState<PortafolioFicha | null>(null);
  const [aprendices, setAprendices] = useState<AprendizResumen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);

  const cargar = useCallback(() => {
    if (!perfil || !idFicha) return;

    obtenerPortafolios()
      .then((lista) => setFicha(lista.find((f) => f.id_ficha === idFicha) ?? null))
      .catch(() => {});

    obtenerAprendices(idFicha)
      .then((res) => {
        setAprendices(res);
        setError(null);
      })
      .catch((err) =>
        setError(err instanceof InstructorApiError ? err.message : 'No se pudieron cargar los aprendices.')
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfil, idFicha]);

  useFocusEffect(cargar);

  if (perfil === undefined) {
    return (
      <VictoriaScreenShell>
        <ActivityIndicator color={VictoriaColors.white} style={styles.loader} />
      </VictoriaScreenShell>
    );
  }
  if (!perfil) return null;

  return (
    <VictoriaScreenShell>
      <View style={styles.headerRow}>
        <View style={styles.headerInfo}>
          <Pressable
            onPress={() => router.push('/victoria/instructor/portafolios' as never)}
            hitSlop={8}>
            <Text style={styles.backLink}>← Volver a Fichas</Text>
          </Pressable>
          <Text style={styles.title}>Ficha {idFichaParam}</Text>
          {ficha?.nombre_competencia ? (
            <Text style={styles.subtitle}>{ficha.nombre_competencia}</Text>
          ) : null}
        </View>
        <Pressable style={styles.addBtn} onPress={() => setModalVisible(true)}>
          <Ionicons name="person-add-outline" size={16} color={VictoriaColors.white} />
          <Text style={styles.addBtnText}>Añadir Aprendiz</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!aprendices && !error ? (
        <ActivityIndicator color={VictoriaColors.white} style={styles.loader} />
      ) : null}
      {aprendices && aprendices.length === 0 ? (
        <Text style={styles.empty}>Todavía no hay aprendices en esta ficha.</Text>
      ) : null}

      <View style={styles.grid}>
        {aprendices?.map((a) => (
          <Pressable
            key={a.id_usuario}
            style={styles.aprendizRow}
            onPress={() =>
              router.push(`/victoria/instructor/portafolios/${idFicha}/${a.id_usuario}` as never)
            }>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{a.nombre_completo.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={styles.aprendizInfo}>
              <Text style={styles.aprendizNombre}>{a.nombre_completo}</Text>
              <Text style={styles.aprendizEstado}>
                {a.estado_portafolio === 'con_portafolio' ? 'Ver portafolio' : 'Sin portafolio'}
              </Text>
            </View>
            <Ionicons name="person-outline" size={18} color={VictoriaColors.darkGreen} />
          </Pressable>
        ))}
      </View>

      <View style={styles.footerRow}>
        <Pressable
          style={styles.reportBtn}
          onPress={() => {
            // TODO: descargar reporte (lo conectamos con los botones)
          }}>
          <Ionicons name="download-outline" size={16} color={VictoriaColors.white} />
          <Text style={styles.addBtnText}>Descargar reporte</Text>
        </Pressable>
      </View>

      <ExitButton />

      <AñadirAprendizModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        idFicha={idFicha}
        onCreado={() => {
          setModalVisible(false);
          cargar();
        }}
      />
    </VictoriaScreenShell>
  );
}

function AñadirAprendizModal({
  visible,
  onClose,
  idFicha,
  onCreado,
}: {
  visible: boolean;
  onClose: () => void;
  idFicha: number;
  onCreado: () => void;
}) {
  const [form, setForm] = useState({
    nombre: '',
    apellido: '',
    tipoDocumento: 'CC',
    numeroDocumento: '',
    fechaNacimiento: '',
    correoPersonal: '',
    correoSena: '',
  });
  const [infoPrincipal, setInfoPrincipal] = useState('');
  const [archivoUrl, setArchivoUrl] = useState<string | null>(null);
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [credenciales, setCredenciales] = useState<{
    documento: string;
    temporal: string | null;
    correo: string;
    enviado: boolean;
  } | null>(null);

  // Carga masiva (CSV / TSV / TXT / XLSX)
  const [subiendoListado, setSubiendoListado] = useState(false);
  const [resultadoListado, setResultadoListado] = useState<ResultadoListado | null>(null);

  function set<K extends keyof typeof form>(campo: K, valor: string) {
    setForm((prev) => ({ ...prev, [campo]: valor }));
  }

  function limpiarYCerrar() {
    setForm({
      nombre: '',
      apellido: '',
      tipoDocumento: 'CC',
      numeroDocumento: '',
      fechaNacimiento: '',
      correoPersonal: '',
      correoSena: '',
    });
    setInfoPrincipal('');
    setArchivoUrl(null);
    setNombreArchivo(null);
    setError(null);
    setCredenciales(null);
    setResultadoListado(null);
    onClose();
  }

  async function handleListado() {
    setError(null);
    try {
      const asset = await elegirListado();
      if (!asset) return; // canceló
      setSubiendoListado(true);
      const resultado = await subirListadoAprendices(idFicha, asset);
      setResultadoListado(resultado);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el listado.');
    } finally {
      setSubiendoListado(false);
    }
  }

  async function handleAdjuntar() {
    const resultado = await DocumentPicker.getDocumentAsync({ multiple: false });
    if (resultado.canceled || !resultado.assets?.[0]) return;
    const archivo = resultado.assets[0];
    setSubiendo(true);
    setError(null);
    try {
      const url = await subirAdjunto({
        uri: archivo.uri,
        name: archivo.name,
        mimeType: archivo.mimeType,
      });
      setArchivoUrl(url);
      setNombreArchivo(archivo.name);
    } catch (err) {
      setError(err instanceof InstructorApiError ? err.message : 'No se pudo adjuntar el archivo.');
    } finally {
      setSubiendo(false);
    }
  }

  async function handleCrear() {
    if (!form.nombre.trim() || !form.numeroDocumento.trim() || !form.fechaNacimiento.trim()) {
      setError('Nombre, documento y fecha de nacimiento son obligatorios.');
      return;
    }
    if (!form.correoPersonal.trim() || !form.correoSena.trim()) {
      setError('El correo personal y el correo SENA son obligatorios para crear la cuenta.');
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      const payload: NuevoAprendiz = {
        nombre: form.nombre.trim(),
        apellido: form.apellido.trim() || undefined,
        tipo_documento: form.tipoDocumento.trim() || 'CC',
        numero_documento: form.numeroDocumento.trim(),
        fecha_nacimiento: form.fechaNacimiento.trim(),
        correo_personal: form.correoPersonal.trim(),
        correo_sena: form.correoSena.trim(),
        informacion_adicional: infoPrincipal.trim() || undefined,
        archivo_url: archivoUrl ?? undefined,
      };
      const creado = await crearAprendiz(idFicha, payload);
      // La contraseña la genera el servidor y le llega por correo al aprendiz; solo se
      // muestra aquí si el correo no está configurado (respaldo).
      setCredenciales({
        documento: creado.numero_documento,
        temporal: creado.contrasena_temporal ?? null,
        correo: form.correoPersonal.trim(),
        enviado: !!creado.correo_enviado,
      });
    } catch (err) {
      setError(err instanceof InstructorApiError ? err.message : 'No se pudo crear el aprendiz.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={limpiarYCerrar}>
      <Pressable style={modalStyles.backdrop} onPress={limpiarYCerrar}>
        <Pressable style={modalStyles.card} onPress={(e) => e.stopPropagation()}>
          <ScrollView contentContainerStyle={modalStyles.cardContent}>
            <View style={modalStyles.headerRow}>
              <View>
                <Text style={modalStyles.title}>Añadir Aprendiz</Text>
                <Text style={modalStyles.subtitle}>Ficha {idFicha}</Text>
              </View>
              <Pressable onPress={limpiarYCerrar} hitSlop={8}>
                <Ionicons name="close" size={20} color="#556b5c" />
              </Pressable>
            </View>

            {resultadoListado ? (
              <View style={modalStyles.successBox}>
                <Text style={modalStyles.successTitle}>
                  Carga terminada: {resultadoListado.creados.length} aprendices creados ✅
                </Text>
                {resultadoListado.errores.length > 0 ? (
                  <>
                    <Text style={modalStyles.successLine}>
                      {resultadoListado.errores.length} con error:
                    </Text>
                    {resultadoListado.errores.map((e) => (
                      <Text key={e.fila} style={modalStyles.successHint}>
                        Fila {e.fila}: {e.error}
                      </Text>
                    ))}
                  </>
                ) : null}
                {(resultadoListado.correos_en_cola ?? 0) > 0 ? (
                  <Text style={modalStyles.successHint}>
                    ✉ Se están enviando {resultadoListado.correos_en_cola} correo
                    {resultadoListado.correos_en_cola === 1 ? '' : 's'} con el usuario (el documento) y una
                    contraseña temporal. Cada aprendiz deberá cambiarla en su primer ingreso.
                  </Text>
                ) : null}
                {resultadoListado.credenciales && resultadoListado.credenciales.length > 0 ? (
                  <>
                    <Text style={modalStyles.successHint}>
                      El servidor no tiene el correo configurado: estas contraseñas se muestran SOLO ahora.
                      Entrégalas a cada aprendiz (usuario = su documento):
                    </Text>
                    {resultadoListado.credenciales.map((x) => (
                      <Text key={x.documento} style={modalStyles.successLine} selectable>
                        {x.documento} · {x.nombre} · {x.contrasena_temporal}
                      </Text>
                    ))}
                  </>
                ) : null}
                <Pressable
                  style={modalStyles.submitBtn}
                  onPress={() => {
                    onCreado();
                    limpiarYCerrar();
                  }}>
                  <Text style={modalStyles.submitText}>Listo</Text>
                </Pressable>
              </View>
            ) : credenciales ? (
              <View style={modalStyles.successBox}>
                <Text style={modalStyles.successTitle}>Aprendiz creado ✅</Text>
                <Text style={modalStyles.successLine}>Documento: {credenciales.documento}</Text>
                {credenciales.enviado ? (
                  <Text style={modalStyles.successHint}>
                    ✉ Enviamos su usuario y una contraseña temporal a {credenciales.correo}. Deberá cambiarla
                    en su primer ingreso.
                  </Text>
                ) : null}
                {credenciales.temporal ? (
                  <>
                    <Text style={modalStyles.successLine}>Contraseña temporal: {credenciales.temporal}</Text>
                    <Text style={modalStyles.successHint}>
                      {credenciales.enviado
                        ? 'Se muestra también aquí porque está activada la opción de mostrar contraseñas.'
                        : 'El servidor no tiene el correo configurado: compártela con el aprendiz para su primer inicio de sesión.'}
                    </Text>
                  </>
                ) : null}
                <Pressable
                  style={modalStyles.submitBtn}
                  onPress={() => {
                    onCreado();
                    limpiarYCerrar();
                  }}>
                  <Text style={modalStyles.submitText}>Listo</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {/* Carga masiva desde archivo plano */}
                <Pressable
                  style={modalStyles.attachBox}
                  onPress={handleListado}
                  disabled={subiendoListado}>
                  {subiendoListado ? (
                    <ActivityIndicator color="#556b5c" />
                  ) : (
                    <>
                      <Ionicons name="document-text-outline" size={22} color="#556b5c" />
                      <Text style={modalStyles.attachText}>Cargar listado de aprendices (CSV)</Text>
                      <Text style={modalStyles.attachText}>{MENSAJE_FORMATOS_LISTADO}</Text>
                    </>
                  )}
                </Pressable>

                <TextInput
                  value={form.nombre}
                  onChangeText={(v) => set('nombre', v)}
                  placeholder="Nombre del aprendiz"
                  placeholderTextColor="#8a8a8a"
                  style={modalStyles.input}
                />
                <TextInput
                  value={form.apellido}
                  onChangeText={(v) => set('apellido', v)}
                  placeholder="Apellido (opcional)"
                  placeholderTextColor="#8a8a8a"
                  style={modalStyles.input}
                />
                <View style={modalStyles.inline}>
                  <TextInput
                    value={form.tipoDocumento}
                    onChangeText={(v) => set('tipoDocumento', v)}
                    placeholder="Tipo doc. (CC)"
                    placeholderTextColor="#8a8a8a"
                    style={[modalStyles.input, modalStyles.inputSmall]}
                  />
                  <TextInput
                    value={form.numeroDocumento}
                    onChangeText={(v) => set('numeroDocumento', v)}
                    placeholder="Número de documento"
                    placeholderTextColor="#8a8a8a"
                    keyboardType="number-pad"
                    style={[modalStyles.input, modalStyles.inputGrow]}
                  />
                </View>
                <TextInput
                  value={form.fechaNacimiento}
                  onChangeText={(v) => set('fechaNacimiento', v)}
                  placeholder="Fecha de nacimiento (aaaa-mm-dd)"
                  placeholderTextColor="#8a8a8a"
                  style={modalStyles.input}
                />
                <TextInput
                  value={form.correoPersonal}
                  onChangeText={(v) => set('correoPersonal', v)}
                  placeholder="Correo personal"
                  placeholderTextColor="#8a8a8a"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={modalStyles.input}
                />
                <TextInput
                  value={form.correoSena}
                  onChangeText={(v) => set('correoSena', v)}
                  placeholder="Correo institucional SENA"
                  placeholderTextColor="#8a8a8a"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={modalStyles.input}
                />
                <TextInput
                  value={infoPrincipal}
                  onChangeText={setInfoPrincipal}
                  placeholder="Información Principal del Aprendiz"
                  placeholderTextColor="#8a8a8a"
                  multiline
                  style={[modalStyles.input, modalStyles.textarea]}
                />

                {/* Adjunto de un solo aprendiz (documento) */}
                <Pressable style={modalStyles.attachBox} onPress={handleAdjuntar} disabled={subiendo}>
                  {subiendo ? (
                    <ActivityIndicator color="#556b5c" />
                  ) : (
                    <>
                      <Ionicons name="cloud-upload-outline" size={22} color="#556b5c" />
                      <Text style={modalStyles.attachText}>
                        {nombreArchivo ?? 'Adjuntar documento del aprendiz'}
                      </Text>
                    </>
                  )}
                </Pressable>

                {error ? <Text style={modalStyles.error}>{error}</Text> : null}

                <Pressable
                  style={[modalStyles.submitBtn, guardando && modalStyles.submitBtnDisabled]}
                  onPress={handleCrear}
                  disabled={guardando}>
                  {guardando ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={modalStyles.submitText}>Añadir Aprendiz</Text>
                  )}
                </Pressable>
              </>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}