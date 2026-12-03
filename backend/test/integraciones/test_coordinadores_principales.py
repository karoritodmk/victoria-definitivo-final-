"""
Pruebas de la gestión de coordinadores y del permiso «coordinador principal».

Cubren: control de acceso por rol (RBAC), reglas de negocio (máximo 2
principales, nadie se modifica a sí mismo, un principal está protegido: para desactivarlo se le quita antes el permiso),
validaciones de datos y que los endpoints ya existentes (/api/usuarios) no
sean una puerta trasera para saltarse la restricción.
"""
from conftest import CLAVE, datos_coordinador

from services.auth_service import AuthService
from fastapi import HTTPException

BASE = "/api/coordinador/coordinadores"


# ------------------------------------------------------------------
# Control de acceso (RBAC)
# ------------------------------------------------------------------
def test_sin_token_responde_401(mundo):
    assert mundo.client.get(BASE).status_code == 401


def test_coordinador_normal_recibe_403_en_todos_los_endpoints(mundo):
    h = mundo.auth(mundo.beto)
    assert mundo.client.get(BASE, headers=h).status_code == 403
    assert mundo.client.post(BASE, json=datos_coordinador(), headers=h).status_code == 403
    assert mundo.client.put(f"{BASE}/{mundo.ana.id_usuario}", json={"nombre": "X"}, headers=h).status_code == 403
    assert mundo.client.put(f"{BASE}/{mundo.ana.id_usuario}/estado", json={"estado": "inactivo"}, headers=h).status_code == 403


def test_instructor_y_aprendiz_reciben_403(mundo):
    for u in (mundo.ines, mundo.luis):
        assert mundo.client.get(BASE, headers=mundo.auth(u)).status_code == 403


def test_principal_lista_coordinadores_y_cupo(mundo):
    r = mundo.client.get(BASE, headers=mundo.auth(mundo.ana))
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["maximo_principales"] == 2
    assert cuerpo["total_principales"] == 1
    documentos = {c["numero_documento"] for c in cuerpo["coordinadores"]}
    assert documentos == {"1000000001", "1000000002"}  # solo coordinadores: ni el instructor ni el aprendiz
    assert "contrasena" not in r.text  # nunca se devuelve la contraseña ni su hash


# ------------------------------------------------------------------
# Crear
# ------------------------------------------------------------------
def test_principal_crea_coordinador_normal_y_este_puede_iniciar_sesion(mundo):
    r = mundo.client.post(BASE, json=datos_coordinador(), headers=mundo.auth(mundo.ana))
    assert r.status_code == 201
    assert r.json()["es_coordinador_principal"] is False
    assert r.json()["estado"] == "activo"
    # El «usuario» es el número de documento y la contraseña se guardó cifrada:
    assert AuthService(mundo.db).autenticar_usuario("2000000001", CLAVE)
    assert AuthService(mundo.db).autenticar_usuario("2000000001", "otra-clave") is False


def test_contrasena_debil_responde_422(mundo):
    r = mundo.client.post(BASE, json=datos_coordinador(contrasena="abc12345"), headers=mundo.auth(mundo.ana))
    assert r.status_code == 422


def test_documento_o_correo_duplicado_responde_400(mundo):
    h = mundo.auth(mundo.ana)
    assert mundo.client.post(BASE, json=datos_coordinador("2000000001"), headers=h).status_code == 201
    repetido_doc = mundo.client.post(BASE, json=datos_coordinador("2000000001", correo_personal="otro@correo.com", correo_sena="otro@sena.edu.co"), headers=h)
    assert repetido_doc.status_code == 400 and "documento" in repetido_doc.json()["detail"]
    repetido_correo = mundo.client.post(BASE, json=datos_coordinador("2000000009", correo_sena="2000000001@sena.edu.co"), headers=h)
    assert repetido_correo.status_code == 400 and "correo SENA" in repetido_correo.json()["detail"]


def test_scripting_en_los_textos_responde_422(mundo):
    r = mundo.client.post(BASE, json=datos_coordinador(nombre="<script>alert(1)</script>"), headers=mundo.auth(mundo.ana))
    assert r.status_code == 422


