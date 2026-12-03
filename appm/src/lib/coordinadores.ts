import { API_BASE_URL } from '@/lib/api-config';
import { mensajeDeRespuesta } from '@/lib/api-error';
import { getToken } from '@/lib/auth';

/**
 * Gestión de coordinadores (solo para coordinadores PRINCIPALES).
 * Endpoints: /api/coordinador/coordinadores (ver routes/gestion_coordinadores.py).
 * El backend es el que decide quién puede usarlos (403 para los demás); la
 * pantalla solo oculta la sección a quien no tiene el permiso.
 */
export const TIPOS_DOCUMENTO = ['CC', 'TI', 'CE', 'PPT', 'PEP'] as const;

export type Coordinador = {
  id_usuario: number;
  nombre: string;
  apellido: string | null;
  tipo_documento: string;
  numero_documento: string;
  fecha_nacimiento: string;
  correo_personal: string;
  correo_sena: string;
  telefono: string | null;
  estado: string | null;
  es_coordinador_principal: boolean;
  id_coordinacion: number | null;
  id_sede: number | null;
  fecha_creacion: string | null;
};

export type ListaCoordinadores = {
  maximo_principales: number;
  total_principales: number;
  coordinadores: Coordinador[];
};

export type CoordinadorNuevo = {
  nombre: string;
  apellido?: string;
  tipo_documento: string;
  numero_documento: string; // también es el «usuario» con el que entra
  fecha_nacimiento: string; // AAAA-MM-DD
  correo_personal: string;
  correo_sena: string;
  telefono?: string;
  id_coordinacion?: number;
  id_sede?: number;
  contrasena: string;
  es_coordinador_principal: boolean;
};

/** Solo se envía lo que cambió. `contrasena` REEMPLAZA la actual (restablecimiento). */
export type CoordinadorCambios = Partial<
  Omit<CoordinadorNuevo, 'telefono' | 'apellido' | 'id_coordinacion' | 'id_sede'>
> & {
  telefono?: string | null;
  apellido?: string | null;
  id_coordinacion?: number | null;
  id_sede?: number | null;
};

async function pedir<T>(
  ruta: string,
  fallback: string,
  opciones: { method?: string; body?: unknown } = {}
): Promise<T> {
  const token = await getToken();
  if (!token) throw new Error('Debes iniciar sesión de nuevo.');
  let respuesta: Response;
  try {
    respuesta = await fetch(`${API_BASE_URL}/api/coordinador/coordinadores${ruta}`, {
      method: opciones.method ?? 'GET',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined,
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(mensajeDeRespuesta(respuesta.status, datos.detail, fallback));
  return datos as T;
}

export function obtenerCoordinadores() {
  return pedir<ListaCoordinadores>('', 'No se pudieron cargar los coordinadores.');
}

export function crearCoordinador(datos: CoordinadorNuevo) {
  return pedir<Coordinador>('', 'No se pudo crear el coordinador.', { method: 'POST', body: datos });
}

export function editarCoordinador(id: number, cambios: CoordinadorCambios) {
  return pedir<Coordinador>(`/${id}`, 'No se pudo actualizar el coordinador.', { method: 'PUT', body: cambios });
}

/** «Eliminar» = desactivar: la cuenta no se borra y se puede reactivar. */
export function cambiarEstadoCoordinador(id: number, estado: 'activo' | 'inactivo') {
  return pedir<Coordinador>(`/${id}/estado`, 'No se pudo cambiar el estado del coordinador.', {
    method: 'PUT',
    body: { estado },
  });
}

// ---------------------------------------------------------------------
// Contraseña: misma política que el backend (schemas/usuario.py)
// ---------------------------------------------------------------------

/** null si la contraseña cumple la política; si no, el mensaje de qué le falta. */
export function contrasenaInvalida(valor: string): string | null {
  const faltas: string[] = [];
  if (valor.length < 8) faltas.push('mínimo 8 caracteres');
  if (!/[A-Z]/.test(valor)) faltas.push('al menos una mayúscula');
  if (!/[a-z]/.test(valor)) faltas.push('al menos una minúscula');
  if (!/[0-9]/.test(valor)) faltas.push('al menos un número');
  if (!/[^A-Za-z0-9]/.test(valor)) faltas.push('al menos un carácter especial');
  return faltas.length ? `La contraseña debe tener ${faltas.join(', ')}.` : null;
}

function aleatorio(max: number): number {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } }).crypto;
  if (c?.getRandomValues) {
    const a = new Uint32Array(1);
    c.getRandomValues(a);
    return a[0] % max;
  }
  return Math.floor(Math.random() * max);
}

/** Contraseña temporal de 12 caracteres que cumple la política (sin caracteres que se confundan: 0/O, 1/l/I). */
export function generarContrasenaTemporal(): string {
  const MAYUSCULAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const MINUSCULAS = 'abcdefghijkmnopqrstuvwxyz';
  const NUMEROS = '23456789';
  const ESPECIALES = '#$%&*+-=?@!';
  const todos = MAYUSCULAS + MINUSCULAS + NUMEROS + ESPECIALES;
  const elegir = (conjunto: string) => conjunto[aleatorio(conjunto.length)];

  const caracteres = [elegir(MAYUSCULAS), elegir(MINUSCULAS), elegir(NUMEROS), elegir(ESPECIALES)];
  while (caracteres.length < 12) caracteres.push(elegir(todos));
  for (let i = caracteres.length - 1; i > 0; i--) {
    const j = aleatorio(i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }
  return caracteres.join('');
}
