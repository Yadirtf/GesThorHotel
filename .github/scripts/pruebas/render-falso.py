"""Render falso para probar desplegar-render.sh. ESCENARIO: creado | en_cola | fallido | sin_rastro."""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

ESCENARIO = os.environ["ESCENARIO"]
SHA = os.environ["SHA"]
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
        if ESCENARIO in ("en_cola", "sin_rastro"):
            return self._json(202)
        self._json(201, {"id": DEP, "status": "created"})

    def do_GET(self):
        if self.path.endswith("/deploys?limit=20"):
            consultas["lista"] += 1
            if ESCENARIO == "sin_rastro" or consultas["lista"] < 2:
                return self._json(200, [{"deploy": {"id": "dep-viejo", "commit": {"id": "0" * 40}, "createdAt": "1"}}])
            return self._json(200, [
                {"deploy": {"id": "dep-viejo", "commit": {"id": "0" * 40}, "createdAt": "1"}},
                {"deploy": {"id": DEP, "commit": {"id": SHA}, "createdAt": "2"}},
            ])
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