def test_no_acepta_elegir_el_rol(mundo):
    """El rol siempre es coordinador: aunque el cliente mande id_rol, se ignora."""
    r = mundo.client.post(BASE, json=datos_coordinador(id_rol=mundo.roles["aprendiz"].id_rol), headers=mundo.auth(mundo.ana))
    assert r.status_code == 201
    creado = mundo.db.query(type(mundo.ana)).filter_by(numero_documento="2000000001").one()
    assert creado.id_rol == mundo.roles["coordinador"].id_rol


# ------------------------------------------------------------------
# Máximo 2 principales
# ------------------------------------------------------------------
def test_maximo_de_dos_principales(mundo):
    h = mundo.auth(mundo.ana)
    segundo = mundo.client.post(BASE, json=datos_coordinador("2000000001", es_coordinador_principal=True), headers=h)
    assert segundo.status_code == 201  # Ana + este = 2
    tercero = mundo.client.post(BASE, json=datos_coordinador("2000000002", es_coordinador_principal=True), headers=h)
    assert tercero.status_code == 409
    # Tampoco se puede subir a un coordinador normal (Beto) por la vía de editar:
    promover = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"es_coordinador_principal": True}, headers=h)
    assert promover.status_code == 409


def test_quitar_el_permiso_libera_el_cupo(mundo):
    h = mundo.auth(mundo.ana)
    nuevo = mundo.client.post(BASE, json=datos_coordinador("2000000001", es_coordinador_principal=True), headers=h).json()
    quitar = mundo.client.put(f"{BASE}/{nuevo['id_usuario']}", json={"es_coordinador_principal": False}, headers=h)
    assert quitar.status_code == 200 and quitar.json()["es_coordinador_principal"] is False
    promover = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"es_coordinador_principal": True}, headers=h)
    assert promover.status_code == 200 and promover.json()["es_coordinador_principal"] is True


def test_el_nuevo_principal_ya_puede_gestionar_coordinadores(mundo):
    h_ana = mundo.auth(mundo.ana)
    mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"es_coordinador_principal": True}, headers=h_ana)
    assert mundo.client.get(BASE, headers=mundo.auth(mundo.beto)).status_code == 200


# ------------------------------------------------------------------
# Nadie se modifica a sí mismo (así nunca se queda el sistema sin principal)
# ------------------------------------------------------------------
def test_un_principal_no_puede_modificarse_a_si_mismo(mundo):
    h = mundo.auth(mundo.ana)
    yo = mundo.ana.id_usuario
    assert mundo.client.put(f"{BASE}/{yo}", json={"es_coordinador_principal": False}, headers=h).status_code == 400
    assert mundo.client.put(f"{BASE}/{yo}", json={"nombre": "Otra"}, headers=h).status_code == 400
    assert mundo.client.put(f"{BASE}/{yo}/estado", json={"estado": "inactivo"}, headers=h).status_code == 400
    mundo.db.refresh(mundo.ana)
    assert mundo.ana.es_coordinador_principal is True and mundo.ana.estado == "activo"


# ------------------------------------------------------------------
# Editar, restablecer contraseña y desactivar
# ------------------------------------------------------------------
def test_principal_edita_datos_y_restablece_la_contrasena(mundo):
    h = mundo.auth(mundo.ana)
    r = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"telefono": "3109998877", "contrasena": "Nueva#Clave9"}, headers=h)
    assert r.status_code == 200 and r.json()["telefono"] == "3109998877"
    assert AuthService(mundo.db).autenticar_usuario("1000000002", "Nueva#Clave9")
    assert AuthService(mundo.db).autenticar_usuario("1000000002", CLAVE) is False


def test_editar_no_permite_vaciar_campos_obligatorios_ni_duplicar(mundo):
    h = mundo.auth(mundo.ana)
    vacio = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"nombre": ""}, headers=h)
    assert vacio.status_code == 400
    duplicado = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"numero_documento": "1000000001"}, headers=h)
    assert duplicado.status_code == 400


def test_editar_un_instructor_por_este_endpoint_responde_404(mundo):
    r = mundo.client.put(f"{BASE}/{mundo.ines.id_usuario}", json={"nombre": "X"}, headers=mundo.auth(mundo.ana))
    assert r.status_code == 404


def test_un_principal_no_se_puede_desactivar(mundo):
    h = mundo.auth(mundo.ana)
    mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"es_coordinador_principal": True}, headers=h)
    r = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}/estado", json={"estado": "inactivo"}, headers=h)
    assert r.status_code == 409
    mundo.db.refresh(mundo.beto)
    assert mundo.beto.estado == "activo" and mundo.beto.es_coordinador_principal is True


