import io
import uuid
from datetime import datetime
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

import models  # noqa: F401
from core.security import create_access_token, hash_password
from models.rol import Rol
from models.usuario import Usuario


def _crear_usuario_archivos(db: Session, rol_nombre: str, prefijo: str) -> tuple[Usuario, str]:
    rol = db.query(Rol).filter(Rol.nombre_rol.ilike(rol_nombre)).first()
    sufijo = uuid.uuid4().hex[:8]
    doc = f"{prefijo}{sufijo[:6]}"
    usuario = Usuario(
        nombre=f"Mat{prefijo}",
        apellido="Victoria",
        tipo_documento="CC",
        numero_documento=doc,
        fecha_nacimiento=datetime(2002, 2, 14).date(),
        telefono="3117778899",
        correo_personal=f"mat_{prefijo}_{sufijo}@gmail.com",
        correo_sena=f"mat_{prefijo}_{sufijo}@soy.sena.edu.co",
        contrasena=hash_password("Password@2026"),
        estado="ACTIVO",
        id_rol=rol.id_rol,
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    token = create_access_token(data={"sub": usuario.numero_documento})
    return usuario, token


def test_materiales_requiere_token_y_responde_autenticado(
    client: TestClient, db_session: Session
):
    _, token_inst = _crear_usuario_archivos(db_session, "instructor", "21")
    headers = {"Authorization": f"Bearer {token_inst}"}

    assert client.get("/api/materiales/").status_code in (401, 403)

    resp_mat = client.get("/api/materiales/", headers=headers)
    assert resp_mat.status_code in (200, 404), resp_mat.text


def test_portafolio_rechaza_archivo_ejecutable_no_permitido(
    client: TestClient, db_session: Session
):
    _, token_apr = _crear_usuario_archivos(db_session, "aprendiz", "22")
    headers = {"Authorization": f"Bearer {token_apr}"}

    # Obtenemos la primera carpeta válida del aprendiz
    resp_carpetas = client.get("/api/portafolio/carpetas", headers=headers)
    assert resp_carpetas.status_code == 200
    carpetas = resp_carpetas.json()
    categoria = carpetas[0]["categoria"] if carpetas else "1-plan-de-trabajo"

    # Intentamos subir un .exe simulado en memoria: debe rechazarse antes de guardar en disco
    archivo_falso = {"archivo": ("virus.exe", io.BytesIO(b"MZ_FAKE_EXE"), "application/x-msdownload")}
    resp_subida = client.post(
        f"/api/portafolio/carpetas/{categoria}/subcarpetas/trimestre-1/archivos",
        files=archivo_falso,
        headers=headers,
    )
    assert resp_subida.status_code in (400, 404, 422), resp_subida.text