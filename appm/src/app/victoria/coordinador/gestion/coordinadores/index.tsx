import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';

import { CoordinadorFormModal } from '@/components/victoria/coordinador-form-modal';
import { VictoriaScreenShell } from '@/components/victoria/screen-shell';
import { useVictoriaToast } from '@/components/victoria/toast';
import { ExitButton, ListRow, PaneHeader } from '@/components/victoria/ui';
import { VictoriaColors } from '@/constants/victoria-theme';
import {
  cambiarEstadoCoordinador,
  type Coordinador,
  type ListaCoordinadores,
  obtenerCoordinadores,
} from '@/lib/coordinadores';
import { useRoleGuard } from '@/lib/role-guard';
import { styles } from './index.styles';

/**
 * Gestión de coordinadores: crear, editar y desactivar cuentas de coordinador.
 * Solo la ven los coordinadores PRINCIPALES (máximo 2). Esto es solo comodidad
 * de la pantalla: el candado real está en el backend (require_coordinador_principal),
 * que responde 403 a cualquier otro usuario aunque entre a esta URL directo.
 */
export default function CoordinadoresGestionScreen() {
  const perfil = useRoleGuard(['coordinador']);
  const { mostrarExito, mostrarError } = useVictoriaToast();

  const [lista, setLista] = useState<ListaCoordinadores | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editando, setEditando] = useState<Coordinador | null>(null);
  const [porDesactivar, setPorDesactivar] = useState<Coordinador | null>(null);
  const [procesando, setProcesando] = useState(false);

  const esPrincipal = perfil ? perfil.es_coordinador_principal === true : false;

  // Un coordinador normal no tiene nada que hacer aquí: se le devuelve al Inicio.
  useEffect(() => {
    if (perfil && !esPrincipal) router.replace('/victoria/coordinador/dashboard' as never);
  }, [perfil, esPrincipal]);

  const cargar = useCallback(() => {
    if (!perfil || !esPrincipal) return;
    obtenerCoordinadores()
      .then((datos) => {
        setLista(datos);
        setError(null);
      })
      .catch((err: any) => setError(err?.message ?? 'No se pudieron cargar los coordinadores.'));
  }, [perfil, esPrincipal]);

  useFocusEffect(cargar);

  function abrirCrear() {
    setEditando(null);
    setModalVisible(true);
  }

  function abrirEditar(c: Coordinador) {
    setEditando(c);
    setModalVisible(true);
  }

  async function cambiarEstado(c: Coordinador, estado: 'activo' | 'inactivo') {
    setProcesando(true);
    try {
      await cambiarEstadoCoordinador(c.id_usuario, estado);
      mostrarExito(estado === 'inactivo' ? 'Coordinador desactivado' : 'Coordinador reactivado');
      setPorDesactivar(null);
      cargar();
    } catch (err: any) {
      mostrarError(err?.message ?? 'No se pudo cambiar el estado.');
    } finally {
      setProcesando(false);
    }
  }

  if (perfil === undefined) {
    return (
      <VictoriaScreenShell>
        <ActivityIndicator color={VictoriaColors.white} />
      </VictoriaScreenShell>
    );
  }
  if (!perfil || !esPrincipal) return null;

  return (
    <VictoriaScreenShell>
      <PaneHeader eyebrow="VICTORIA > Inicio" title="Coordinadores" backHref="/victoria/coordinador/dashboard" />

      <View style={styles.topRow}>
        <Pressable style={styles.newButton} onPress={abrirCrear}>
          <Ionicons name="person-add-outline" size={16} color={VictoriaColors.white} />
          <Text style={styles.newButtonText}>Añadir coordinador</Text>
        </Pressable>

        {lista ? (
          <View style={styles.cupo}>
            <Ionicons name="shield-checkmark-outline" size={15} color={VictoriaColors.white} />
            <Text style={styles.cupoTexto}>
              Principales: {lista.total_principales} de {lista.maximo_principales}
            </Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.intro}>
        Los coordinadores «principales» son los únicos que pueden crear, editar y desactivar otros coordinadores. Los
        demás coordinadores ven lo mismo que tú, pero sin esta sección. Desactivar no borra la cuenta: se puede
        reactivar. Un coordinador principal está protegido (candado): para desactivarlo, primero quítale el
        permiso desde «Editar».
      </Text>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {!lista && !error ? <ActivityIndicator color={VictoriaColors.white} /> : null}
      {lista && lista.coordinadores.length === 0 ? <Text style={styles.vacio}>Aún no hay coordinadores.</Text> : null}

      <View style={styles.list}>
        {lista?.coordinadores.map((c) => {
          const inactivo = (c.estado ?? 'activo').toLowerCase() !== 'activo';
          const soyYo = c.id_usuario === perfil.id_usuario;
          return (
            <View key={c.id_usuario} style={[styles.row, inactivo && styles.rowInactiva]}>
              <View style={styles.rowMain}>
                <ListRow
                  icon={c.es_coordinador_principal ? 'shield-checkmark-outline' : 'person-outline'}
                  title={`${c.nombre} ${c.apellido ?? ''}`.trim()}
                  subtitle={`${c.tipo_documento} ${c.numero_documento} · ${c.correo_sena}`}
                />
              </View>

              <View style={styles.badges}>
                {soyYo ? (
                  <View style={[styles.badge, styles.badgeTu]}>
                    <Text style={styles.badgeTuTexto}>Tú</Text>
                  </View>
                ) : null}
                {c.es_coordinador_principal ? (
                  <View style={[styles.badge, styles.badgePrincipal]}>
                    <Ionicons name="shield-checkmark" size={11} color="#1a3322" />
                    <Text style={styles.badgePrincipalTexto}>Principal</Text>
                  </View>
                ) : null}
                {inactivo ? (
                  <View style={[styles.badge, styles.badgeInactivo]}>
                    <Text style={styles.badgeInactivoTexto}>Inactivo</Text>
                  </View>
                ) : null}
              </View>

              {/* Nadie se modifica a sí mismo desde aquí (lo rechaza el backend): sus datos están en «Actualizar datos». */}
              {!soyYo ? (
                <>
                  <Pressable style={styles.accion} onPress={() => abrirEditar(c)} hitSlop={6} accessibilityLabel="Editar">
                    <Ionicons name="create-outline" size={17} color={VictoriaColors.white} />
                  </Pressable>
                  {inactivo ? (
                    <Pressable style={styles.accion} onPress={() => cambiarEstado(c, 'activo')} hitSlop={6} accessibilityLabel="Reactivar">
                      <Ionicons name="refresh-circle-outline" size={17} color={VictoriaColors.white} />
                    </Pressable>
                  ) : c.es_coordinador_principal ? (
                    // Un coordinador principal no se puede desactivar ni eliminar mientras tenga el permiso
                    // (el backend responde 409): candado en vez del botón.
                    <View style={styles.accion} accessibilityLabel="Coordinador principal protegido: quítale primero el permiso en Editar para poder desactivarlo">
                      <Ionicons name="lock-closed-outline" size={17} color="rgba(255,255,255,0.55)" />
                    </View>
                  ) : (
                    <Pressable style={styles.accion} onPress={() => setPorDesactivar(c)} hitSlop={6} accessibilityLabel="Desactivar">
                      <Ionicons name="ban-outline" size={17} color="#ffb4b4" />
                    </Pressable>
                  )}
                </>
              ) : null}
            </View>
          );
        })}
      </View>

      <ExitButton />

      <CoordinadorFormModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onGuardado={(mensaje) => {
          mostrarExito(mensaje);
          cargar();
        }}
        coordinador={editando}
        principalesActuales={lista?.total_principales ?? 0}
        maximoPrincipales={lista?.maximo_principales ?? 2}
      />

      {/* Confirmación antes de desactivar */}
      <Modal visible={porDesactivar !== null} transparent animationType="fade" onRequestClose={() => setPorDesactivar(null)}>
        <Pressable style={styles.backdrop} onPress={() => setPorDesactivar(null)}>
          <Pressable style={styles.confirmCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.confirmTitulo}>¿Desactivar a {porDesactivar?.nombre}?</Text>
            <Text style={styles.confirmTexto}>
              Perderá el acceso a VICTORIA de inmediato. No se borra nada: podrás reactivar la cuenta cuando
              quieras.
            </Text>
            <View style={styles.confirmBotones}>
              <Pressable style={styles.btnCancelar} onPress={() => setPorDesactivar(null)} disabled={procesando}>
                <Text style={styles.btnCancelarTexto}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={styles.btnPeligro}
                onPress={() => porDesactivar && cambiarEstado(porDesactivar, 'inactivo')}
                disabled={procesando}>
                {procesando ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.btnPeligroTexto}>Desactivar</Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </VictoriaScreenShell>
  );
}