def test_quitar_el_permiso_y_luego_desactivar_bloquea_el_acceso(mundo):
    h = mundo.auth(mundo.ana)
    mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"es_coordinador_principal": True}, headers=h)
    mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"es_coordinador_principal": False}, headers=h)
    r = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}/estado", json={"estado": "inactivo"}, headers=h)
    assert r.status_code == 200
    assert r.json()["estado"] == "inactivo" and r.json()["es_coordinador_principal"] is False
    # Su token ya no sirve en la siguiente petición:
    assert mundo.client.get(BASE, headers=mundo.auth(mundo.beto)).status_code == 403
    # Y tampoco puede iniciar sesión (la contraseña es correcta, pero la cuenta está inactiva):
    try:
        AuthService(mundo.db).autenticar_usuario("1000000002", CLAVE)
        assert False, "debió rechazar la cuenta inactiva"
    except HTTPException as e:
        assert e.status_code == 403 and "inactiva" in e.detail


def test_reactivar_vuelve_como_coordinador_normal(mundo):
    h = mundo.auth(mundo.ana)
    mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}/estado", json={"estado": "inactivo"}, headers=h)
    r = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}/estado", json={"estado": "activo"}, headers=h)
    assert r.status_code == 200 and r.json()["estado"] == "activo" and r.json()["es_coordinador_principal"] is False
    assert mundo.client.get(BASE, headers=mundo.auth(mundo.beto)).status_code == 403  # normal, no principal


def test_no_se_da_el_permiso_a_un_coordinador_inactivo(mundo):
    h = mundo.auth(mundo.ana)
    mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}/estado", json={"estado": "inactivo"}, headers=h)
    r = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"es_coordinador_principal": True}, headers=h)
    assert r.status_code == 400


def test_estado_invalido_responde_422(mundo):
    r = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}/estado", json={"estado": "borrado"}, headers=mundo.auth(mundo.ana))
    assert r.status_code == 422


# ------------------------------------------------------------------
# Los endpoints que YA existían no pueden ser una puerta trasera
# ------------------------------------------------------------------
def _cuerpo_usuario(mundo, rol, doc="3000000001", **extra):
    cuerpo = {
        "nombre": "Nuevo", "apellido": "Usuario", "id_rol": mundo.roles[rol].id_rol,
        "fecha_nacimiento": "1995-01-01", "numero_documento": doc, "tipo_documento": "CC",
        "correo_personal": f"{doc}.p@correo.com", "correo_sena": f"{doc}@sena.edu.co",
        "contrasena": CLAVE,
    }
    cuerpo.update(extra)
    return cuerpo


def test_coordinador_normal_no_puede_crear_coordinadores_por_api_usuarios(mundo):
    r = mundo.client.post("/api/usuarios/", json=_cuerpo_usuario(mundo, "coordinador"), headers=mundo.auth(mundo.beto))
    assert r.status_code == 403


def test_coordinador_normal_sigue_creando_instructores_y_aprendices(mundo):
    h = mundo.auth(mundo.beto)
    assert mundo.client.post("/api/usuarios/", json=_cuerpo_usuario(mundo, "instructor", "3000000001"), headers=h).status_code == 201
    assert mundo.client.post("/api/usuarios/", json=_cuerpo_usuario(mundo, "aprendiz", "3000000002"), headers=h).status_code == 201


def test_principal_puede_crear_coordinador_por_api_usuarios(mundo):
    r = mundo.client.post("/api/usuarios/", json=_cuerpo_usuario(mundo, "coordinador"), headers=mundo.auth(mundo.ana))
    assert r.status_code == 201


def test_api_usuarios_no_deja_fabricar_principales(mundo):
    """Aunque el cliente mande es_coordinador_principal, el schema lo ignora."""
    r = mundo.client.post(
        "/api/usuarios/",
        json=_cuerpo_usuario(mundo, "coordinador", es_coordinador_principal=True),
        headers=mundo.auth(mundo.ana),
    )
    assert r.status_code == 201
    assert r.json()["es_coordinador_principal"] is False


