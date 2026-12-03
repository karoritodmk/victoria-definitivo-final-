import csv
import io
from datetime import date

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status, UploadFile, File, Form
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from typing import List, Optional

from db.database import get_db
from models.usuario import Usuario
from models.rol import Rol
from schemas.usuario import UsuarioCreate, UsuarioCreadoResponse, UsuarioUpdate, UsuarioResponse
from services import usuario_service as services
from core.security import get_current_active_user, require_coordinador, hash_password
from services.gestion_coordinadores_service import MSG_PRINCIPAL_PROTEGIDO
from services import usuario_service as services, carga_masiva_service, carga_masiva_instructores_service, credenciales_service
from models.asignacion_instructor import AsignacionInstructor
router = APIRouter()


def _es_coordinador(usuario: Usuario) -> bool:
    return (usuario.rol.nombre_rol or "").strip().lower() == "coordinador" if usuario.rol else False


def _exigir_principal(usuario_actual: Usuario, detalle: str) -> None:
    """Gestionar coordinadores (crear / editar / desactivar) es exclusivo de
    los coordinadores principales. Se valida AQUÍ, y no solo en la pantalla,
    porque estos endpoints se pueden llamar directo, sin pasar por la app."""
    if not usuario_actual.es_coordinador_principal:
        raise HTTPException(status_code=403, detail=detalle)


@router.get("/", response_model=List[UsuarioResponse], tags=["Usuarios"])
def listar_usuarios(
    db: Session = Depends(get_db),
    usuario_actual: Usuario = Depends(get_current_active_user),
):
    return services.obtener_usuarios(db)


@router.post("/", response_model=UsuarioCreadoResponse, status_code=status.HTTP_201_CREATED, tags=["Usuarios"])
def guardar_usuario(
    usuario: UsuarioCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    usuario_actual: Usuario = Depends(require_coordinador),
):
    rol_destino = db.query(Rol).filter(Rol.id_rol == usuario.id_rol).first()
    nombre_rol = (rol_destino.nombre_rol or "").strip().lower() if rol_destino else ""

    # Crear una cuenta con rol "coordinador" solo lo puede hacer un
    # coordinador principal.
    if nombre_rol == "coordinador":
        _exigir_principal(usuario_actual, "Solo un coordinador principal puede crear coordinadores.")

    # Aprendices e instructores: la contraseña la genera el SERVIDOR (aleatoria,
    # temporal) y se manda al correo de la persona. Cualquier contraseña que
    # llegue en la petición se ignora a propósito.
    es_temporal = nombre_rol in ("aprendiz", "instructor")
    clave = None
    if es_temporal:
        clave = credenciales_service.generar_contrasena_temporal()
        usuario = usuario.model_copy(update={"contrasena": clave})
    elif not usuario.contrasena:
        raise HTTPException(status_code=400, detail="La contraseña es obligatoria.")

    try:
        creado = services.crear_usuario(db, usuario, temporal=es_temporal)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Error de Integridad: el número de documento o alguno de los correos ya existe, o alguna de las llaves foráneas no es válida.",
        )

    respuesta = UsuarioCreadoResponse.model_validate(creado)
    if es_temporal:
        en_cola, mostrar = credenciales_service.entregar(
            background_tasks,
            [
                credenciales_service.Credencial(
                    destinatario=creado.correo_personal,
                    nombre=creado.nombre,
                    documento=creado.numero_documento,
                    contrasena=clave,
                )
            ],
        )
        respuesta.correo_enviado = en_cola
        respuesta.contrasena_temporal = clave if mostrar else None
    return respuesta


@router.put("/{id_usuario}", response_model=UsuarioResponse, tags=["Usuarios"])
def modificar_usuario(
    id_usuario: int,
    usuario_actualizado: UsuarioUpdate,
    db: Session = Depends(get_db),
    usuario_actual: Usuario = Depends(get_current_active_user),
):
    # Un usuario puede editar su propia información; solo un coordinador
    # puede editar a otros.
    es_coordinador = _es_coordinador(usuario_actual)
    if not es_coordinador and usuario_actual.id_usuario != id_usuario:
        raise HTTPException(status_code=403, detail="No tienes permisos para editar este usuario.")

    objetivo = db.query(Usuario).filter(Usuario.id_usuario == id_usuario).first()
    if not objetivo:
        raise HTTPException(status_code=404, detail="No se encontró el Usuario que deseas modificar")
    es_propio = objetivo.id_usuario == usuario_actual.id_usuario
    objetivo_es_coordinador = _es_coordinador(objetivo)

    # Editar a OTRO coordinador (incluido desactivarlo) es solo de un principal.
    if objetivo_es_coordinador and not es_propio:
        _exigir_principal(usuario_actual, "Solo un coordinador principal puede editar a otros coordinadores.")

    datos_actualizados = usuario_actualizado.model_dump(exclude_unset=True)
    if not es_coordinador or es_propio:
        # Un usuario normal no puede reactivarse/desactivarse a sí mismo, y
        # nadie se desactiva a sí mismo (así nunca nos quedamos sin
        # coordinador principal activo).
        datos_actualizados.pop("estado", None)

    # Un coordinador principal está protegido: no se desactiva por esta vía
    # (misma regla que en gestion_coordinadores_service). Primero se le quita
    # el permiso desde Gestión > Coordinadores.
    nuevo_estado = (datos_actualizados.get("estado") or "").strip().lower()
    if objetivo_es_coordinador and nuevo_estado and nuevo_estado != "activo":
        if objetivo.es_coordinador_principal:
            raise HTTPException(status_code=409, detail=MSG_PRINCIPAL_PROTEGIDO)
        datos_actualizados["es_coordinador_principal"] = False

    db_usuario = services.actualizar_usuario(db, id_usuario, datos_actualizados)
    return db_usuario


