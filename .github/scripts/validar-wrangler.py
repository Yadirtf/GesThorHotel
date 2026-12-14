"""Valida workers/<servicio>/wrangler.jsonc antes de publicar (ADR-0010).

Solo acepta claves conocidas (nada de `build`, que correría código con el token de Cloudflare) y falla si
junto a él hay otra configuración que wrangler leería primero (wrangler.json, wrangler.toml o la
redirección .wrangler/deploy/config.json).
Uso: python3 -I validar-wrangler.py workers/<servicio>   (sale 1 con el motivo si algo no cuadra)
"""

import json
import pathlib
import sys

PERMITIDAS = {
    "$schema", "name", "main", "compatibility_date", "compatibility_flags", "workers_dev",
    "preview_urls", "vars", "triggers", "observability", "send_metrics", "routes", "kv_namespaces",
    "durable_objects", "migrations", "queues", "r2_buckets", "limits", "placement",
}


def sin_comentarios(texto: str) -> str:
    """Quita comentarios // y /* */ fuera de cadenas y comas finales; lo demás queda igual."""
    salida, i, en_cadena = [], 0, False
    while i < len(texto):
        c = texto[i]
        if en_cadena:
            salida.append(c)
            if c == "\\":
                salida.append(texto[i + 1 : i + 2])
                i += 1
            elif c == '"':
                en_cadena = False
        elif c == '"':
            en_cadena = True
            salida.append(c)
        elif texto.startswith("//", i):
            i = texto.find("\n", i)
            i = len(texto) if i == -1 else i
            continue
        elif texto.startswith("/*", i):
            fin = texto.find("*/", i + 2)
            if fin == -1:
                raise ValueError("comentario sin cerrar")
            i = fin + 2
            continue
        elif c in "}]":
            while salida and salida[-1].isspace():
                salida.pop()
            if salida and salida[-1] == ",":
                salida.pop()
            salida.append(c)
        else:
            salida.append(c)
        i += 1
    return "".join(salida)


def fallar(motivo: str) -> None:
    print(f"::error::{motivo}")
    sys.exit(1)


carpeta = pathlib.Path(sys.argv[1]).resolve()
raiz = pathlib.Path.cwd().resolve()
for directorio in [carpeta, *carpeta.parents]:
    for otro in ("wrangler.json", "wrangler.toml", ".wrangler/deploy/config.json"):
        if (directorio / otro).exists():
            fallar(f"{directorio / otro} cambiaría la configuración que lee wrangler")
    if directorio == raiz:
        break
try:
    configuracion = json.loads(sin_comentarios((carpeta / "wrangler.jsonc").read_text(encoding="utf-8")))
except (OSError, ValueError) as error:
    fallar(f"{carpeta.name}/wrangler.jsonc no es válido: {error}")
if not isinstance(configuracion, dict):
    fallar(f"{carpeta.name}/wrangler.jsonc debe ser un objeto")
extra = sorted(set(configuracion) - PERMITIDAS)
if extra:
    fallar(f"{carpeta.name}/wrangler.jsonc define claves no permitidas: {', '.join(extra)}")
print(f"{carpeta.name}/wrangler.jsonc válido")
