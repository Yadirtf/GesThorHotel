"""Render falso para probar los scripts de despliegue.
ESCENARIO de despliegue: creado | en_cola | relanzado | fallido | sin_rastro.
LECTURA=falla: Render responde 500 al leer una variable (y acepta el PUT). ESCRITURA=falla: 500 en el PUT.
SECRETO_EN_RENDER: valor inicial de la variable VARIABLE_EN_RENDER, por defecto SECRETO_BORDE (vacío: no existe).
EVENTOS_EN_RENDER: valor de WOMPI_SECRETO_EVENTOS; sin él no existe.
Cada PUT de variable se anota en el archivo PUTS, si se da."""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

ESCENARIO = os.environ.get("ESCENARIO", "creado")
VARIABLES = {os.environ.get("VARIABLE_EN_RENDER", "SECRETO_BORDE"): os.environ["SECRETO_EN_RENDER"]} if os.environ.get("SECRETO_EN_RENDER") else {}
if os.environ.get("EVENTOS_EN_RENDER"):
    VARIABLES["WOMPI_SECRETO_EVENTOS"] = os.environ["EVENTOS_EN_RENDER"]
SHA = os.environ.get("SHA", "f" * 40)
DEP = "dep-abc123"
consultas = {"estado": 0, "lista": 0}


class Manejador(BaseHTTPRequestHandler):
    def _json(self, codigo, cuerpo=None):
        datos = b"" if cuerpo is None else json.dumps(cuerpo).encode()
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def do_POST(self):
        if self.headers.get("Authorization") != "Bearer llave-falsa":
            return self._json(401, {"message": "unauthorized"})
        cuerpo = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert cuerpo == {"commitId": SHA, "clearCache": "do_not_clear"}, cuerpo
        if ESCENARIO in ("en_cola", "relanzado", "sin_rastro"):
            return self._json(202)
        self._json(201, {"id": DEP, "status": "created"})

    def _autorizado(self):
        return self.headers.get("Authorization") == "Bearer llave-falsa"

    def do_PUT(self):
        if not self._autorizado():
            return self._json(401, {"message": "unauthorized"})
        if os.environ.get("ESCRITURA") == "falla":
            return self._json(500, {"message": "internal"})
        clave = self.path.rsplit("/", 1)[-1]
        VARIABLES[clave] = json.loads(self.rfile.read(int(self.headers["Content-Length"])))["value"]
        if os.environ.get("PUTS"):
            with open(os.environ["PUTS"], "a") as archivo:
                archivo.write(f"{clave}={VARIABLES[clave]}\n")
        self._json(200, {"key": clave, "value": VARIABLES[clave]})

    def do_GET(self):
        if not self._autorizado():
            return self._json(401, {"message": "unauthorized"})
        if "/env-vars/" in self.path:
            if os.environ.get("LECTURA") == "falla":
                return self._json(500, {"message": "internal"})
            clave = self.path.rsplit("/", 1)[-1]
            if clave in VARIABLES:
                return self._json(200, {"key": clave, "value": VARIABLES[clave]})
            return self._json(404, {"message": "not found"})
        if self.path.endswith("/deploys?limit=20"):
            consultas["lista"] += 1
            # Render lista del más nuevo al más viejo. En "relanzado" el mismo commit ya tenía un despliegue.
            viejo = SHA if ESCENARIO == "relanzado" else "0" * 40
            lista = [{"deploy": {"id": "dep-anterior", "commit": {"id": viejo}}}]
            if ESCENARIO != "sin_rastro" and consultas["lista"] >= 3:
                lista.insert(0, {"deploy": {"id": DEP, "commit": {"id": SHA}}})
            return self._json(200, lista)
        if self.path.endswith(f"/deploys/{DEP}"):
            consultas["estado"] += 1
            if consultas["estado"] < 3:
                return self._json(200, {"id": DEP, "status": "build_in_progress"})
            return self._json(200, {"id": DEP, "status": "build_failed" if ESCENARIO == "fallido" else "live"})
        self._json(404, {"message": "not found"})

    def log_message(self, *_):
        pass


servidor = HTTPServer(("127.0.0.1", 0), Manejador)
print(servidor.server_port, flush=True)
sys.stdout.close()
servidor.serve_forever()
