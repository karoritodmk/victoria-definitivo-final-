import { API_BASE_URL } from '@/lib/api-config';
import { mensajeDeRespuesta } from '@/lib/api-error';
import { getToken } from '@/lib/auth';

export type RolCuenta = 'coordinador' | 'instructor' | 'aprendiz';

/**
 * PUT /api/{rol}/perfil/contrasena (routes/perfil.py).
 * El servidor comprueba la contraseña actual y que la nueva sea segura;
 * si algo falla lanza un Error con el mensaje listo para mostrar.
 */
export async function cambiarContrasena(
  rol: RolCuenta,
  contrasenaActual: string,
  contrasenaNueva: string
): Promise<void> {
  const token = await getToken();
  if (!token) throw new Error('Debes iniciar sesión de nuevo.');

  let respuesta: Response;
  try {
    respuesta = await fetch(`${API_BASE_URL}/api/${rol}/perfil/contrasena`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contrasena_actual: contrasenaActual, contrasena_nueva: contrasenaNueva }),
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
  }
  if (!respuesta.ok) {
    const datos = await respuesta.json().catch(() => ({}));
    throw new Error(mensajeDeRespuesta(respuesta.status, datos.detail, 'No se pudo cambiar la contraseña.'));
  }
}