"""
Schemas de la gestión de coordinadores (solo coordinadores principales).

La contraseña sigue la misma política que el resto del proyecto
(validar_password_segura) y los textos libres pasan por el escudo anti-XSS
(anti_scripting). A propósito NO hay campo "id_rol": el rol siempre es
"coordinador" y lo pone el servidor, nunca el cliente.
"""
from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

from core.validators import anti_scripting
from schemas.usuario import validar_password_segura

_CAMPOS_TEXTO = ("nombre", "apellido", "tipo_documento", "numero_documento", "telefono")


class CoordinadorCrear(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=100)
    apellido: Optional[str] = Field(None, max_length=100)
    tipo_documento: str = Field(..., min_length=1, max_length=20)
    numero_documento: str = Field(..., min_length=4, max_length=20)  # también es su usuario para entrar
    fecha_nacimiento: date
    correo_personal: EmailStr = Field(..., max_length=100)
    correo_sena: EmailStr = Field(..., max_length=100)
    telefono: Optional[str] = Field(None, max_length=20)
    id_coordinacion: Optional[int] = None
    id_sede: Optional[int] = None
    contrasena: str = Field(..., min_length=8)
    # Permiso extra: puede gestionar a otros coordinadores (máximo 2 en total).
    es_coordinador_principal: bool = False

    @field_validator("contrasena")
    @classmethod
    def _validar_password(cls, valor):
        return validar_password_segura(valor)

    @field_validator(*_CAMPOS_TEXTO)
    @classmethod
    def _bloquear_scripting(cls, valor):
        return anti_scripting(valor)


class CoordinadorEditar(BaseModel):
    """Todo es opcional: solo se cambia lo que llega en la petición."""
    nombre: Optional[str] = Field(None, max_length=100)
    apellido: Optional[str] = Field(None, max_length=100)
    tipo_documento: Optional[str] = Field(None, max_length=20)
    numero_documento: Optional[str] = Field(None, max_length=20)
    fecha_nacimiento: Optional[date] = None
    correo_personal: Optional[EmailStr] = Field(None, max_length=100)
    correo_sena: Optional[EmailStr] = Field(None, max_length=100)
    telefono: Optional[str] = Field(None, max_length=20)
    id_coordinacion: Optional[int] = None
    id_sede: Optional[int] = None
    # Si viene, REEMPLAZA la contraseña (restablecimiento por un principal).
    contrasena: Optional[str] = Field(None, min_length=8)
    es_coordinador_principal: Optional[bool] = None

    @field_validator("contrasena")
    @classmethod
    def _validar_password(cls, valor):
        return validar_password_segura(valor) if valor is not None else valor

    @field_validator(*_CAMPOS_TEXTO)
    @classmethod
    def _bloquear_scripting(cls, valor):
        return anti_scripting(valor)


class CoordinadorEstado(BaseModel):
    estado: str = Field(..., pattern="^(activo|inactivo)$")


class CoordinadorItem(BaseModel):
    id_usuario: int
    nombre: str
    apellido: Optional[str] = None
    tipo_documento: str
    numero_documento: str
    fecha_nacimiento: date
    correo_personal: str
    correo_sena: str
    telefono: Optional[str] = None
    estado: Optional[str] = None
    es_coordinador_principal: bool = False
    id_coordinacion: Optional[int] = None
    id_sede: Optional[int] = None
    fecha_creacion: Optional[datetime] = None

    class Config:
        from_attributes = True


class ListaCoordinadoresResponse(BaseModel):
    maximo_principales: int
    total_principales: int
    coordinadores: List[CoordinadorItem]
