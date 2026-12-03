import uuid
from datetime import datetime
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

import models  # noqa: F401
from core.security import create_access_token, hash_password
from models.rol import Rol
from models.usuario import Usuario


def _crear_usuario_rol(db: Session, rol_nombre: str, prefijo: str) -> tuple[Usuario, str]:
    rol = db.query(Rol).filter(Rol.nombre_rol.ilike(rol_nombre)).first()
    sufijo = uuid.uuid4().hex[:8]
    doc = f"{prefijo}{sufijo[:6]}"
    usuario = Usuario(
        nombre=f"Inst{prefijo}",
        apellido="Pruebas",
        tipo_documento="CC",
        numero_documento=doc,
        fecha_nacimiento=datetime(1998, 4, 12).date(),
        telefono="3150001122",
        correo_personal=f"n_{prefijo}_{sufijo}@gmail.com",
        correo_sena=f"n_{prefijo}_{sufijo}@soy.sena.edu.co",
        contrasena=hash_password("Password@2026"),
        estado="ACTIVO",
        id_rol=rol.id_rol,
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    token = create_access_token(data={"sub": usuario.numero_documento})
    return usuario, token


def test_notificaciones_requiere_token_y_responde_autenticado(
    client: TestClient, db_session: Session
):
    _, token_apr = _crear_usuario_rol(db_session, "aprendiz", "51")

    resp_sin_token = client.get("/api/notificaciones/")
    assert resp_sin_token.status_code in (401, 403)

    resp_ok = client.get(
        "/api/notificaciones/",
        headers={"Authorization": f"Bearer {token_apr}"},
    )
    assert resp_ok.status_code in (200, 404), resp_ok.text


def test_portafolio_instructor_requiere_token_y_responde_autenticado(
    client: TestClient, db_session: Session
):
    usuario_inst, token_inst = _crear_usuario_rol(db_session, "instructor", "52")

    resp_sin_token = client.get(f"/api/portafolio-instructor/{usuario_inst.id_usuario}")
    assert resp_sin_token.status_code in (401, 403)

    resp_ok = client.get(
        f"/api/portafolio-instructor/{usuario_inst.id_usuario}",
        headers={"Authorization": f"Bearer {token_inst}"},
    )
    assert resp_ok.status_code in (200, 404), resp_ok.text