def test_coordinador_normal_no_edita_ni_desactiva_a_otro_coordinador(mundo):
    h = mundo.auth(mundo.beto)
    ana = mundo.ana.id_usuario
    assert mundo.client.put(f"/api/usuarios/{ana}", json={"telefono": "3000000000"}, headers=h).status_code == 403
    assert mundo.client.put(f"/api/usuarios/{ana}", json={"estado": "inactivo"}, headers=h).status_code == 403
    mundo.db.refresh(mundo.ana)
    assert mundo.ana.estado == "activo"


def test_un_principal_tampoco_se_desactiva_por_api_usuarios(mundo):
    h = mundo.auth(mundo.ana)
    mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"es_coordinador_principal": True}, headers=h)
    r = mundo.client.put(f"/api/usuarios/{mundo.beto.id_usuario}", json={"estado": "inactivo"}, headers=h)
    assert r.status_code == 409
    mundo.db.refresh(mundo.beto)
    assert mundo.beto.estado == "activo" and mundo.beto.es_coordinador_principal is True


def test_un_coordinador_normal_si_se_desactiva_por_api_usuarios(mundo):
    r = mundo.client.put(f"/api/usuarios/{mundo.beto.id_usuario}", json={"estado": "inactivo"}, headers=mundo.auth(mundo.ana))
    assert r.status_code == 200
    mundo.db.refresh(mundo.beto)
    assert mundo.beto.estado == "inactivo"


def test_un_coordinador_edita_sus_datos_pero_no_se_desactiva(mundo):
    h = mundo.auth(mundo.beto)
    r = mundo.client.put(f"/api/usuarios/{mundo.beto.id_usuario}", json={"telefono": "3111111111", "estado": "inactivo"}, headers=h)
    assert r.status_code == 200
    mundo.db.refresh(mundo.beto)
    assert mundo.beto.telefono == "3111111111" and mundo.beto.estado == "activo"


def test_un_coordinador_no_puede_borrar_coordinadores(mundo):
    for actor in (mundo.beto, mundo.ana):
        r = mundo.client.delete(f"/api/usuarios/{mundo.ana.id_usuario if actor is mundo.beto else mundo.beto.id_usuario}", headers=mundo.auth(actor))
        assert r.status_code == 403


def test_la_respuesta_de_usuarios_expone_el_permiso(mundo):
    """El frontend lo lee de /me (UsuarioResponse) para mostrar u ocultar la sección."""
    r = mundo.client.get("/api/usuarios/", headers=mundo.auth(mundo.ana))
    por_doc = {u["numero_documento"]: u for u in r.json()}
    assert por_doc["1000000001"]["es_coordinador_principal"] is True
    assert por_doc["1000000002"]["es_coordinador_principal"] is False


# ------------------------------------------------------------------
# Contraseña temporal: la cuenta nueva (o con clave restablecida) debe cambiarla
# ------------------------------------------------------------------
def test_un_coordinador_nuevo_debe_cambiar_su_contrasena_temporal(mundo):
    r = mundo.client.post(BASE, json=datos_coordinador("2000000010"), headers=mundo.auth(mundo.ana))
    assert r.status_code == 201
    nuevo = mundo.db.query(type(mundo.ana)).filter_by(numero_documento="2000000010").one()
    assert nuevo.debe_cambiar_contrasena is True
    # Y la bandera llega al frontend por la respuesta de usuarios:
    por_doc = {u["numero_documento"]: u for u in mundo.client.get("/api/usuarios/", headers=mundo.auth(mundo.ana)).json()}
    assert por_doc["2000000010"]["debe_cambiar_contrasena"] is True
    assert por_doc["1000000001"]["debe_cambiar_contrasena"] is False


def test_restablecer_la_contrasena_vuelve_a_marcarla_como_temporal(mundo):
    h = mundo.auth(mundo.ana)
    mundo.beto.debe_cambiar_contrasena = False
    mundo.db.commit()
    r = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"contrasena": "Otra#Clave9"}, headers=h)
    assert r.status_code == 200
    mundo.db.refresh(mundo.beto)
    assert mundo.beto.debe_cambiar_contrasena is True


def test_editar_datos_sin_tocar_la_contrasena_no_marca_clave_temporal(mundo):
    mundo.beto.debe_cambiar_contrasena = False
    mundo.db.commit()
    r = mundo.client.put(f"{BASE}/{mundo.beto.id_usuario}", json={"telefono": "3012223344"}, headers=mundo.auth(mundo.ana))
    assert r.status_code == 200
    mundo.db.refresh(mundo.beto)
    assert mundo.beto.debe_cambiar_contrasena is False
