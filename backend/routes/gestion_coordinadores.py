"""
Gestión de coordinadores: crear, editar y desactivar cuentas de coordinador.

TODOS los endpoints exigen require_coordinador_principal: es un coordinador
con el permiso extra `es_coordinador_principal` (máximo 2). Un coordinador
normal recibe 403 aquí, igual que un instructor o un aprendiz.

Se registra en main.py con el prefijo /api/coordinador, así que las rutas
finales son /api/coordinador/coordinadores...
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.security import require_coordinador_principal
from db.database import get_db
from models.usuario import Usuario
from schemas.gestion_coordinadores import (
    CoordinadorCrear,
    CoordinadorEditar,
    CoordinadorEstado,
    CoordinadorItem,
    ListaCoordinadoresResponse,
)
from services.gestion_coordinadores_service import GestionCoordinadoresService

router = APIRouter()

_MSG_INTEGRIDAD = "No se pudo guardar: revisa que la coordinación y la sede elegidas existan."


@router.get("/coordinadores", response_model=ListaCoordinadoresResponse)
def listar_coordinadores(
    db: Session = Depends(get_db),
    principal: Usuario = Depends(require_coordinador_principal),
):
    """Todos los coordinadores (activos e inactivos) y cuántos principales hay."""
    return GestionCoordinadoresService(db).listar()


@router.post("/coordinadores", response_model=CoordinadorItem, status_code=status.HTTP_201_CREATED)
def crear_coordinador(
    datos: CoordinadorCrear,
    db: Session = Depends(get_db),
    principal: Usuario = Depends(require_coordinador_principal),
):
    """Crea una cuenta de coordinador. El «usuario» para entrar es su número de documento."""
    try:
        return GestionCoordinadoresService(db).crear(datos)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail=_MSG_INTEGRIDAD)


@router.put("/coordinadores/{id_usuario}", response_model=CoordinadorItem)
def editar_coordinador(
    id_usuario: int,
    datos: CoordinadorEditar,
    db: Session = Depends(get_db),
    principal: Usuario = Depends(require_coordinador_principal),
):
    """Edita datos, restablece la contraseña y/o cambia el permiso de principal de OTRO coordinador."""
    try:
        return GestionCoordinadoresService(db).editar(id_usuario, datos, principal)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail=_MSG_INTEGRIDAD)


@router.put("/coordinadores/{id_usuario}/estado", response_model=CoordinadorItem)
def cambiar_estado_coordinador(
    id_usuario: int,
    datos: CoordinadorEstado,
    db: Session = Depends(get_db),
    principal: Usuario = Depends(require_coordinador_principal),
):
    """Desactiva (estado «inactivo») o reactiva a otro coordinador. No se borra: es reversible."""
    return GestionCoordinadoresService(db).cambiar_estado(id_usuario, datos.estado, principal)
