import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import CoordinadorDashboardScreen from '@/app/victoria/coordinador/dashboard';
import InstructorDashboardScreen from '@/app/victoria/instructor/dashboard';
import { VictoriaScreenShell } from '@/components/victoria/screen-shell';
import { DataCard, ExitButton, ListRow, PaneHeader } from '@/components/victoria/ui';
import { VictoriaColors } from '@/constants/victoria-theme';
import { obtenerPerfil, type Perfil } from '@/lib/auth';
import { ETIQUETA_ESTADO, obtenerProximasTareas, type TareaProxima } from '@/lib/tareas';
import { styles } from './dashboard.styles';

/**
 * Pantalla a la que llegan TODOS los roles después de iniciar sesión.
 * Según el rol, muestra el inicio que le pertenece SIN redirigir:
 *   - coordinador -> el dashboard completo de coordinador/dashboard.tsx
 *   - instructor  -> el dashboard completo de instructor/dashboard.tsx
 *   - aprendiz    -> su inicio (abajo)
 */
export default function DashboardPorRol() {
  const [perfil, setPerfil] = useState<Perfil | null | undefined>(undefined);

  useEffect(() => {
    let cancelado = false;
    obtenerPerfil()
      .then((p) => {
        if (!cancelado) setPerfil(p);
      })
      .catch(() => {
        if (!cancelado) setPerfil(null);
      });
    return () => {
      cancelado = true;
    };
  }, []);

  if (perfil === undefined) {
    return (
      <VictoriaScreenShell>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={VictoriaColors.white} />
        </View>
      </VictoriaScreenShell>
    );
  }

  if (!perfil) return <Redirect href="/login" />;

  const rol = (perfil.nombre_rol ?? '').toLowerCase();
  if (rol === 'coordinador') return <CoordinadorDashboardScreen />;
  if (rol === 'instructor') return <InstructorDashboardScreen />;

  return <InicioAprendiz perfil={perfil} />;
}

/** Inicio del aprendiz: su ficha y las tareas más próximas. */
function InicioAprendiz({ perfil }: { perfil: Perfil }) {
  const [tareas, setTareas] = useState<TareaProxima[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(() => {
    setCargando(true);
    obtenerProximasTareas(5)
      .then((res) => {
        setTareas(res);
        setError(null);
      })
      .catch(() => setError('No se pudieron cargar las tareas próximas.'))
      .finally(() => setCargando(false));
  }, []);

  useFocusEffect(cargar);

  const ficha = perfil.ficha_info;

  return (
    <VictoriaScreenShell>
      <PaneHeader eyebrow="VICTORIA > Inicio" title={`Bienvenido, ${perfil.nombre}`} />

      <View style={styles.cardsRow}>
        <DataCard
          icon="school-outline"
          title={ficha?.programa ?? 'Sin programa asignado'}
          subtitle={ficha?.director ? `Director de grupo: ${ficha.director}` : 'Programa de Formación'}
          style={styles.card}
        />
        <DataCard
          icon="id-card-outline"
          title={ficha ? String(ficha.id_ficha) : '—'}
          subtitle={ficha?.trimestre ? `Ficha · ${ficha.trimestre}` : 'Ficha de formación'}
          style={styles.card}
        />
        <DataCard
          icon="layers-outline"
          title="Competencias"
          subtitle="Ver mis competencias y tareas"
          style={styles.card}
          onPress={() => router.push('/victoria/competencias' as never)}
        />
      </View>

      <Text style={styles.sectionLabel}>Próximas tareas</Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {cargando && !tareas ? (
        <ActivityIndicator color={VictoriaColors.white} style={styles.loader} />
      ) : null}

      {tareas && tareas.length === 0 ? (
        <Text style={styles.empty}>No tienes tareas próximas.</Text>
      ) : null}

      {tareas && tareas.length > 0 ? (
        <View style={styles.list}>
          {tareas.map((t) => (
            <ListRow
              key={t.id_tarea}
              icon="document-text-outline"
              title={t.titulo}
              subtitle={`${t.nombre_competencia} · ${ETIQUETA_ESTADO[t.estado] ?? t.estado}${
                t.fecha_limite ? ` · Entrega: ${t.fecha_limite.slice(0, 10)}` : ''
              }`}
              actionLabel="Ver"
              onPressAction={() => router.push(`/victoria/tarea/${t.id_tarea}` as never)}
            />
          ))}
        </View>
      ) : null}

      <ExitButton />
    </VictoriaScreenShell>
  );
}