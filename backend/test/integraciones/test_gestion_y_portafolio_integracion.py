import uuid
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

import models  # noqa: F401
from core.security import create_access_token, hash_password
from main import app
from datetime import date
from models.rol import Rol
from models.usuario import Usuario


def _crear_usuario_con_rol(db: Session, nombre_rol: str, prefijo: str) -> tuple[Usuario, str]:
    rol = db.query(Rol).filter(Rol.nombre_rol.ilike(nombre_rol)).first()
    sufijo = uuid.uuid4().hex[:8]
    doc = f"{prefijo}{sufijo[:6]}"
    usuario = Usuario(
        nombre=f"User{prefijo}",
        apellido="Prueba",
        tipo_documento="CC",
        numero_documento=doc,
        fecha_nacimiento=date(2000, 1, 15),
        telefono="3000000000",
        correo_personal=f"{prefijo}_{sufijo}@correo.com",
        correo_sena=f"{prefijo}_{sufijo}@soy.sena.edu.co",
        contrasena=hash_password("Password@2026"),
        estado="ACTIVO",
        id_rol=rol.id_rol,
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    token = create_access_token(data={"sub": usuario.numero_documento})
    return usuario, token


def test_coordinador_puede_crear_y_listar_sede(client: TestClient, db_session: Session):
    _, token_coord = _crear_usuario_con_rol(db_session, "coordinador", "81")
    headers = {"Authorization": f"Bearer {token_coord}"}

    payload_sede = {
        "nombre": "Sede Calle 52 Prueba",
        "direccion": "Calle 52 # 13-65",
        "telefono": "6015461500",
    }
    resp_crear = client.post("/api/sedes/", json=payload_sede, headers=headers)
    assert resp_crear.status_code in (200, 201), resp_crear.text
    creada = resp_crear.json()
    assert creada["nombre"] == "Sede Calle 52 Prueba"

    resp_listar = client.get("/api/sedes/", headers=headers)
    assert resp_listar.status_code == 200, resp_listar.text
    assert any(s["nombre"] == "Sede Calle 52 Prueba" for s in resp_listar.json())


def test_aprendiz_consulta_carpetas_y_recibe_404_en_categoria_invalida(client: TestClient, db_session: Session):
    _, token_apr = _crear_usuario_con_rol(db_session, "aprendiz", "82")
    headers = {"Authorization": f"Bearer {token_apr}"}

    resp_ok = client.get("/api/portafolio/carpetas", headers=headers)
    assert resp_ok.status_code == 200, resp_ok.text
    assert isinstance(resp_ok.json(), list)

    resp_404 = client.get("/api/portafolio/carpetas/categoria_inexistente/subcarpetas", headers=headers)
    assert resp_404.status_code == 404