@router.delete("/{id_usuario}", tags=["Usuarios"])
def borrar_usuario(
    id_usuario: int,
    db: Session = Depends(get_db),
    usuario_actual: Usuario = Depends(require_coordinador),
):
    objetivo = db.query(Usuario).filter(Usuario.id_usuario == id_usuario).first()
    if not objetivo:
        raise HTTPException(status_code=404, detail="No se encontró el Usuario que deseas eliminar")

    if objetivo.id_usuario == usuario_actual.id_usuario:
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propia cuenta.")

    # Desde estas pantallas solo se eliminan aprendices e instructores. Las
    # cuentas de coordinador no se borran por aquí.
    rol = (objetivo.rol.nombre_rol or "").strip().lower() if objetivo.rol else ""
    if rol not in ("aprendiz", "instructor"):
        raise HTTPException(status_code=403, detail="Solo se pueden eliminar cuentas de aprendices e instructores.")

    try:
        services.eliminar_usuario(db, id_usuario)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="No se puede eliminar: la cuenta todavía tiene información que depende de ella.",
        )
    return {"message": f"Usuario con ID {id_usuario} eliminado correctamente"}


def require_coordinador_o_instructor(
    usuario_actual: Usuario = Depends(get_current_active_user),
) -> Usuario:
    rol = (usuario_actual.rol.nombre_rol or "").strip().lower() if usuario_actual.rol else ""
    if rol not in ("coordinador", "instructor"):
        raise HTTPException(status_code=403, detail="No tienes permisos para cargar aprendices.")
    return usuario_actual


@router.post("/carga-masiva", tags=["Usuarios"])
def cargar_aprendices_desde_archivo(
    background_tasks: BackgroundTasks,
    id_ficha: int = Form(...),
    archivo: UploadFile = File(...),
    db: Session = Depends(get_db),
    usuario_actual: Usuario = Depends(require_coordinador_o_instructor),
):
    """Crea varios aprendices de una ficha desde un archivo .csv, .tsv, .txt o .xlsx.

    Cada aprendiz recibe una contraseña temporal ALEATORIA por correo. El
    coordinador carga en cualquier ficha; el instructor solo en las que tiene
    asignadas."""
    if not _es_coordinador(usuario_actual):
        asignada = (
            db.query(AsignacionInstructor.id_asignacion)
            .filter(
                AsignacionInstructor.id_instructor == usuario_actual.id_usuario,
                AsignacionInstructor.id_ficha == id_ficha,
            )
            .first()
        )
        if not asignada:
            raise HTTPException(status_code=403, detail="Esa ficha no está asignada a tu usuario.")
    return carga_masiva_service.procesar_archivo(db, id_ficha, archivo, background_tasks)


@router.post("/carga-masiva-instructores", tags=["Usuarios"])
def cargar_instructores_desde_archivo(
    background_tasks: BackgroundTasks,
    id_coordinacion: Optional[int] = Form(None),
    archivo: UploadFile = File(...),
    db: Session = Depends(get_db),
    usuario_actual: Usuario = Depends(require_coordinador),
):
    """Crea varios instructores desde un archivo .csv, .tsv, .txt o .xlsx (solo coordinador).

    `id_coordinacion` es la coordinación por defecto; la columna «coordinacion» del
    archivo (por nombre) la reemplaza fila por fila. Cada instructor recibe una
    contraseña temporal ALEATORIA por correo."""
    return carga_masiva_instructores_service.procesar_archivo(db, archivo, id_coordinacion, background_tasks)


@router.post("/{id_usuario}/reenviar-credenciales", tags=["Usuarios"])
def reenviar_credenciales(
    id_usuario: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    usuario_actual: Usuario = Depends(require_coordinador),
):
    """Genera una contraseña temporal NUEVA para un aprendiz o instructor y se la
    manda a su correo. Sirve si el correo no llegó, se perdió o estaba mal escrito
    (corrígelo antes con "Modificar"). La cuenta queda obligada a cambiarla."""
    objetivo = db.query(Usuario).filter(Usuario.id_usuario == id_usuario).first()
    if not objetivo:
        raise HTTPException(status_code=404, detail="No se encontró el usuario.")
    rol = (objetivo.rol.nombre_rol or "").strip().lower() if objetivo.rol else ""
    if rol not in ("aprendiz", "instructor"):
        raise HTTPException(status_code=403, detail="Solo se puede reenviar la contraseña de aprendices e instructores.")

    clave = credenciales_service.generar_contrasena_temporal()
    objetivo.contrasena = hash_password(clave)
    objetivo.debe_cambiar_contrasena = True
    objetivo.intentos_fallidos = 0   # por si la cuenta estaba bloqueada por intentos
    objetivo.bloqueado_hasta = None
    db.commit()

    en_cola, mostrar = credenciales_service.entregar(
        background_tasks,
        [
            credenciales_service.Credencial(
                destinatario=objetivo.correo_personal,
                nombre=objetivo.nombre,
                documento=objetivo.numero_documento,
                contrasena=clave,
            )
        ],
    )
    return {
        "correo_enviado": en_cola,
        "correo": objetivo.correo_personal,
        "contrasena_temporal": clave if mostrar else None,
    }