"""Contraseñas temporales y envío de credenciales por correo.

Se usa cuando alguien CREA una cuenta de aprendiz o instructor (una por una o
por carga masiva) y cuando un coordinador pide "Reenviar contraseña":

  1. El servidor genera una contraseña ALEATORIA de 12 caracteres (nada de
     "Sena@" + documento, que cualquiera que conozca el documento adivina).
  2. La cuenta queda con debe_cambiar_contrasena = True: en su primer ingreso la
     app obliga a elegir una contraseña propia.
  3. Las credenciales (documento + contraseña temporal) se mandan al correo
     personal de la persona, EN SEGUNDO PLANO, para no hacer esperar la respuesta.
  4. RESPALDO: si el SMTP no está configurado, o si en el .env se pone
     MOSTRAR_CONTRASENA_TEMPORAL=true, la API devuelve además la contraseña al
     que creó la cuenta para que se la entregue en mano.

El correo reutiliza la misma configuración SMTP de la recuperación de contraseña
(SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM_NAME).
"""
import html
import logging
import os
import secrets
import smtplib
from dataclasses import dataclass
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Iterable

from core.config import settings

logger = logging.getLogger(__name__)

TIMEOUT_SMTP_SEGUNDOS = 10

# Sin caracteres que se confunden al leerlos (0/O, 1/l/I).
_MAYUSCULAS = "ABCDEFGHJKLMNPQRSTUVWXYZ"
_MINUSCULAS = "abcdefghijkmnopqrstuvwxyz"
_NUMEROS = "23456789"
_ESPECIALES = "@#$%&*!?"
_TODOS = _MAYUSCULAS + _MINUSCULAS + _NUMEROS + _ESPECIALES


def generar_contrasena_temporal(longitud: int = 12) -> str:
    """Contraseña aleatoria que cumple la política (8+, mayúscula, minúscula,
    número y carácter especial). Usa `secrets`, no `random`."""
    longitud = max(longitud, 8)
    caracteres = [
        secrets.choice(_MAYUSCULAS),
        secrets.choice(_MINUSCULAS),
        secrets.choice(_NUMEROS),
        secrets.choice(_ESPECIALES),
    ]
    caracteres += [secrets.choice(_TODOS) for _ in range(longitud - len(caracteres))]
    secrets.SystemRandom().shuffle(caracteres)
    return "".join(caracteres)


def smtp_configurado() -> bool:
    return all(
        getattr(settings, nombre, None)
        for nombre in ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD")
    )


def debe_mostrar_contrasena() -> bool:
    """¿La API devuelve la contraseña temporal a quien crea la cuenta?
    Sí cuando el SMTP no está listo (respaldo) o si se pidió explícitamente."""
    explicito = os.getenv("MOSTRAR_CONTRASENA_TEMPORAL", "").strip().lower() in (
        "1", "true", "si", "sí", "yes",
    )
    return explicito or not smtp_configurado()


@dataclass
class Credencial:
    destinatario: str  # correo personal
    nombre: str
    documento: str
    contrasena: str  # temporal, en claro: solo vive en memoria hasta enviar el correo


def _armar_mensaje(c: Credencial) -> MIMEMultipart:
    mensaje = MIMEMultipart("alternative")
    mensaje["Subject"] = "Tus credenciales de acceso - VICTORIA"
    mensaje["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_USER}>"
    mensaje["To"] = c.destinatario

    nombre = html.escape(c.nombre)
    documento = html.escape(c.documento)
    clave = html.escape(c.contrasena)

    texto = (
        f"Hola {c.nombre},\n\n"
        "Se creó tu cuenta en VICTORIA.\n"
        f"Usuario (número de documento): {c.documento}\n"
        f"Contraseña temporal: {c.contrasena}\n\n"
        "Por seguridad, la aplicación te pedirá cambiar esta contraseña en tu primer ingreso.\n"
        "Si no esperabas este correo, ignóralo."
    )
    cuerpo = f"""
    <div style="font-family: sans-serif; max-width: 480px; margin: auto;">
      <h2 style="color: #1a3322;">Bienvenido a VICTORIA</h2>
      <p>Hola {nombre}, se creó tu cuenta. Estas son tus credenciales de acceso:</p>
      <p style="margin: 4px 0;">Usuario (número de documento):</p>
      <p style="font-size: 20px; font-weight: bold; color: #1a3322; margin: 0 0 12px;">{documento}</p>
      <p style="margin: 4px 0;">Contraseña temporal:</p>
      <p style="font-size: 24px; font-weight: bold; letter-spacing: 2px; color: #1a3322; margin: 0 0 12px;">{clave}</p>
      <p>Por seguridad, la aplicación te pedirá <b>cambiar esta contraseña</b> en tu primer ingreso.</p>
      <p style="color: #888; font-size: 12px;">Si no esperabas este correo, ignóralo.</p>
    </div>
    """
    mensaje.attach(MIMEText(texto, "plain", "utf-8"))
    mensaje.attach(MIMEText(cuerpo, "html", "utf-8"))
    return mensaje


def enviar_credenciales(credenciales: Iterable[Credencial]) -> None:
    """Envía los correos con UNA sola conexión SMTP (sirve para 1 o para 200).
    Se ejecuta en segundo plano: NUNCA lanza excepciones; si algo falla se deja
    en el log del servidor (sin escribir la contraseña)."""
    lista = list(credenciales)
    if not lista or not smtp_configurado():
        return
    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=TIMEOUT_SMTP_SEGUNDOS) as servidor:
            servidor.starttls()
            servidor.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            for c in lista:
                try:
                    servidor.sendmail(settings.SMTP_USER, c.destinatario, _armar_mensaje(c).as_string())
                except Exception:
                    logger.exception("No se pudo enviar las credenciales a %s (documento %s).", c.destinatario, c.documento)
    except Exception:
        logger.exception(
            "No se pudieron enviar las credenciales. Revisa SMTP_HOST, SMTP_PORT, "
            "SMTP_USER y SMTP_PASSWORD en el .env."
        )


def entregar(background_tasks, credenciales: list[Credencial]) -> tuple[bool, bool]:
    """Pone el envío en cola. Devuelve (correo_en_cola, mostrar_contrasena)."""
    en_cola = bool(credenciales) and smtp_configurado()
    if en_cola:
        if background_tasks is not None:
            background_tasks.add_task(enviar_credenciales, list(credenciales))
        else:
            enviar_credenciales(credenciales)
    return en_cola, debe_mostrar_contrasena()
