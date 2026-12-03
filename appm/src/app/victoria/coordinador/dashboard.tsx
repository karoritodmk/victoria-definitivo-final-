import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { CoordinadorFormModal } from '@/components/victoria/coordinador-form-modal';
import { VictoriaScreenShell } from '@/components/victoria/screen-shell';
import { useVictoriaToast } from '@/components/victoria/toast';
import { DataCard, ExitButton, ListRow, PaneHeader } from '@/components/victoria/ui';
import { VictoriaColors } from '@/constants/victoria-theme';
import {
  CoordinadorApiError,
  DashboardCoordinador,
  obtenerDashboardCoordinador,
} from '@/lib/coordinador';
import { type ListaCoordinadores, obtenerCoordinadores } from '@/lib/coordinadores';
import { obtenerProgramas, type Programa } from '@/lib/programas';
import { useRoleGuard } from '@/lib/role-guard';
import { styles } from './dashboard.styles';

/** "1 ficha" / "2 fichas" */
function plural(n: number, singular: string, plural: string) {
  return n === 1 ? singular : plural;
}

/** "3 sin ficha" cuando hay pendientes; si no hay ninguno, el texto en positivo. */
function textoPendiente(n: number, conPendientes: string, sinPendientes: string) {
  return n > 0 ? `${n} ${conPendientes}` : sinPendientes;
}

/**
 * Dashboard exclusivo del rol coordinador. Vista GENERAL del sistema:
 * tres tarjetas tocables (Fichas, Instructores, Programas) con su total y
 * el pendiente más importante de cada una, y la lista "Fichas recientes".
 * Mismo patrón que victoria/instructor/dashboard.tsx: useRoleGuard bloquea
 * la pantalla a quien no sea coordinador, y GET /api/coordinador/dashboard
 * trae los datos reales.
 *
 * Solo los coordinadores PRINCIPALES (perfil.es_coordinador_principal) ven la
 * sección «Administración de coordinadores», con el botón para crear cuentas.
 * Es comodidad de la pantalla: el candado real está en el backend
 * (require_coordinador_principal responde 403 a cualquier otro).
 */
