"""
Configuración común de las pruebas del backend de VICTORIA.

Las pruebas NO tocan tu base de datos real (PostgreSQL): cada prueba usa una
base SQLite en memoria, creada desde los mismos modelos, y se descarta al
terminar. Para correrlas:

    cd backend
    pip install pytest httpx
    pytest tests/ -v
"""
import os
import sys
from datetime import date
from pathlib import Path

# Para poder importar db/, models/, routes/... desde la carpeta tests/.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# core/security.py exige estas variables al importarse; si tu .env ya las
# define, no se pisan (load_dotenv no sobrescribe las que ya existen).
os.environ.setdefault("SECRET_KEY", "clave-solo-para-pruebas-no-usar-en-produccion")
os.environ.setdefault("ACCESS_TOKEN_EXPIRE_MINUTES", "30")

import pytest  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from db.database import Base, get_db  # noqa: E402
import models  # noqa: E402,F401  (registra TODAS las tablas en Base.metadata)
from core.security import create_access_token, hash_password  # noqa: E402
from models.rol import Rol  # noqa: E402
from models.usuario import Usuario  # noqa: E402
from routes.gestion_coordinadores import router as gestion_router  # noqa: E402
from routes.usuario import router as usuario_router  # noqa: E402

CLAVE = "Clave#2026"  # cumple la política: 8+, mayúscula, minúscula, número y especial


class Mundo:
    """Base de datos de prueba + cliente HTTP + usuarios ya creados."""

    def __init__(self, db, client, roles):
        self.db = db
        self.client = client
        self.roles = roles

    def usuario(self, rol, doc, nombre="Persona", principal=False, estado="activo") -> Usuario:
        u = Usuario(
            nombre=nombre,
            apellido="De Prueba",
            id_rol=self.roles[rol].id_rol,
            fecha_nacimiento=date(1990, 1, 1),
            numero_documento=doc,
            tipo_documento="CC",
            correo_personal=f"{doc}.personal@correo.com",
            correo_sena=f"{doc}@sena.edu.co",
            contrasena=hash_password(CLAVE),
            estado=estado,
            es_coordinador_principal=principal,
        )
        self.db.add(u)
        self.db.commit()
        self.db.refresh(u)
        return u

    @staticmethod
    def auth(usuario: Usuario) -> dict:
        """Cabecera con un token válido, igual al que entrega el login (sub = documento)."""
        return {"Authorization": f"Bearer {create_access_token({'sub': usuario.numero_documento})}"}


@pytest.fixture()
def mundo():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine, autoflush=False)()

    app = FastAPI()
    app.include_router(usuario_router, prefix="/api/usuarios")
    app.include_router(gestion_router, prefix="/api/coordinador")

    def _get_db():
        yield db

    app.dependency_overrides[get_db] = _get_db

    roles = {}
    for nombre in ("coordinador", "instructor", "aprendiz"):
        rol = Rol(nombre_rol=nombre)
        db.add(rol)
        roles[nombre] = rol
    db.commit()

    m = Mundo(db, TestClient(app), roles)
    # Usuarios base que usan casi todas las pruebas:
    m.ana = m.usuario("coordinador", "1000000001", "Ana", principal=True)  # coordinadora principal
    m.beto = m.usuario("coordinador", "1000000002", "Beto")  # coordinador normal
    m.ines = m.usuario("instructor", "1000000003", "Ines")
    m.luis = m.usuario("aprendiz", "1000000004", "Luis")
    yield m
    db.close()
    engine.dispose()


def datos_coordinador(doc="2000000001", **extra) -> dict:
    """Cuerpo válido para POST /api/coordinador/coordinadores."""
    cuerpo = {
        "nombre": "Carla",
        "apellido": "Nueva",
        "tipo_documento": "CC",
        "numero_documento": doc,
        "fecha_nacimiento": "1988-05-20",
        "correo_personal": f"{doc}.p@correo.com",
        "correo_sena": f"{doc}@sena.edu.co",
        "telefono": "3001234567",
        "contrasena": CLAVE,
    }
    cuerpo.update(extra)
    return cuerpo
