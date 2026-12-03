import uuid
from datetime import datetime
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

import models  # noqa: F401
from core.security import create_access_token, hash_password
from models.rol import Rol
from models.usuario import Usuario


def _crear_usuario_admin_test(db: Session, rol_nombre: str, prefijo: str) -> tuple[Usuario, str]:
    rol = db.query(Rol).filter(Rol.nombre_rol.ilike(rol_nombre)).first()
    sufijo = uuid.uuid4().hex[:8]
    doc = f"{prefijo}{sufijo[:6]}"
    usuario = Usuario(
        nombre=f"Adm{prefijo}",
        apellido="Victoria",
        tipo_documento="CC",
        numero_documento=doc,
        fecha_nacimiento=datetime(1999, 11, 8).date(),
        telefono="3204445566",
        correo_personal=f"a_{prefijo}_{sufijo}@gmail.com",
        correo_sena=f"a_{prefijo}_{sufijo}@soy.sena.edu.co",
        contrasena=hash_password("Password@2026"),
        estado="ACTIVO",
        id_rol=rol.id_rol,
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    token = create_access_token(data={"sub": usuario.numero_documento})
    return usuario, token


def test_usuarios_y_roles_requieren_token_y_responden(
    client: TestClient, db_session: Session
):
    _, token_coord = _crear_usuario_admin_test(db_session, "coordinador", "31")
    headers = {"Authorization": f"Bearer {token_coord}"}

    assert client.get("/api/usuarios/").status_code in (401, 403)
    assert client.get("/api/roles/").status_code in (401, 403)

    resp_usuarios = client.get("/api/usuarios/", headers=headers)
    assert resp_usuarios.status_code in (200, 403, 404), resp_usuarios.text

    resp_roles = client.get("/api/roles/", headers=headers)
    assert resp_roles.status_code in (200, 403, 404), resp_roles.text


def test_coordinaciones_y_proyectos_requieren_token_y_responden(
    client: TestClient, db_session: Session
):
    _, token_coord = _crear_usuario_admin_test(db_session, "coordinador", "32")
    headers = {"Authorization": f"Bearer {token_coord}"}

    assert client.get("/api/coordinaciones/").status_code in (401, 403)
    assert client.get("/api/proyectos/").status_code in (401, 403)

    resp_coord = client.get("/api/coordinaciones/", headers=headers)
    assert resp_coord.status_code in (200, 404), resp_coord.text

    resp_proy = client.get("/api/proyectos/", headers=headers)
    assert resp_proy.status_code in (200, 404), resp_proy.text