export default function CoordinadorDashboardScreen() {
  const perfil = useRoleGuard(['coordinador']);
  const [datos, setDatos] = useState<DashboardCoordinador | null>(null);
  const [programas, setProgramas] = useState<Programa[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [coordinadores, setCoordinadores] = useState<ListaCoordinadores | null>(null);
  const [modalCoordinador, setModalCoordinador] = useState(false);
  const { mostrarExito } = useVictoriaToast();

  const esPrincipal = perfil ? perfil.es_coordinador_principal === true : false;

  const cargar = useCallback(() => {
    if (!perfil) return;
    setCargando(true);
    obtenerDashboardCoordinador()
      .then((res) => {
        setDatos(res);
        setError(null);
      })
      .catch((err) =>
        setError(err instanceof CoordinadorApiError ? err.message : 'No se pudo cargar el dashboard.')
      )
      .finally(() => setCargando(false));
    // Los programas se piden aparte (GET /api/programas): así la tarjeta no
    // depende de que el backend del dashboard ya traiga ese dato.
    obtenerProgramas()
      .then(setProgramas)
      .catch(() => setProgramas(null));
    // Solo un principal puede pedir la lista de coordinadores (para el cupo de 2).
    if (perfil.es_coordinador_principal === true) {
      obtenerCoordinadores()
        .then(setCoordinadores)
        .catch(() => setCoordinadores(null));
    } else {
      setCoordinadores(null);
    }
  }, [perfil]);

  useFocusEffect(cargar);

  if (perfil === undefined) {
    return (
      <VictoriaScreenShell>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={VictoriaColors.white} />
        </View>
      </VictoriaScreenShell>
    );
  }
  if (!perfil) return null;

  return (
    <VictoriaScreenShell>
      <PaneHeader eyebrow="VICTORIA > Inicio" title={`Bienvenido, ${perfil.nombre}`} />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {cargando && !datos ? (
        <ActivityIndicator color={VictoriaColors.white} style={styles.loader} />
      ) : null}

      {datos ? (
        <>
          <View style={styles.cardsRow}>
            <DataCard
              icon="folder-outline"
              title={`${datos.total_fichas} ${plural(datos.total_fichas, 'ficha', 'fichas')}`}
              subtitle={`${datos.fichas_activas} ${plural(datos.fichas_activas, 'activa', 'activas')}\n${textoPendiente(datos.fichas_sin_instructor, 'sin instructor asignado', 'Todas con instructor')}`}
              style={styles.card}
              onPress={() => router.push('/victoria/coordinador/fichas' as never)}
            />
            <DataCard
              icon="person-outline"
              title={`${datos.total_instructores} ${plural(datos.total_instructores, 'instructor', 'instructores')}`}
              subtitle={`Equipo docente\n${textoPendiente(datos.instructores_sin_asignacion, 'sin asignaciones', 'Todos con asignaciones')}`}
              style={styles.card}
              onPress={() => router.push('/victoria/coordinador/instructores' as never)}
            />
            <DataCard
              icon="school-outline"
              title={
                programas
                  ? `${programas.length} ${plural(programas.length, 'programa', 'programas')}`
                  : 'Programas'
              }
              subtitle={
                programas
                  ? `Programas de formación\n${textoPendiente(
                      programas.filter((p) => p.id_sede == null).length,
                      'sin sede asignada',
                      'Todos con sede'
                    )}`
                  : 'Programas de formación'
              }
              style={styles.card}
              onPress={() => router.push('/victoria/coordinador/sedes' as never)}
            />
          </View>

          {esPrincipal ? (
            <View style={styles.adminBlock}>
              <Text style={styles.sectionLabel}>Administración de coordinadores</Text>
              <View style={styles.adminRow}>
                <Pressable
                  style={styles.crearBoton}
                  onPress={() => setModalCoordinador(true)}
                  accessibilityLabel="Añadir coordinador">
                  <Ionicons name="person-add-outline" size={16} color={VictoriaColors.white} />
                  <Text style={styles.crearBotonTexto}>Añadir coordinador</Text>
                </Pressable>
                {coordinadores ? (
                  <View style={styles.cupo}>
                    <Ionicons name="shield-checkmark-outline" size={15} color={VictoriaColors.white} />
                    <Text style={styles.cupoTexto}>
                      Principales: {coordinadores.total_principales} de {coordinadores.maximo_principales}
                    </Text>
                  </View>
                ) : null}
              </View>
              <ListRow
                icon="shield-checkmark-outline"
                title="Coordinadores"
                subtitle={
                  coordinadores
                    ? `${coordinadores.coordinadores.filter((c) => (c.estado ?? 'activo').toLowerCase() === 'activo').length} activos · Crear, editar y desactivar cuentas`
                    : 'Crear, editar y desactivar cuentas'
                }
                actionLabel="Ver todos"
                actionHref="/victoria/coordinador/gestion/coordinadores"
              />
            </View>
          ) : null}

          <Text style={styles.sectionLabel}>Fichas recientes</Text>
          {datos.fichas_recientes.length === 0 ? (
            <Text style={styles.empty}>Todavía no hay fichas para mostrar.</Text>
          ) : (
            <View style={styles.list}>
              {datos.fichas_recientes.map((ficha) => (
                <ListRow
                  key={ficha.id_ficha}
                  icon="folder-outline"
                  title={`Ficha ${ficha.numero_ficha ?? ficha.id_ficha}`}
                  subtitle={`${ficha.nombre_programa ?? 'Programa'} · ${ficha.num_estudiantes} estudiantes`}
                  actionLabel="Ver"
                  onPressAction={() => router.push('/victoria/coordinador/fichas' as never)}
                />
              ))}
            </View>
          )}
        </>
      ) : null}

      {esPrincipal ? (
        <CoordinadorFormModal
          visible={modalCoordinador}
          onClose={() => setModalCoordinador(false)}
          onGuardado={(mensaje) => {
            mostrarExito(mensaje);
            cargar();
          }}
          coordinador={null}
          principalesActuales={coordinadores?.total_principales ?? 0}
          maximoPrincipales={coordinadores?.maximo_principales ?? 2}
        />
      ) : null}

      <ExitButton />
    </VictoriaScreenShell>
  );
}