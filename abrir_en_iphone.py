#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Servidor HTTPS local para abrir Piano Paso a Paso en el iPhone / iPad por Wi-Fi.
100% local y gratuito: usa únicamente Python 3 estándar y openssl de macOS.
No envía ningún dato a internet.
"""

import functools
import http.server
import os
from pathlib import Path
import socket
import ssl
import subprocess
import sys

PUERTO_POR_DEFECTO = 8443
CARPETA_PROYECTO = Path(__file__).resolve().parent
CARPETA_CERT = CARPETA_PROYECTO / ".cert_local"
RUTA_CERT = CARPETA_CERT / "cert.pem"
RUTA_KEY = CARPETA_CERT / "key.pem"
RUTA_IP_GUARDADA = CARPETA_CERT / "ip_generada.txt"


def obtener_ip_wifi_mac() -> str:
    """Obtiene la IP local Wi-Fi del Mac sin enviar tráfico externo."""
    for destino in ("192.168.1.1", "10.0.0.1", "8.8.8.8"):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect((destino, 80))
                ip = s.getsockname()[0]
                if ip and not ip.startswith("127."):
                    return ip
        except OSError:
            pass

    for interfaz in ("en0", "en1"):
        try:
            res = subprocess.run(
                ["ipconfig", "getifaddr", interfaz],
                capture_output=True,
                text=True,
                timeout=2,
                check=False,
            )
            ip = res.stdout.strip()
            if res.returncode == 0 and ip and not ip.startswith("127."):
                return ip
        except OSError:
            pass

    return "127.0.0.1"


def asegurar_certificado_local(ip_local: str) -> None:
    """Crea un certificado autofirmado local en .cert_local/ si no existe o si cambió la IP."""
    CARPETA_CERT.mkdir(parents=True, exist_ok=True)

    ip_previa = ""
    if RUTA_IP_GUARDADA.exists():
        try:
            ip_previa = RUTA_IP_GUARDADA.read_text(encoding="utf-8").strip()
        except OSError:
            ip_previa = ""

    if RUTA_CERT.exists() and RUTA_KEY.exists() and ip_previa == ip_local:
        return

    san_entries = ["DNS:localhost", "IP:127.0.0.1"]
    if ip_local != "127.0.0.1":
        san_entries.append(f"IP:{ip_local}")
    san_valor = ",".join(san_entries)

    ruta_cnf = CARPETA_CERT / "openssl_local.cnf"
    contenido_cnf = f"""[req]
distinguished_name = req_distinguished_name
x509_extensions = v3_req
prompt = no

[req_distinguished_name]
CN = Piano Local Casa

[v3_req]
basicConstraints = CA:FALSE
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = {san_valor}
"""
    ruta_cnf.write_text(contenido_cnf, encoding="utf-8")

    comando = [
        "openssl",
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-sha256",
        "-days",
        "365",
        "-keyout",
        str(RUTA_KEY),
        "-out",
        str(RUTA_CERT),
        "-config",
        str(ruta_cnf),
        "-extensions",
        "v3_req",
    ]

    try:
        subprocess.run(comando, check=True, capture_output=True, text=True)
        os.chmod(RUTA_KEY, 0o600)
        RUTA_IP_GUARDADA.write_text(ip_local, encoding="utf-8")
    except FileNotFoundError:
        print("ERROR: No se encontró 'openssl' en el sistema.", file=sys.stderr)
        sys.exit(1)
    except subprocess.CalledProcessError as exc:
        print("ERROR al generar el certificado local con openssl:", file=sys.stderr)
        print(exc.stderr, file=sys.stderr)
        sys.exit(1)


class ManejadorPianoLocal(http.server.SimpleHTTPRequestHandler):
    """Sirve los archivos locales de la carpeta del proyecto sin caché antigua."""

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def log_message(self, fmt: str, *args) -> None:
        sys.stdout.write(f"[Conexión local] {self.address_string()} - {fmt % args}\n")


def iniciar_servidor(puerto: int = PUERTO_POR_DEFECTO) -> None:
    ip_wifi = obtener_ip_wifi_mac()
    asegurar_certificado_local(ip_wifi)

    contexto_ssl = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    contexto_ssl.load_cert_chain(certfile=str(RUTA_CERT), keyfile=str(RUTA_KEY))

    manejador = functools.partial(ManejadorPianoLocal, directory=str(CARPETA_PROYECTO))

    try:
        servidor = http.server.ThreadingHTTPServer(("0.0.0.0", puerto), manejador)
    except OSError as exc:
        print(f"\nNo se pudo abrir el puerto {puerto}: {exc}", file=sys.stderr)
        print("Prueba cerrando otra ventana que esté usando el puerto 8443.", file=sys.stderr)
        sys.exit(1)

    servidor.socket = contexto_ssl.wrap_socket(servidor.socket, server_side=True)

    url_iphone = f"https://{ip_wifi}:{puerto}"
    url_mac = f"https://localhost:{puerto}"

    print("\n" + "=" * 66)
    print("  PIANO PASO A PASO — SERVIDOR HTTPS LOCAL PARA iPHONE Y MAC")
    print("=" * 66)
    print("\n1) Asegúrate de que tu iPhone y este Mac están en la MISMA red Wi-Fi.")
    print("2) Abre Safari en tu iPhone y escribe exactamente esta dirección:\n")
    print(f"     👉  {url_iphone}\n")
    print(f"   (En este mismo Mac también puedes abrir: {url_mac})")
    print("\n3) La primera vez, Safari mostrará «Esta conexión no es privada» porque")
    print("   el certificado lo acabamos de crear en tu propio Mac (sin internet):")
    print("     • Toca «Mostrar detalles»")
    print("     • Toca «Visitar este sitio web» y confirma")
    print("4) Pulsa «Escuchar micrófono» en la web y acepta el permiso.")
    print("\nTodo funciona 100% dentro de tu casa. Pulsa Ctrl + C para detenerlo.")
    print("=" * 66 + "\n")

    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor local detenido correctamente. ¡Hasta la próxima práctica!")
    finally:
        servidor.server_close()


if __name__ == "__main__":
    puerto_cli = PUERTO_POR_DEFECTO
    if len(sys.argv) > 1:
        try:
            puerto_cli = int(sys.argv[1])
        except ValueError:
            print(f"Puerto inválido '{sys.argv[1]}', usando {PUERTO_POR_DEFECTO}.")
    iniciar_servidor(puerto_cli)
