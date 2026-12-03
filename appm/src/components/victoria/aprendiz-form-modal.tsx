import { Ionicons } from '@expo/vector-icons';
import { createElement, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { CredencialesAviso } from '@/components/victoria/credenciales-aviso';
import { VictoriaColors } from '@/constants/victoria-theme';
import { type AprendizManualInput, crearAprendizManual } from '@/lib/aprendices';
import { styles } from './aprendiz-modales.styles';

const TIPOS_DOCUMENTO = ['CC', 'TI', 'CE', 'PPT', 'PEP'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Props = {
  visible: boolean;
  onClose: () => void;
  idFicha: number;
  programaNombre?: string;
  onCreado: (nombreCompleto: string) => void;
};

/** Fecha: calendario del navegador en web; texto AAAA-MM-DD en móvil. */
function CampoFecha({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  if (Platform.OS === 'web') {
    return createElement('input', {
      type: 'date',
      value: valor,
      'aria-label': 'Fecha de nacimiento',
      title: 'Fecha de nacimiento',
      max: new Date().toISOString().slice(0, 10),
      onChange: (e: any) => onChange(e.target.value),
      style: {
        width: '100%',
        boxSizing: 'border-box',
        background: 'rgba(255, 255, 255, 0.55)',
        border: '1px solid rgba(28, 53, 45, 0.15)',
        borderRadius: 50,
        padding: '14px 22px',
        fontSize: 15,
        fontFamily: 'inherit',
        color: valor ? '#1c352d' : '#6b7d70',
        outline: 'none',
      },
    });
  }
  return (
    <TextInput
      value={valor}
      onChangeText={onChange}
      placeholder="Fecha de nacimiento (AAAA-MM-DD)"
      placeholderTextColor="#6b7d70"
      style={styles.input}
    />
  );
}

/**
 * "Añadir Aprendiz" manual. Pide exactamente lo que exige la tabla `usuario`
 * para un aprendiz: nombre, tipo y número de documento, fecha de nacimiento,
 * correo personal, correo SENA y contraseña (más apellido, teléfono e
 * información principal, que son opcionales). El rol y la ficha los fija el
 * código, no la persona.
 */
export function AprendizFormModal({ visible, onClose, idFicha, programaNombre, onCreado }: Props) {
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [tipoDoc, setTipoDoc] = useState('CC');
  const [numeroDoc, setNumeroDoc] = useState('');
  const [nacimiento, setNacimiento] = useState('');
  const [telefono, setTelefono] = useState('');
  const [correoPersonal, setCorreoPersonal] = useState('');
  const [correoSena, setCorreoSena] = useState('');
  const [resultado, setResultado] = useState<{
    nombre: string;
    documento: string;
    correo: string;
    enviado: boolean;
    clave: string | null;
  } | null>(null);
  const [informacion, setInformacion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [exito, setExito] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setNombre('');
    setApellido('');
    setTipoDoc('CC');
    setNumeroDoc('');
    setNacimiento('');
    setTelefono('');
    setCorreoPersonal('');
    setCorreoSena('');
    setResultado(null);
    setInformacion('');
    setError(null);
    setGuardando(false);
    setExito(false);
  }, [visible]);

  async function guardar() {
    setError(null);
    const doc = numeroDoc.trim();
    if (!nombre.trim()) return setError('El nombre es obligatorio.');
    if (!/^[A-Za-z0-9]{4,20}$/.test(doc))
      return setError('El número de documento debe tener entre 4 y 20 letras o números.');
    if (!nacimiento) return setError('La fecha de nacimiento es obligatoria.');
    if (nacimiento > new Date().toISOString().slice(0, 10))
      return setError('La fecha de nacimiento no puede ser futura.');
    if (telefono.trim() && !/^[0-9+\-\s()]{6,20}$/.test(telefono.trim()))
      return setError('El teléfono solo puede tener números, espacios, + y guiones (6 a 20).');
    if (!EMAIL.test(correoPersonal.trim())) return setError('El correo personal no es válido.');
    if (!EMAIL.test(correoSena.trim())) return setError('El correo SENA no es válido.');
    if (correoPersonal.trim().toLowerCase() === correoSena.trim().toLowerCase())
      return setError('El correo personal y el correo SENA deben ser distintos.');

    const datos: AprendizManualInput & { informacion_adicional?: string } = {
      nombre: nombre.trim(),
      apellido: apellido.trim() || undefined,
      fecha_nacimiento: nacimiento,
      numero_documento: doc,
      tipo_documento: tipoDoc,
      telefono: telefono.trim() || undefined,
      correo_personal: correoPersonal.trim(),
      correo_sena: correoSena.trim(),
      id_ficha: idFicha,
      informacion_adicional: informacion.trim() || undefined,
    };

    setGuardando(true);
    try {
      const creado = await crearAprendizManual(datos);
      // La contraseña la genera el servidor y le llega por correo a la persona.
      setResultado({
        nombre: `${nombre.trim()} ${apellido.trim()}`.trim(),
        documento: doc,
        correo: correoPersonal.trim(),
        enviado: !!creado.correo_enviado,
        clave: creado.contrasena_temporal ?? null,
      });
    } catch (err: any) {
      setError(err?.message ?? 'No se pudo crear el aprendiz.');
    } finally {
      setGuardando(false);
    }
  }

  function terminar() {
    const nombreCompleto = resultado?.nombre ?? '';
    setResultado(null);
    onClose();
    onCreado(nombreCompleto);
  }

  if (resultado) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={terminar}>
        <Pressable style={styles.backdrop} onPress={terminar}>
          <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
            <View style={styles.content}>
              <Text style={styles.title}>Aprendiz añadido ✅</Text>
              <Text style={styles.subtitle}>{resultado.nombre}</Text>
              <CredencialesAviso
                correo={resultado.correo}
                documento={resultado.documento}
                enviado={resultado.enviado}
                contrasena={resultado.clave}
              />
              <Pressable style={styles.submit} onPress={terminar} accessibilityRole="button">
                <Text style={styles.submitText}>Listo</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    );
  }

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
                <Text style={styles.title}>Añadir Aprendiz</Text>
                <Text style={styles.subtitle}>
                  Fichas · Ficha {idFicha}
                  {programaNombre ? ` · ${programaNombre}` : ''}
                </Text>
              </View>
              <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Cerrar">
                <Ionicons name="close" size={22} color={VictoriaColors.textOnLight} />
              </Pressable>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <View style={styles.fila}>
              <TextInput
                value={nombre}
                onChangeText={setNombre}
                placeholder="Nombres *"
                placeholderTextColor="#6b7d70"
                maxLength={100}
                style={[styles.input, styles.mitad]}
              />
              <TextInput
                value={apellido}
                onChangeText={setApellido}
                placeholder="Apellidos"
                placeholderTextColor="#6b7d70"
                maxLength={100}
                style={[styles.input, styles.mitad]}
              />
            </View>

            <Text style={styles.etiqueta}>Tipo de documento *</Text>
            <View style={styles.chips}>
              {TIPOS_DOCUMENTO.map((t) => (
                <Pressable
                  key={t}
                  style={[styles.chip, tipoDoc === t && styles.chipActivo]}
                  onPress={() => setTipoDoc(t)}>
                  <Text style={[styles.chipText, tipoDoc === t && styles.chipTextActivo]}>{t}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={numeroDoc}
              onChangeText={(t) => setNumeroDoc(t.replace(/[^A-Za-z0-9]/g, '').slice(0, 20))}
              placeholder="Número de documento *"
              placeholderTextColor="#6b7d70"
              style={styles.input}
            />

            <Text style={styles.etiqueta}>Fecha de nacimiento *</Text>
            <CampoFecha valor={nacimiento} onChange={setNacimiento} />

            <TextInput
              value={telefono}
              onChangeText={setTelefono}
              placeholder="Teléfono (opcional)"
              placeholderTextColor="#6b7d70"
              keyboardType="phone-pad"
              maxLength={20}
              style={styles.input}
            />
            <TextInput
              value={correoPersonal}
              onChangeText={setCorreoPersonal}
              placeholder="Correo personal *"
              placeholderTextColor="#6b7d70"
              keyboardType="email-address"
              autoCapitalize="none"
              style={styles.input}
            />
            <TextInput
              value={correoSena}
              onChangeText={setCorreoSena}
              placeholder="Correo SENA *"
              placeholderTextColor="#6b7d70"
              keyboardType="email-address"
              autoCapitalize="none"
              style={styles.input}
            />

            <Text style={styles.ayuda}>
              La contraseña temporal la genera el sistema y se envía al correo personal del aprendiz. Deberá
              cambiarla en su primer ingreso.
            </Text>

            <TextInput
              value={informacion}
              onChangeText={setInformacion}
              placeholder="Información principal del aprendiz (opcional)"
              placeholderTextColor="#6b7d70"
              multiline
              maxLength={500}
              style={styles.area}
            />

            <Pressable
              style={[styles.submit, exito && styles.submitExito, guardando && !exito && styles.submitDisabled]}
              onPress={guardar}
              disabled={guardando || exito}>
              {exito ? (
                <View style={styles.submitRow}>
                  <Ionicons name="checkmark-circle" size={20} color={VictoriaColors.white} />
                  <Text style={styles.submitText}>¡Aprendiz añadido!</Text>
                </View>
              ) : guardando ? (
                <View style={styles.submitRow}>
                  <ActivityIndicator color={VictoriaColors.white} size="small" />
                  <Text style={styles.submitText}>Guardando aprendiz...</Text>
                </View>
              ) : (
                <Text style={styles.submitText}>Añadir Aprendiz</Text>
              )}
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}