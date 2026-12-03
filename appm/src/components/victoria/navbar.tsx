import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Link, useGlobalSearchParams, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native'; 
import { CambioContrasenaObligatorio } from '@/components/victoria/cambio-contrasena-obligatorio';
import { NotificationsPanel, ProfilePanel } from '@/components/victoria/panels';
import { VictoriaColors } from '@/constants/victoria-theme';
import { obtenerPerfil } from '@/lib/auth';
import type { RolCuenta } from '@/lib/cambiar-contrasena';
import { rolActualPestana } from '@/lib/sesion-pestanas';
import { esNoLeida, obtenerNotificaciones } from '@/lib/notificaciones';
import { styles } from './navbar.styles';

type Tab = {
  href: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  match: string;
};

// Pestañas del rol APRENDIZ (comportamiento original, sin cambios).
const TABS_APRENDIZ: Tab[] = [
  { href: '/victoria/dashboard', label: 'Inicio', icon: 'home-outline', match: '/dashboard' },
  {
    href: '/victoria/competencias',
    label: 'Competencias',
    icon: 'layers-outline',
    match: '/competencias',
  },
  {
    href: '/victoria/portafolio',
    label: 'Portafolio',
    icon: 'folder-outline',
    match: '/portafolio',
  },
  { href: '/victoria/notas', label: 'Notas', icon: 'document-text-outline', match: '/notas' },
  {
    href: '/victoria/seguimiento',
    label: 'Seguimiento',
    icon: 'create-outline',
    match: '/seguimiento',
  },
];

// Pestañas EXCLUSIVAS del rol INSTRUCTOR (Doc22). Apuntan a
// src/app/victoria/instructor/*, que a su vez están protegidas con
// useRoleGuard(['instructor']) y, en el backend, con require_instructor.
// Un aprendiz/coordinador/administrador nunca ve estos links: el navbar
// decide qué set de tabs pintar según nombre_rol (ver useEffect abajo).
const TABS_INSTRUCTOR: Tab[] = [
  {
    href: '/victoria/instructor/dashboard',
    label: 'Inicio',
    icon: 'home-outline',
    match: '/instructor/dashboard',
  },
  {
    href: '/victoria/instructor/competencias',
    label: 'Competencias',
    icon: 'layers-outline',
    match: '/instructor/competencias',
  },
  {
    href: '/victoria/instructor/portafolios',
    label: 'Portafolios',
    icon: 'folder-outline',
    match: '/instructor/portafolios',
  },
  {
    href: '/victoria/instructor/mi-portafolio',
    label: 'Portafolio',
    icon: 'document-outline',
    match: '/instructor/mi-portafolio',
  },
  {
    href: '/victoria/instructor/comentario',
    label: 'Comentario',
    icon: 'journal-outline',
    match: '/instructor/comentario',
  },
];

// Pestañas EXCLUSIVAS del rol COORDINADOR. Apuntan a
// src/app/victoria/coordinador/*, protegidas con
// useRoleGuard(['coordinador']) y, en el backend, con require_coordinador.
const TABS_COORDINADOR: Tab[] = [
  {
    href: '/victoria/coordinador/dashboard',
    label: 'Inicio',
    icon: 'home-outline',
    match: '/coordinador/dashboard',
  },
  {
    href: '/victoria/coordinador/sedes',
    label: 'Sedes',
    icon: 'business-outline',
    match: '/coordinador/sedes',
  },
  {
    href: '/victoria/coordinador/fichas',
    label: 'Fichas SENA',
    icon: 'copy-outline',
    match: '/coordinador/fichas',
  },

  {
    href: '/victoria/coordinador/instructores',
    label: 'Instructores',
    icon: 'people-outline',
    match: '/coordinador/instructores',
  },
];

/** Mientras no se conoce el rol no se dibuja ninguna pestaña (así no aparecen las de otro rol por un instante). */
const SIN_TABS: Tab[] = [];

