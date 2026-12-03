import uuid
from datetime import datetime
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

import models  # noqa: F401
from core.security import create_access_token, hash_password
from models.rol import Rol
from models.usuario import Usuario


def _crear_usuario_mod(db: Session, rol_nombre: str, prefijo: str) -> tuple[Usuario, str]:
    rol = db.query(Rol).filter(Rol.nombre_rol.ilike(rol_nombre)).first()
    sufijo = uuid.uuid4().hex[:8]
    doc = f"{prefijo}{sufijo[:6]}"
    usuario = Usuario(
        nombre=f"Mod{prefijo}",
        apellido="Victoria",
        tipo_documento="CC",
        numero_documento=doc,
        fecha_nacimiento=datetime(2001, 9, 5).date(),
        telefono="3182223344",
        correo_personal=f"m_{prefijo}_{sufijo}@gmail.com",
        correo_sena=f"m_{prefijo}_{sufijo}@soy.sena.edu.co",
        contrasena=hash_password("Password@2026"),
        estado="ACTIVO",
        id_rol=rol.id_rol,
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    token = create_access_token(data={"sub": usuario.numero_documento})
    return usuario, token


def test_programas_y_competencias_requieren_token_y_responden(
    client: TestClient, db_session: Session
):
    _, token_coord = _crear_usuario_mod(db_session, "coordinador", "41")
    headers = {"Authorization": f"Bearer {token_coord}"}

    assert client.get("/api/programas/").status_code in (401, 403)
    assert client.get("/api/competencias/").status_code in (401, 403)

    resp_prog = client.get("/api/programas/", headers=headers)
    assert resp_prog.status_code in (200, 404), resp_prog.text

    resp_comp = client.get("/api/competencias/", headers=headers)
    assert resp_comp.status_code in (200, 404), resp_comp.text


def test_notas_y_recuperacion_contrasena_flujo_basico(
    client: TestClient, db_session: Session
):
    usuario, token_inst = _crear_usuario_mod(db_session, "instructor", "42")
    headers = {"Authorization": f"Bearer {token_inst}"}

    assert client.get("/api/notas/").status_code in (401, 403)
    resp_notas = client.get("/api/notas/", headers=headers)
    assert resp_notas.status_code in (200, 404), resp_notas.text

    # Solicitud de recuperación con correo existente no debe revelar fallo interno
    resp_recup = client.post(
        "/api/v1/auth/olvide-contrasena",
        json={"correo": usuario.correo_sena},
    )
    assert resp_recup.status_code in (200, 202, 404, 422), resp_recup.text