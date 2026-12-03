"""
Lógica de negocio de la gestión de coordinadores.

Quién puede entrar aquí lo decide la ruta (require_coordinador_principal).
Estas son las reglas del negocio:

  1. Máximo MAX_COORDINADORES_PRINCIPALES coordinadores con el permiso de
     principal (los únicos que gestionan coordinadores).
  2. Nadie se edita, se desactiva ni se cambia el permiso a sí mismo desde
     aquí: así el principal que actúa siempre sigue siendo principal y NUNCA
     se queda el sistema sin ninguno. (Sus propios datos: "Actualizar datos".)
  3. "Eliminar" = DESACTIVAR (estado "inactivo"): es reversible y no arrastra
     tareas, entregas ni comentarios. get_current_active_user y el login ya
     rechazan a los usuarios inactivos al instante.
  4. Un coordinador PRINCIPAL está protegido: no se puede desactivar mientras
     conserve el permiso. Para desactivarlo, primero se le quita el permiso
     (editar) y después se desactiva. Un coordinador desactivado nunca queda
     con el permiso de principal.
  5. La contraseña que fija quien crea la cuenta (o la que restablece) es
     TEMPORAL: la cuenta queda con debe_cambiar_contrasena = True y la app obliga
     a cambiarla en el primer ingreso (PUT /api/coordinador/perfil/contrasena
     apaga la bandera).
"""
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from core.security import hash_password
from models.rol import Rol
from models.usuario import Usuario
from schemas.gestion_coordinadores import CoordinadorCrear, CoordinadorEditar

MAX_COORDINADORES_PRINCIPALES = 2
NOMBRE_ROL_COORDINADOR = "coordinador"

# Llave del candado de PostgreSQL que serializa los cambios de cupo. Debe ser
# la MISMA que usa el trigger de sql/001_coordinadores_principales.sql.
CLAVE_BLOQUEO_CUPO_PRINCIPALES = 7_203_001

MSG_PRINCIPAL_PROTEGIDO = (
    "Un coordinador principal está protegido y no se puede desactivar. "
    "Quítale primero el permiso de principal (Editar) y luego desactívalo."
)

# Campos que no se pueden dejar vacíos al editar.
_OBLIGATORIOS = ("nombre", "tipo_documento", "numero_documento", "fecha_nacimiento", "correo_personal", "correo_sena")
_EDITABLES = _OBLIGATORIOS + ("apellido", "telefono", "id_coordinacion", "id_sede")


def _error(codigo: int, detalle: str):
    raise HTTPException(status_code=codigo, detail=detalle)


