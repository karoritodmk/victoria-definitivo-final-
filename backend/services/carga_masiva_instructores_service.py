"""Carga masiva de INSTRUCTORES desde un archivo plano (.csv, .tsv, .txt o .xlsx).

Solo la usa un coordinador. Reutiliza el lector de archivos de la carga de
aprendices (carga_masiva_service) y, igual que ella, cada instructor recibe una
contraseña temporal ALEATORIA que se envía a su correo personal.
"""
from typing import Optional

from fastapi import HTTPException, UploadFile
from pydantic import ValidationError
from sqlalchemy.orm import Session

from models.coordinacion import Coordinacion
from models.rol import Rol
from models.usuario import Usuario
from schemas.usuario import UsuarioCreate
from services import credenciales_service, usuario_service
from services.carga_masiva_service import (
    EXTENSIONES_VALIDAS,
    MAX_FILAS,
    TAMANO_MAXIMO_BYTES,
    _filas_de_texto,
    _filas_de_xlsx,
    _mensaje_validacion,
    _normalizar,
    _parsear_fecha,
    _texto,
)

TIPOS_INSTRUCTOR = ("planta", "tecnico", "transversal")

# campo interno -> nombres de columna aceptados (ya normalizados)
ALIAS_COLUMNAS = {
    "nombre": {"nombre", "nombres", "name"},
    "apellido": {"apellido", "apellidos", "lastname"},
    "tipo_documento": {
        "tipo_documento", "tipodocumento", "tipo_de_documento", "tipo_doc", "tipodoc", "tipo",
    },
    "numero_documento": {
        "numero_documento", "numerodocumento", "numero_de_documento", "documento",
        "num_documento", "nro_documento", "n_documento", "identificacion", "cedula",
    },
    "fecha_nacimiento": {
        "fecha_nacimiento", "fechanacimiento", "fecha_de_nacimiento", "fecha_nac", "nacimiento",
    },
    "correo_personal": {
        "correo_personal", "correopersonal", "email_personal", "correo", "email", "e_mail",
    },
    "correo_sena": {
        "correo_sena", "correosena", "correo_institucional", "email_sena", "correo_misena",
    },
    "telefono": {"telefono", "celular", "tel", "movil", "telefono_celular"},
    "tipo_instructor": {
        "tipo_instructor", "tipoinstructor", "tipo_de_instructor", "vinculacion", "tipo_vinculacion",
    },
    "especialidad": {"especialidad", "area", "area_de_formacion", "especialidad_instructor"},
    "coordinacion": {"coordinacion", "coordinacion_academica", "nombre_coordinacion"},
}
OBLIGATORIAS = ("nombre", "numero_documento", "fecha_nacimiento", "correo_personal", "correo_sena")

ETIQUETAS = {
    "nombre": "Nombre",
    "numero_documento": "Número de documento",
    "fecha_nacimiento": "Fecha de nacimiento",
    "correo_personal": "Correo personal",
    "correo_sena": "Correo SENA",
}


