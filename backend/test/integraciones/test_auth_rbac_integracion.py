def _payload_registro(doc="1029384756", correo_p="karol.test@gmail.com", correo_s="karol.test@soy.sena.edu.co"):
    return {
        "nombre": "Karol",
        "apellido": "Perez",
        "fecha_nacimiento": "2006-05-15",
        "numero_documento": doc,
        "tipo_documento": "TI",
        "telefono": "3001234567",
        "correo_personal": correo_p,
        "correo_sena": correo_s,
        "contrasena": "Password@2026",
    }


def test_registro_publico_y_login_exitoso(client):
    resp_reg = client.post("/api/v1/auth/register", json=_payload_registro())
    assert resp_reg.status_code == 201, resp_reg.text
    creado = resp_reg.json()
    assert creado["numero_documento"] == "1029384756"

    resp_login = client.post(
        "/api/v1/auth/login",
        data={"username": "1029384756", "password": "Password@2026"},
    )
    assert resp_login.status_code == 200, resp_login.text
    token_data = resp_login.json()
    assert "access_token" in token_data
    assert token_data["token_type"] == "bearer"


def test_registro_duplicado_retorna_400_y_xss_retorna_422(client):
    assert client.post("/api/v1/auth/register", json=_payload_registro()).status_code == 201

    # Documento repetido -> 400
    resp_dup = client.post("/api/v1/auth/register", json=_payload_registro())
    assert resp_dup.status_code == 400

    # Inyección XSS en nombre -> 422
    payload_xss = _payload_registro(doc="9988776655", correo_p="xss@gmail.com", correo_s="xss@soy.sena.edu.co")
    payload_xss["nombre"] = "<script>alert(1)</script>"
    resp_xss = client.post("/api/v1/auth/register", json=payload_xss)
    assert resp_xss.status_code == 422


def test_bloqueo_tras_3_intentos_fallidos_retorna_403(client):
    assert client.post("/api/v1/auth/register", json=_payload_registro()).status_code == 201

    for _ in range(3):
        resp = client.post(
            "/api/v1/auth/login",
            data={"username": "1029384756", "password": "ClaveMala@1"},
        )
        assert resp.status_code in (401, 403)

    # El 4to intento debe bloquear con 403 incluso si pone la clave correcta
    resp_bloqueado = client.post(
        "/api/v1/auth/login",
        data={"username": "1029384756", "password": "Password@2026"},
    )
    assert resp_bloqueado.status_code == 403


def test_rbac_aprendiz_no_puede_acceder_a_rutas_coordinador(client):
    assert client.post("/api/v1/auth/register", json=_payload_registro()).status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        data={"username": "1029384756", "password": "Password@2026"},
    )
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Sin token -> 401
    assert client.get("/api/coordinador/dashboard").status_code == 401

    # Con token de aprendiz en ruta de coordinador -> 403 Forbidden
    resp_forbidden = client.get("/api/coordinador/dashboard", headers=headers)
    assert resp_forbidden.status_code == 403