class GestionCoordinadoresService:
    def __init__(self, db: Session):
        self.db = db

    # ----------------------------------------------------------------
    # Helpers
    # ----------------------------------------------------------------
    def _rol_coordinador(self) -> Rol:
        rol = self.db.query(Rol).filter(Rol.nombre_rol.ilike(NOMBRE_ROL_COORDINADOR)).first()
        if not rol:
            _error(status.HTTP_500_INTERNAL_SERVER_ERROR, "No existe el rol 'coordinador' en la base de datos.")
        return rol

    def _contar_principales(self) -> int:
        return (
            self.db.query(func.count(Usuario.id_usuario))
            .filter(
                Usuario.id_rol == self._rol_coordinador().id_rol,
                Usuario.es_coordinador_principal.is_(True),
            )
            .scalar()
        ) or 0

    def _bloquear_cupo(self) -> None:
        """Dos peticiones simultáneas no pueden pasar el límite de 2.

        Sin esto, ambas contarían 1 principal y ambas guardarían otro, y quedarían 3.
        El candado (advisory lock, solo en PostgreSQL) se suelta solo al hacer
        commit o rollback, así que cada petición cuenta y guarda sin que otra se
        meta en medio. En otras bases (SQLite de los tests) no hace nada.
        """
        if self.db.get_bind().dialect.name == "postgresql":
            self.db.execute(
                text("SELECT pg_advisory_xact_lock(:clave)"),
                {"clave": CLAVE_BLOQUEO_CUPO_PRINCIPALES},
            )

    def _verificar_cupo_principal(self) -> None:
        self._bloquear_cupo()
        if self._contar_principales() >= MAX_COORDINADORES_PRINCIPALES:
            _error(
                status.HTTP_409_CONFLICT,
                f"Ya hay {MAX_COORDINADORES_PRINCIPALES} coordinadores principales. "
                "Quita el permiso a uno de ellos antes de dárselo a otro.",
            )

    def _coordinador_o_404(self, id_usuario: int) -> Usuario:
        u = (
            self.db.query(Usuario)
            .filter(Usuario.id_usuario == id_usuario, Usuario.id_rol == self._rol_coordinador().id_rol)
            .first()
        )
        if not u:
            _error(status.HTTP_404_NOT_FOUND, "Coordinador no encontrado.")
        return u

    def _no_es_uno_mismo(self, id_usuario: int, actor: Usuario) -> None:
        if id_usuario == actor.id_usuario:
            _error(
                status.HTTP_400_BAD_REQUEST,
                "No puedes modificar tu propia cuenta desde aquí. Usa «Actualizar datos» en tu perfil.",
            )

    def _verificar_unicos(
        self,
        numero_documento: Optional[str],
        correo_personal: Optional[str],
        correo_sena: Optional[str],
        excluir_id: Optional[int] = None,
    ) -> None:
        def _existe(columna, valor) -> bool:
            if valor is None:
                return False
            q = self.db.query(Usuario).filter(columna == valor)
            if excluir_id is not None:
                q = q.filter(Usuario.id_usuario != excluir_id)
            return q.first() is not None

        if _existe(Usuario.numero_documento, numero_documento):
            _error(status.HTTP_400_BAD_REQUEST, "Ya existe un usuario con ese número de documento.")
        if _existe(Usuario.correo_personal, correo_personal):
            _error(status.HTTP_400_BAD_REQUEST, "Ya existe un usuario con ese correo personal.")
        if _existe(Usuario.correo_sena, correo_sena):
            _error(status.HTTP_400_BAD_REQUEST, "Ya existe un usuario con ese correo SENA.")

    # ----------------------------------------------------------------
    # Casos de uso
    # ----------------------------------------------------------------
    def listar(self) -> dict:
        rol = self._rol_coordinador()
        coordinadores = (
            self.db.query(Usuario)
            .filter(Usuario.id_rol == rol.id_rol)
            .order_by(
                Usuario.estado.asc(),  # "activo" antes que "inactivo"
                Usuario.es_coordinador_principal.desc(),
                Usuario.nombre.asc(),
            )
            .all()
        )
        return {
            "maximo_principales": MAX_COORDINADORES_PRINCIPALES,
            "total_principales": self._contar_principales(),
            "coordinadores": coordinadores,
        }

    def crear(self, data: CoordinadorCrear) -> Usuario:
        self._verificar_unicos(data.numero_documento, data.correo_personal, data.correo_sena)
        if data.es_coordinador_principal:
            self._verificar_cupo_principal()

        datos = data.model_dump()
        datos["contrasena"] = hash_password(datos.pop("contrasena"))  # nunca se guarda en claro
        nuevo = Usuario(
            **datos,
            id_rol=self._rol_coordinador().id_rol,
            estado="activo",
            debe_cambiar_contrasena=True,  # la clave la eligió otra persona: es temporal
        )
        self.db.add(nuevo)
        self.db.commit()
        self.db.refresh(nuevo)
        return nuevo

    def editar(self, id_usuario: int, data: CoordinadorEditar, actor: Usuario) -> Usuario:
        self._no_es_uno_mismo(id_usuario, actor)
        u = self._coordinador_o_404(id_usuario)
        cambios = data.model_dump(exclude_unset=True)

        for campo in _OBLIGATORIOS:
            if campo in cambios and (cambios[campo] is None or cambios[campo] == ""):
                _error(status.HTTP_400_BAD_REQUEST, f"El campo «{campo}» no puede quedar vacío.")

        self._verificar_unicos(
            cambios.get("numero_documento"),
            cambios.get("correo_personal"),
            cambios.get("correo_sena"),
            excluir_id=id_usuario,
        )

        nueva_clave = cambios.pop("contrasena", None)
        principal = cambios.pop("es_coordinador_principal", None)

        for campo in _EDITABLES:
            if campo in cambios:
                setattr(u, campo, cambios[campo])

        if nueva_clave:
            u.contrasena = hash_password(nueva_clave)
            u.debe_cambiar_contrasena = True  # restablecida por un principal: es temporal
            u.intentos_fallidos = 0  # por si estaba bloqueado por intentos fallidos
            u.bloqueado_hasta = None

        if principal is not None and principal != bool(u.es_coordinador_principal):
            if principal:
                if (u.estado or "").strip().lower() != "activo":
                    _error(status.HTTP_400_BAD_REQUEST, "Reactiva a este coordinador antes de darle el permiso.")
                self._verificar_cupo_principal()
            u.es_coordinador_principal = principal

        self.db.commit()
        self.db.refresh(u)
        return u

    def cambiar_estado(self, id_usuario: int, estado: str, actor: Usuario) -> Usuario:
        self._no_es_uno_mismo(id_usuario, actor)
        u = self._coordinador_o_404(id_usuario)
        if estado != "activo" and u.es_coordinador_principal:
            _error(status.HTTP_409_CONFLICT, MSG_PRINCIPAL_PROTEGIDO)  # regla 4
        u.estado = estado
        if estado != "activo":
            u.es_coordinador_principal = False  # red de seguridad (ya no debería aplicar)
        self.db.commit()
        self.db.refresh(u)
        return u
