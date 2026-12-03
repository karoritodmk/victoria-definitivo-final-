import { useCallback } from 'react';
import { useState } from 'react';
import { router, useFocusEffect } from 'expo-router';

import { obtenerPerfil, type Perfil } from '@/lib/auth';

/**
 * Guardia de rol para el FRONT. Esto es un complemento de la seguridad
 * real (que vive en el backend, en require_instructor -- ver
 * core/security.py): aunque alguien manipule la app o navegue directo a
 * una URL de instructor, la API igual rechaza con 403 cualquier llamada
 * que no venga de un token con rol instructor. Este hook solo evita que
 * un usuario con otro rol SIQUIERA VEA la pantalla — mejor experiencia,
 * no el candado real.
 *
 * - undefined: todavía cargando el perfil.
 * - null: no autorizado (ya se disparó el redirect).
 * - Perfil: autorizado, listo para pintar la pantalla.
 */
export function useRoleGuard(rolesPermitidos: string[], redirectHref = '/victoria/dashboard') {
  const [perfil, setPerfil] = useState<Perfil | null | undefined>(undefined);
  const permitidos = rolesPermitidos.map((r) => r.toLowerCase());

  const cargar = useCallback(() => {
    let cancelado = false;
    obtenerPerfil()
      .then((datos) => {
        if (cancelado) return;
        if (!datos) {
          // Sin sesión, token vencido o bloqueo por otra pestaña:
          // se sale del estado "cargando" para no quedar con el spinner infinito.
          setPerfil(null);
          router.replace('/login');
          return;
        }
        const rol = (datos.nombre_rol ?? '').toLowerCase();
        if (!permitidos.includes(rol)) {
          setPerfil(null);
          router.replace(redirectHref as never);
          return;
        }
        setPerfil(datos);
      })
      .catch(() => {
        if (cancelado) return;
        setPerfil(null);
        router.replace('/login');
      });
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redirectHref, rolesPermitidos.join(',')]);

  // useFocusEffect ya se ejecuta al montar la pantalla, por eso se quitó el
  // useEffect(cargar) que hacía la misma llamada dos veces a la vez.
  useFocusEffect(cargar);

  return perfil;
}
