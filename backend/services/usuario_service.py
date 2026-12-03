from sqlalchemy.orm import Session
from models import usuario as models
from schemas import usuario as schemas
from core.security import hash_password

# La gestión de Roles vive aparte, en services/rol_service.py (clase
# RolService), que es la que usa routes/rol.py. No se duplica aquí.


def obtener_usuarios(db: Session):
    return db.query(models.Usuario).all()


def crear_usuario(db: Session, usuario: schemas.UsuarioCreate, temporal: bool = False):
    """Crea la cuenta. Con temporal=True la contraseña se considera TEMPORAL
    (la eligió el sistema, no la persona): la cuenta queda con
    debe_cambiar_contrasena = True y la app obliga a cambiarla al primer ingreso."""
    datos = usuario.model_dump()
    clave = datos.pop("contrasena", None)
    if not clave:
        raise ValueError("La contraseña es obligatoria.")
    datos["contrasena"] = hash_password(clave)
    if temporal:
        datos["debe_cambiar_contrasena"] = True
    db_usuario = models.Usuario(**datos)
    db.add(db_usuario)
    db.commit()
    db.refresh(db_usuario)
    return db_usuario


def eliminar_usuario(db: Session, id_usuario: int):
    """Busca un usuario por su ID y lo elimina."""
    db_usuario = db.query(models.Usuario).filter(models.Usuario.id_usuario == id_usuario).first()
    if db_usuario:
        # Nota.id_usuario no tiene ON DELETE: sin borrar antes sus notas
        # personales, Postgres rechaza el borrado del usuario.
        from models.nota import Nota
        db.query(Nota).filter(Nota.id_usuario == id_usuario).delete(synchronize_session=False)
        db.delete(db_usuario)
        db.commit()
        return True
    return False


def actualizar_usuario(db: Session, id_usuario: int, datos_actualizados: dict):
    """Actualiza solo los campos presentes en 'datos_actualizados'. La ruta
    (routes/usuario.py) ya quitó los campos sensibles (como "estado")
    cuando quien edita no es coordinador, ANTES de llegar aquí."""
    db_usuario = db.query(models.Usuario).filter(models.Usuario.id_usuario == id_usuario).first()
    if db_usuario:
        for key, value in datos_actualizados.items():
            setattr(db_usuario, key, value)
        db.commit()
        db.refresh(db_usuario)
    return db_usuario
