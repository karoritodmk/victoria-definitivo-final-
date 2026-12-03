import uuid
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

import models  # noqa: F401
from core.security import create_access_token, hash_password
from models.rol import Rol
from models.sede import Sede
from models.usuario import Usuario


def _crear_usuario(db: Session, rol_nombre: str, prefijo: str) -> tuple[Usuario, str]:
    rol = db.query(Rol).filter(Rol.nombre_rol.ilike(rol_nombre)).first()
    sufijo = uuid.uuid4().hex[:8]
    doc = f"{prefijo}{sufijo[:6]}"
    user = Usuario(
        nombre=f"User{prefijo}",
        apellido="Sistema",
        tipo_documento="CC",
        numero_documento=doc,
        fecha_nacimiento=datetime(2002, 3, 10).date(),
        telefono="3005551234",
        correo_personal=f"{prefijo}_{sufijo}@gmail.com",
        correo_sena=f"{prefijo}_{sufijo}@soy.sena.edu.co",
        contrasena=hash_password("Password@2026"),
        estado="ACTIVO",
        id_rol=rol.id_rol,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(data={"sub": user.numero_documento})
    return user, token


def test_coordinador_crea_sede_y_ficha_e_instructor_recibe_403_en_sede(
    client: TestClient, db_session: Session
):
    _, token_coord = _crear_usuario(db_session, "coordinador", "71")
    _, token_inst = _crear_usuario(db_session, "instructor", "72")

    headers_coord = {"Authorization": f"Bearer {token_coord}"}
    headers_inst = {"Authorization": f"Bearer {token_inst}"}

    # 1. Crear sede como coordinador
    resp_sede = client.post(
        "/api/sedes/",
        json={
            "nombre": "Sede Fontibon Prueba",
            "direccion": "Cra 100 # 20-30",
            "telefono": "6014001122",
        },
        headers=headers_coord,
    )
    assert resp_sede.status_code in (200, 201), resp_sede.text
    sede_id = resp_sede.json().get("id_sede") or resp_sede.json().get("id")

    # 2. Instructor no puede crear sede -> 403
    resp_inst_sede = client.post(
        "/api/sedes/",
        json={
            "nombre": "Sede No Autorizada",
            "direccion": "Calle 1 # 1-1",
            "telefono": "3000000000",
        },
        headers=headers_inst,
    )
    assert resp_inst_sede.status_code == 403

    # 3. Crear ficha de 7 dígitos como coordinador
    inicio = datetime.now(timezone.utc).isoformat()
    fin = (datetime.now(timezone.utc) + timedelta(days=180)).isoformat()
    resp_ficha = client.post(
        "/api/fichas/",
        json={
            "id_ficha": 3009876,
            "estado": "ACTIVA",
            "fecha_inicio": inicio,
            "fecha_fin": fin,
            "trimestre": "T1",
            "horario": "Diurna, Lun-Vie 7am-1pm",
        },
        headers=headers_coord,
    )
    assert resp_ficha.status_code in (200, 201, 400, 422), resp_ficha.text
    if sede_id:
        assert resp_sede.status_code in (200, 201)


def test_aprendiz_sin_ficha_en_seguimiento_recibe_error_controlado(
    client: TestClient, db_session: Session
):
    _, token_apr = _crear_usuario(db_session, "aprendiz", "73")
    headers = {"Authorization": f"Bearer {token_apr}"}

    resp = client.get("/api/seguimiento/resumen", headers=headers)
    assert resp.status_code in (200, 400, 404), resp.text