/** Pestañas que corresponden a un rol, o null si el rol no se reconoce. */
function tabsDeRol(rol: string | null | undefined): Tab[] | null {
  const r = (rol ?? '').toLowerCase();
  if (r === 'instructor') return TABS_INSTRUCTOR;
  if (r === 'coordinador') return TABS_COORDINADOR;
  if (r === 'aprendiz') return TABS_APRENDIZ;
  return null;
}

/**
 * ¿Esta pestaña corresponde a la pantalla actual?
 * La pantalla de detalle de tarea (/victoria/tarea/[id]) es parte del flujo de
 * Competencias aunque su URL no lo diga, así que esa pestaña sigue marcada ahí.
 */
function tabCoincide(tab: Tab, pathname: string): boolean {
  return (
    pathname.includes(tab.match) ||
    (tab.match === '/competencias' && pathname.includes('/victoria/tarea')) ||
    (tab.match === '/instructor/competencias' && pathname.includes('/instructor/tarea'))
  );
}

export function VictoriaNavbar({
  onActiveTabMeasure,
}: {
  onActiveTabMeasure?: (centerX: number) => void;
}) {
  const rutaReal = usePathname();
  const { desde } = useGlobalSearchParams<{ desde?: string }>();
  // El perfil de un instructor abierto desde una ficha ("Instructor jefe") lleva ?desde=fichas:
  // se sigue contando como parte de Fichas para que la barra no salte a la pestaña Instructores.
  const pathname =
    desde === 'fichas' && rutaReal.includes('/coordinador/instructores/')
      ? rutaReal.replace('/coordinador/instructores/', '/coordinador/fichas/')
      : rutaReal;
  const [showNotifs, setShowNotifs] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  // Cada pantalla vuelve a montar este navbar: se parte del rol ya conocido para que
  // no se dibujen primero las pestañas de aprendiz y luego salten a las del rol real.
  const [tabs, setTabs] = useState<Tab[]>(() => tabsDeRol(rolActualPestana()) ?? SIN_TABS);
  const [noLeidas, setNoLeidas] = useState(0);
  // Rol de quien debe cambiar su contraseña temporal (null = nadie).
  const [cambioObligatorio, setCambioObligatorio] = useState<RolCuenta | null>(null);
  const activeTabRef = useRef<View>(null);
  const centralNavRef = useRef<View>(null);

  useEffect(() => {
    let cancelado = false;
    obtenerPerfil().then((perfil) => {
      if (cancelado) return;
      const rol = (perfil?.nombre_rol ?? '').toLowerCase();
      if (
        perfil?.debe_cambiar_contrasena === true &&
        (rol === 'coordinador' || rol === 'instructor' || rol === 'aprendiz')
      ) {
        setCambioObligatorio(rol);
      }
      setTabs(tabsDeRol(rol) ?? TABS_APRENDIZ);
    });
    return () => {
      cancelado = true;
    };
  }, []);

  // Globito de "novedades" sobre la campana: se refresca solo, en silencio
  // (sin bloquear ni mostrar errores) al montar el navbar -- que aparece en
  // TODAS las pantallas de Victoria -- y otra vez cada vez que se cierra el
  // panel (por si el usuario marcó/leyó/borró algo mientras estaba abierto).
  useEffect(() => {
    let cancelado = false;
    obtenerNotificaciones()
      .then((datos) => {
        if (!cancelado) setNoLeidas(datos.filter(esNoLeida).length);
      })
      .catch(() => {
        // Silencioso a propósito: si no hay sesión o falla la red, el
        // globito simplemente no aparece -- no es motivo para romper el navbar.
      });
    return () => {
      cancelado = true;
    };
  }, [showNotifs]);

  // Tooltip nativo del navegador (el mismo globito que sale al pasar el cursor
  // por los iconos de Chrome): al dejar el cursor sobre una pestaña aparece su
  // nombre, útil sobre todo en el coordinador, donde las inactivas solo
  // muestran el icono. Solo aplica en web; en celular no hay cursor.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const contenedor = centralNavRef.current as unknown as HTMLElement | null;
    if (!contenedor || typeof contenedor.querySelectorAll !== 'function') return;
    const enlaces = contenedor.querySelectorAll('a');
    enlaces.forEach((enlace, i) => {
      const tab = tabs[i];
      if (tab) enlace.setAttribute('title', tab.label);
    });
  }, [tabs]);

  // Mide en píxeles reales dónde quedó el tab activo (solo tiene sentido en
  // web, donde screen-shell dibuja la muesca con backdrop-filter). Se
  // recalcula al cambiar de pestaña y al redimensionar la ventana, así la
  // muesca sigue al tab activo sin quedar fija.
   useEffect(() => {
    if (Platform.OS !== 'web' || !onActiveTabMeasure) return;

    // Se guarda en una constante local ya verificada como no-undefined:
    // dentro de la función anidada "medir" TypeScript no arrastra el
    // chequeo de arriba (!onActiveTabMeasure) hasta ahí, así que sin esto
    // marca el error "possibly undefined" aunque en runtime sí está bien.
    const medirTabActivo = onActiveTabMeasure;

    function medir() {
      const el = activeTabRef.current as unknown as HTMLElement | null;
      if (!el || typeof el.getBoundingClientRect !== 'function') return;
      const rect = el.getBoundingClientRect();
      medirTabActivo(rect.left + rect.width / 2);
    }

    const frame = requestAnimationFrame(medir);
    // Segunda medición: si la fuente o el ancho de la pestaña activa terminan de
    // asentarse un instante después, la muesca se corrige sola.
    const retardo = setTimeout(medir, 200);
    window.addEventListener('resize', medir);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(retardo);
      window.removeEventListener('resize', medir);
    };
  }, [pathname, tabs, onActiveTabMeasure]);
  
  return (
    <BlurView intensity={25} tint="dark" style={styles.navbar}>
      <View style={styles.brandWrapper}>
        <Text style={styles.brandLetter}>V</Text>
      </View>

      <View ref={centralNavRef as never} style={styles.centralNav}>
        {tabs.map((tab, indice) => {
          // Si la pantalla no pertenece a ninguna pestaña (por ejemplo
          // Coordinadores, que cuelga de Inicio), se marca la primera
          // (Inicio) para que la muesca siempre apunte a un icono real.
          const hayActiva = tabs.some((t) => tabCoincide(t, pathname));
          const active = tabCoincide(tab, pathname) || (!hayActiva && indice === 0);
          return (
            <Link
              key={tab.href}
              ref={active ? (activeTabRef as never) : undefined}
              href={tab.href as never}
              accessibilityLabel={tab.label}
              style={[styles.menuTabItem, active && styles.menuTabItemActive]}>
              <Ionicons
                name={tab.icon}
                size={15}
                color={active ? VictoriaColors.white : 'rgba(255,255,255,0.6)'}
              />
              {/* En todos los roles solo la pestaña activa muestra el texto;
                  las demás muestran únicamente el icono. */}
              {active ? (
                <Text style={[styles.menuTabText, active && styles.menuTabTextActive]}>
                  {'  ' + tab.label}
                </Text>
              ) : null}
            </Link>
          );
        })}
      </View>

      <View style={styles.profileActions}>
        <Pressable style={styles.actionCircle} onPress={() => setShowNotifs(true)}>
          <Ionicons name="notifications-outline" size={26} color="rgba(255,255,255,0.85)" />
          {noLeidas > 0 ? (
            <View style={styles.notifBadge}>
              <Text style={styles.notifBadgeText}>{noLeidas > 9 ? '9+' : noLeidas}</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable style={styles.actionCircle} onPress={() => setShowProfile(true)}>
          <Ionicons name="person-circle-outline" size={28} color="rgba(255,255,255,0.85)" />
        </Pressable>
      </View>

      <NotificationsPanel
        visible={showNotifs}
        onClose={() => setShowNotifs(false)}
        onUnreadChange={setNoLeidas}
      />
      <ProfilePanel visible={showProfile} onClose={() => setShowProfile(false)} />
      <CambioContrasenaObligatorio rol={cambioObligatorio} onCambiada={() => setCambioObligatorio(null)} />
    </BlurView>
  );
}