def procesar_archivo(
    db: Session,
    archivo: UploadFile,
    id_coordinacion_defecto: Optional[int] = None,
    background_tasks=None,
) -> dict:
    nombre_archivo = (archivo.filename or "").lower()
    if not nombre_archivo.endswith(EXTENSIONES_VALIDAS):
        raise HTTPException(status_code=400, detail="Formato no válido. Sube un archivo .csv, .tsv, .txt o .xlsx.")

    rol_instructor = db.query(Rol).filter(Rol.nombre_rol.ilike("instructor")).first()
    if not rol_instructor:
        raise HTTPException(status_code=500, detail="No existe el rol 'instructor'. Corre seed_roles.py primero.")

    # Coordinaciones por nombre (sin tildes ni mayúsculas) para la columna "coordinacion".
    coordinaciones = db.query(Coordinacion).all()
    por_nombre = {_normalizar(c.nombre_coordinacion): c.id_coordinacion for c in coordinaciones}
    ids_validos = {c.id_coordinacion for c in coordinaciones}
    if id_coordinacion_defecto is not None and id_coordinacion_defecto not in ids_validos:
        raise HTTPException(status_code=404, detail=f"La coordinación {id_coordinacion_defecto} no existe.")

    crudo = archivo.file.read()
    if not crudo:
        raise HTTPException(status_code=400, detail="El archivo está vacío.")
    if len(crudo) > TAMANO_MAXIMO_BYTES:
        raise HTTPException(status_code=400, detail="El archivo pesa más de 5 MB.")

    filas = _filas_de_xlsx(crudo) if nombre_archivo.endswith(".xlsx") else _filas_de_texto(crudo)

    # --- encabezados ---
    indice_encabezado = next((i for i, f in enumerate(filas) if any(_texto(c) for c in f)), None)
    if indice_encabezado is None:
        raise HTTPException(status_code=400, detail="El archivo no tiene datos.")

    columnas: dict[str, int] = {}
    for posicion, celda in enumerate(filas[indice_encabezado]):
        clave = _normalizar(celda)
        for campo, alias in ALIAS_COLUMNAS.items():
            if clave in alias and campo not in columnas:
                columnas[campo] = posicion
    faltan = [ETIQUETAS[c] for c in OBLIGATORIAS if c not in columnas]
    if faltan:
        raise HTTPException(
            status_code=400,
            detail=(
                "Faltan columnas obligatorias en la primera fila: " + ", ".join(faltan) + ". "
                "Columnas esperadas: nombre, apellido, tipo_documento, numero_documento, "
                "fecha_nacimiento, correo_personal, correo_sena, telefono, tipo_instructor, "
                "especialidad, coordinacion."
            ),
        )

    datos_filas = filas[indice_encabezado + 1:]
    if len(datos_filas) > MAX_FILAS:
        raise HTTPException(status_code=400, detail=f"El archivo tiene más de {MAX_FILAS} filas.")

    creados: list[str] = []
    credenciales: list[credenciales_service.Credencial] = []
    errores: list[dict] = []
    vistos_documento: set[str] = set()
    vistos_correo: set[str] = set()
    total = 0

    for desplazamiento, fila in enumerate(datos_filas, start=indice_encabezado + 2):
        if not any(_texto(c) for c in fila):
            continue  # fila en blanco
        total += 1
        try:
            def valor(campo: str) -> str:
                i = columnas.get(campo)
                return _texto(fila[i]) if i is not None and i < len(fila) else ""

            documento = valor("numero_documento")
            correo_personal = valor("correo_personal")
            correo_sena = valor("correo_sena")

            if not valor("nombre"):
                raise ValueError("El nombre es obligatorio")
            if not documento:
                raise ValueError("El número de documento es obligatorio")
            if documento in vistos_documento:
                raise ValueError(f"El documento {documento} está repetido en el archivo")
            if correo_personal.lower() in vistos_correo or correo_sena.lower() in vistos_correo:
                raise ValueError("Un correo está repetido en el archivo")

            nacimiento = _parsear_fecha(valor("fecha_nacimiento")) if valor("fecha_nacimiento") else None
            if nacimiento is None:
                raise ValueError("Fecha de nacimiento es obligatoria")

            # Tipo de instructor: vacío = planta (igual que el formulario "Añadir Instructor").
            tipo = _normalizar(valor("tipo_instructor")) or "planta"
            if tipo not in TIPOS_INSTRUCTOR:
                raise ValueError(
                    f"Tipo de instructor «{valor('tipo_instructor')}» no válido (usa: planta, tecnico o transversal)"
                )

            # Coordinación: la de la columna (por nombre) manda sobre la elegida en el formulario.
            id_coordinacion = id_coordinacion_defecto
            nombre_coord = valor("coordinacion")
            if nombre_coord:
                id_coordinacion = por_nombre.get(_normalizar(nombre_coord))
                if id_coordinacion is None:
                    raise ValueError(f"La coordinación «{nombre_coord}» no existe")

            clave = credenciales_service.generar_contrasena_temporal()
            nuevo = UsuarioCreate(
                nombre=valor("nombre"),
                apellido=valor("apellido") or None,
                id_rol=rol_instructor.id_rol,
                estado="activo",
                fecha_nacimiento=nacimiento,
                numero_documento=documento,
                tipo_documento=valor("tipo_documento") or "CC",
                telefono=valor("telefono") or None,
                correo_personal=correo_personal,
                correo_sena=correo_sena,
                id_coordinacion=id_coordinacion,
                tipo_instructor=tipo,
                especialidad=valor("especialidad") or None,
                contrasena=clave,
            )

            ya_existe = (
                db.query(Usuario)
                .filter(
                    (Usuario.numero_documento == nuevo.numero_documento)
                    | (Usuario.correo_personal == str(nuevo.correo_personal))
                    | (Usuario.correo_sena == str(nuevo.correo_sena))
                )
                .first()
            )
            if ya_existe:
                if ya_existe.numero_documento == nuevo.numero_documento:
                    raise ValueError(f"Ya existe un usuario con el documento {nuevo.numero_documento}")
                raise ValueError("Ya existe un usuario con ese correo")

            usuario_service.crear_usuario(db, nuevo, temporal=True)
            credenciales.append(
                credenciales_service.Credencial(
                    destinatario=str(nuevo.correo_personal),
                    nombre=nuevo.nombre,
                    documento=documento,
                    contrasena=clave,
                )
            )
            vistos_documento.add(documento)
            vistos_correo.add(correo_personal.lower())
            vistos_correo.add(correo_sena.lower())
            creados.append(documento)
        except ValidationError as e:  # ValidationError hereda de ValueError: va primero
            db.rollback()
            errores.append({"fila": desplazamiento, "error": _mensaje_validacion(e)})
        except ValueError as e:
            db.rollback()
            errores.append({"fila": desplazamiento, "error": str(e)})
        except Exception:
            db.rollback()
            errores.append({"fila": desplazamiento, "error": "No se pudo guardar esta fila."})

    en_cola, mostrar = credenciales_service.entregar(background_tasks, credenciales)
    return {
        "creados": creados,
        "errores": errores,
        "total": total,
        "correos_en_cola": len(credenciales) if en_cola else 0,
        "credenciales": (
            [{"documento": x.documento, "nombre": x.nombre, "contrasena_temporal": x.contrasena} for x in credenciales]
            if mostrar
            else []
        ),
    }