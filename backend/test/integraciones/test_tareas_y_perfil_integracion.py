import uuid
from datetime import datetime
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

import models  # noqa: F401
from core.security import create_access_token, hash_password
from models.rol import Rol
from models.usuario import Usuario


def _crear_usuario_test(db: Session, rol_nombre: str, prefijo: str) -> tuple[Usuario, str]:
    rol = db.query(Rol).filter(Rol.nombre_rol.ilike(rol_nombre)).first()
    sufijo = uuid.uuid4().hex[:8]
    doc = f"{prefijo}{sufijo[:6]}"
    usuario = Usuario(
        nombre=f"Test{prefijo}",
        apellido="Victoria",
        tipo_documento="CC",
        numero_documento=doc,
        fecha_nacimiento=datetime(2003, 7, 20).date(),
        telefono="3109876543",
        correo_personal=f"p_{prefijo}_{sufijo}@gmail.com",
        correo_sena=f"p_{prefijo}_{sufijo}@soy.sena.edu.co",
        contrasena=hash_password("Password@2026"),
        estado="ACTIVO",
        id_rol=rol.id_rol,
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    token = create_access_token(data={"sub": usuario.numero_documento})
    return usuario, token


def test_perfil_auth_me_con_y_sin_token(client: TestClient, db_session: Session):
    usuario, token = _crear_usuario_test(db_session, "aprendiz", "61")

    resp_sin_token = client.get("/api/v1/auth/me")
    assert resp_sin_token.status_code in (401, 403)

    resp_ok = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_ok.status_code == 200, resp_ok.text
    data = resp_ok.json()
    assert data["numero_documento"] == usuario.numero_documento


def test_tareas_disponibles_requiere_autenticacion_y_responde_con_token(
    client: TestClient, db_session: Session
):
    _, token_apr = _crear_usuario_test(db_session, "aprendiz", "62")

    resp_sin_auth = client.get("/api/portafolio/tareas-disponibles")
    assert resp_sin_auth.status_code in (401, 403)

    resp_auth = client.get(
        "/api/portafolio/tareas-disponibles",
        headers={"Authorization": f"Bearer {token_apr}"},
    )
    assert resp_auth.status_code in (200, 400, 404), resp_auth.text