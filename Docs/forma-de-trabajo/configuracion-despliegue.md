# Configuración del despliegue automático

Se hace una sola vez. Después, cada fusión a `main` con CI verde aplica migraciones en Neon, despliega
la API en Render con el commit exacto y publica el frontend en Cloudflare Workers (archivos estáticos) (flujo `Despliegue`).
Mientras falte algo, el flujo se salta ese paso con un aviso en vez de fallar.

## 1. Neon

1. Crea el proyecto en la región AWS us-east (la más cercana a Render Virginia).
2. Copia dos cadenas de conexión de la rama principal, ambas con `sslmode=require`:
   - **Con pooler** (el host lleva `-pooler`): la usa la API.
   - **Directa** (sin `-pooler`): la usan las migraciones.

## 2. Render

1. New > Blueprint > elige este repositorio. Render lee `render.yaml` y crea `gesthor-api`.
2. En el servicio, Environment: `DATABASE_URL` = URL **con pooler** de Neon y `ORIGENES_CORS` = la URL de
   del frontend: `https://gesthor.creathor.workers.dev`. `REGISTRO_ABIERTO` queda en `no` (el valor por
   defecto en producción) hasta configurar Turnstile (sección 5e); con `si` cualquiera puede registrar un hotel
   en `POST /api/v1/empresas/registro`.
3. Account Settings > API Keys > crea una llave.
4. Copia el id del servicio (`srv-...`, está en la URL del servicio) y su URL pública.

## 3. Cloudflare Workers

1. El frontend se publica como el Worker `gesthor` (definido en `frontend/wrangler.jsonc`), servido en
   `https://gesthor.creathor.workers.dev`. El primer despliegue lo crea si no existe.
2. My Profile > API Tokens > token con la plantilla **Edit Cloudflare Workers** (Workers Scripts: Edit).
3. Copia el Account ID (panel derecho del inicio de la cuenta).

## 4. GitHub (Settings > Secrets and variables > Actions)

| Tipo | Nombre | Valor |
| --- | --- | --- |
| Secreto | `NEON_DATABASE_URL_MIGRACIONES` | URL **directa** de Neon |
| Secreto | `RENDER_API_KEY` | Llave de API de Render |
| Secreto | `CLOUDFLARE_API_TOKEN` | Token de Cloudflare con Workers Scripts: Edit |
| Secreto | `CLOUDFLARE_ACCOUNT_ID` | Account ID de Cloudflare |
| Variable | `RENDER_SERVICE_ID` | `srv-...` |
| Variable | `API_URL` | URL pública de la API, p. ej. `https://gesthor-api.onrender.com` |
| Variable | `SENTRY_DSN_FRONTEND` | Opcional. DSN del proyecto de Sentry del frontend (es público por diseño) |

## 4b. Sentry (opcional, recomendado)

1. Crea en sentry.io una organización y dos proyectos: `gesthor-api` (Node.js) y `gesthor-web` (Browser JavaScript).
2. En Render, variable `SENTRY_DSN` del servicio con el DSN de `gesthor-api`.
3. En GitHub, variable `SENTRY_DSN_FRONTEND` con el DSN de `gesthor-web`. El despliegue la pone en el
   build y agrega el dominio de ingesta de Sentry al `connect-src` de la CSP.
4. En `gesthor-api`, Alerts > Create alert > Issues: «A new issue is created» y «level equals fatal»,
   acción enviar correo. La API manda un evento `fatal` cuando la tasa de 5xx supera el umbral
   (10 errores y 5 % de las respuestas en 5 minutos, sin repetir antes de 15 minutos).
5. Settings > Security & Privacy del proyecto: activa «Data Scrubber» y «Prevent Storing of IP Addresses»
   como segunda barrera; la API y el frontend ya quitan cabeceras, cuerpos, query string, IP y usuario.
6. Activa Spike Protection en la organización y, en Client Keys de cada proyecto, un Rate Limit
   (por ejemplo 100 eventos por minuto). En `gesthor-web`, Settings > Allowed Domains = solo el dominio
   del frontend: el DSN del navegador es público y así nadie más puede gastar la cuota. La API además
   envía como máximo 30 errores por minuto y nunca limita las alertas.

Sin DSN todo funciona igual: los errores y la alerta de 5xx quedan en los logs de Render
(busca `"alerta":"Tasa de errores 5xx sobre el umbral"`).

## 5. Rol de la aplicación en Neon (antes de tener hoteles reales)

La migración `0001_roles_y_contexto` crea `gesthor_app` sin poder iniciar sesión. Mientras la API use el rol
dueño de Neon, RLS no la protege (ese rol es dueño de las tablas y pertenece a `neon_superuser`).

El flujo Despliegue lo hace solo (`.github/scripts/activar-rol.sh`): si `DATABASE_URL` de Render no usa
`gesthor_app`, genera una clave aleatoria, habilita el rol, prueba la conexión y cambia la variable. Para
poner una clave propia más adelante, hazlo a mano:

1. En el editor SQL de Neon, con el rol dueño: `ALTER ROLE gesthor_app LOGIN PASSWORD '<clave larga y aleatoria>';`
   (Neon exige claves de al menos 60 bits de entropía; usa un generador). No crees el rol desde la consola:
   esos roles heredan `neon_superuser`, que se salta RLS.
2. Arma la URL **con pooler** con ese usuario y clave, y ponla como `DATABASE_URL` en Render.
3. `NEON_DATABASE_URL_MIGRACIONES` sigue con el rol dueño: las migraciones crean tablas y dan permisos.

## 5a. Outbox y colas (ADR-0009)

1. En Render, New > Key Value: nombre `gesthor-colas`, región Virginia, **Maxmemory Policy `noeviction`**
   (con otra política Redis borra trabajos de la cola) y sin IPs externas permitidas (solo red interna).
2. En el servicio `gesthor-api`, Environment: `REDIS_URL` = la **Internal Key Value URL** de ese Key Value.
3. `DATABASE_URL_DESPACHADOR` la pone sola el flujo Despliegue con el rol `gesthor_worker` y una clave aleatoria,
   como `gesthor_app`. Para poner una clave propia: `ALTER ROLE gesthor_worker LOGIN PASSWORD '<clave>';`
   y la URL con pooler en Render. Nunca el rol dueño: con él las colas no arrancan.

Sin las dos variables la API funciona igual y los eventos esperan en la outbox. El plan gratuito de Key Value
no guarda en disco: si se reinicia, el reconciliador vuelve a encolar lo perdido en unos 20 minutos.

## 5c. Workers de borde (ADR-0010)

No hay que configurar nada nuevo. La primera vez, el flujo Despliegue crea en Render la variable
`SECRETO_BORDE` (32 bytes aleatorios), el maestro, y despliega la API con ella. Después publica cada
`workers/<servicio>/wrangler.jsonc` con `NUCLEO_URL = API_URL` y su llave propia, derivada del maestro, como
secreto `SECRETO_NUCLEO`. Ningún Worker recibe el maestro.
Usa el mismo token de Cloudflare del frontend (Workers Scripts: Edit).

El Worker `gesthor-salud-borde` comprueba cada 10 minutos el canal firmado. Si los secretos no coinciden,
sus registros muestran `"estado":"firma-rechazada"` con nivel `error`. En Cloudflare, Workers &
Observability > gesthor-salud-borde, conviene crear una alerta sobre ese nivel.

Rotar sin cortar el servicio: en Render copia el valor actual a `SECRETO_BORDE_ANTERIOR`, pon uno nuevo
(`openssl rand -hex 32`) en `SECRETO_BORDE` y corre el flujo Despliegue; cuando termine, borra el anterior.
Sin `SECRETO_BORDE` la API rechaza todo lo del borde.

## 5d. Llave de las sesiones (ADR-0012)

Tampoco hay que configurar nada: la primera vez, el flujo Despliegue crea en Render `CLAVE_SESION` (semilla
Ed25519 de 64 hex) con la que la API firma los tokens de sesión, y activa el rol `gesthor_sesion` con su
propia `DATABASE_URL_SESION` (igual que `gesthor_app` y `gesthor_worker`). Es la única conexión que puede
emitir sesiones; sin ella, en producción, las rutas de sesión responden 503. Rotarla: copia el valor a
`CLAVE_SESION_ANTERIOR`, pon uno nuevo (`openssl rand -hex 32`) en `CLAVE_SESION` y corre Despliegue; borra
la anterior 10 minutos después (lo que dura un token). Sin `CLAVE_SESION` las rutas de sesión responden 503.

## 5d-bis. Llave de cifrado de identidad (#62)

Tampoco hay que configurarla: antes de migrar, el flujo Despliegue crea en Render `CLAVE_CIFRADO_IDENTIDAD`
(64 hex) si no existe. Cifra los secretos de la verificación en dos pasos. **Nunca se reemplaza**: si se
pierde, ningún dueño ni administrador puede dar su código y solo entran con sus códigos de recuperación.
Copia su valor a tu gestor de contraseñas apenas exista. Si Render no responde al leerla, el paso falla en
vez de crear otra. Rotarla: copia el valor a `CLAVE_CIFRADO_IDENTIDAD_ANTERIOR` y pon uno nuevo
(`openssl rand -hex 32`); la anterior debe quedarse (ADR-0012). Sin la llave, la API arranca, lo registra como
error y quien debe dar el código recibe 503.

## 5d-ter. Llave de los documentos de huéspedes y apertura (#72)

El flujo Despliegue también crea en Render `CLAVE_DATOS_HUESPEDES` (64 hex) si no existe. Cifra los números de
documento de los huéspedes. **Nunca se reemplaza**: si se pierde, los documentos guardados quedan ilegibles y no se
encuentran al buscarlos. Copia su valor a tu gestor de contraseñas apenas exista.

Rotarla, en dos despliegues (ADR-0015), para que ninguna instancia desconozca la llave de la otra y registre dos veces
la misma cédula:

1. Pon la llave **nueva** en `CLAVE_DATOS_HUESPEDES_ANTERIOR`, corre Despliegue y espera a que termine.
2. Intercambia los dos valores: la nueva queda en `CLAVE_DATOS_HUESPEDES` y la vieja en `_ANTERIOR`. Corre Despliegue.

La vieja **nunca se borra**: los documentos ya guardados la siguen usando. No rotes una segunda vez hasta que exista la
tarea que vuelve a cifrar lo guardado: solo caben dos llaves y los primeros documentos y firmas de llegada
(ADR-0032) quedarían ilegibles.

Registrar huéspedes está cerrado en producción hasta aprobar el texto de la autorización de datos (Ley 1581). Para
abrirlo pon `HUESPEDES_ABIERTO=si` en Render. Después, el dueño de cada hotel escribe su contacto para datos
personales en la app.

La cookie de sesión es `SameSite=Strict`: solo viaja si la app y la API comparten dominio. Hasta tener el
dominio propio (sección 6), iniciar sesión en producción no funciona.

## 5d-quater. Nombrar al operador de la consola (#219)

El operador crea y publica los planes y precios de GesThorHotel (ADR-0020). Se nombra a mano, en Neon, y ninguna pantalla
puede hacerlo. La cuenta ya debe existir y tener su app de códigos conectada; si no, la orden falla.

Entra primero a la app con esa cuenta: así compruebas que es tuya. Luego, en Neon › **SQL Editor**, con la rama de
producción, mira que salga una sola fila, con tu nombre:

```sql
SELECT id, nombre, estado, creada_en FROM plataforma.cuentas WHERE correo = 'tu-correo@ejemplo.com';
```

Y nómbrala:

```sql
INSERT INTO plataforma.operadores (cuenta_id)
SELECT id FROM plataforma.cuentas WHERE correo = 'tu-correo@ejemplo.com';
```

Debe responder `INSERT 0 1`. Con `INSERT 0 0`, el correo no es el de la cuenta. Luego hay que cerrar la sesión y volver a
entrar con contraseña y código. Para quitarlo: `DELETE FROM plataforma.operadores WHERE cuenta_id = …`. Restablecer el
segundo factor de la cuenta también le quita la consola: hay que nombrarla otra vez.

## 5d-quinquies. Pago del plan con Wompi (#75, #76)

Abre el pago del plan en modo de prueba (ADR-0021). No mueve dinero real: la API rechaza las llaves reales.

1. Entra a [Wompi](https://comercios.wompi.co) y pasa al modo de pruebas. En la sección de desarrolladores están las llaves.
2. En Render › `gesthor-api` › **Environment**, guarda a la vez:

   | Variable | Empieza por |
   | --- | --- |
   | `WOMPI_LLAVE_PUBLICA` | `pub_test_` |
   | `WOMPI_LLAVE_PRIVADA` | `prv_test_` |
   | `WOMPI_SECRETO_INTEGRIDAD` | `test_integrity_` |
   | `WOMPI_SECRETO_EVENTOS` | `test_events_` |

3. Corre el flujo **Despliegue** (o fusiona cualquier PR): copia `WOMPI_SECRETO_EVENTOS` al Worker `gesthor-wompi-eventos`.
4. En Wompi, en la misma sección y todavía en modo de pruebas, pon como **URL de eventos**
   `https://gesthor-wompi-eventos.creathor.workers.dev/eventos`. Así un pago se confirma aunque la persona cierre la página.
5. Entra a la app con la cuenta de operador, arma un plan y toca **Probar el pago**. En Wompi, la tarjeta
   `4242 4242 4242 4242` aprueba y `4111 1111 1111 1111` rechaza, con cualquier fecha futura y cualquier código.

Lo que pasa con cada evento se ve en Cloudflare › Workers › `gesthor-wompi-eventos` › Observability. Un
`Evento de Wompi sin entregar` con nivel `error` es un pago que hay que revisar a mano: conviene una alerta sobre ese nivel.

Si falta una llave o no es de prueba, el pago queda cerrado y Sentry avisa cuál es, sin mostrar su valor. Para cerrarlo,
borra las tres primeras. Si una se filtra, cámbiala en Wompi y luego en Render; la de eventos necesita además otro
despliegue. Borrarla en Render no la quita del Worker: bórrala también en Cloudflare › `gesthor-wompi-eventos` › Settings.

## 5e. Turnstile y apertura del registro (#153)

El registro público y el tope suave del inicio de sesión exigen [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile).
Hazlo después del dominio propio (sección 6), porque el widget se ata a los hosts de la app.

1. Cloudflare > Turnstile > Add widget: nombre `GesThorHotel`, hostnames `app.<dominio>` (y
   `gesthor.creathor.workers.dev` mientras se use), modo **Managed**. Copia la **Site Key** (pública) y la
   **Secret Key** (secreta).
2. GitHub > Settings > Secrets and variables > Actions > **Variables**: `TURNSTILE_SITIO` = la Site Key. Es
   pública: va en el JavaScript de la app.
3. Render > `gesthor-api` > Environment: `TURNSTILE_SECRETO` = la Secret Key. Guarda y deja que redespliegue.
4. Corre Despliegue (o fusiona cualquier PR) para que la app se construya con la Site Key.
5. Abre el registro: en Render cambia `REGISTRO_ABIERTO` a `si`. Sin `TURNSTILE_SECRETO` la API no arranca
   en producción (desde #170, abierto o no el registro), a propósito. Para cerrarlo de nuevo, `no`.

La API compara el host que devuelve Cloudflare con los de `ORIGENES_CORS`: si cambias el dominio de la app,
agrégalo también al widget. Para rotar la Secret Key, en el widget > Rotate secret key y cópiala a Render.

## 6. Dominio propio (app y API en el mismo sitio)

1. Compra el dominio (p. ej. en un registrador .co) y en Cloudflare: Add a domain > plan Free; cambia en el
   registrador los nameservers por los dos que da Cloudflare y espera a que diga «Active».
2. Frontend: Workers & Pages > `gesthor` > Settings > Domains & Routes > Add > Custom domain >
   `app.<dominio>`.
3. API: en Render, `gesthor-api` > Settings > Custom Domains > Add `api.<dominio>`. Render muestra un
   destino; en Cloudflare > DNS crea un CNAME `api` hacia ese destino con la nube en gris (DNS only), para
   que la IP real del cliente siga llegando como se midió en 5b. Espera a que Render marque el certificado.
4. En Render cambia `ORIGENES_CORS` a `https://app.<dominio>`; en GitHub cambia la variable `API_URL` a
   `https://api.<dominio>` y corre Despliegue.

## 5b. IP real del cliente (límite de peticiones)

Medido en Render el 2026-12-08 (#51): `cliente → Cloudflare (104.16.0.0/13...) → balanceador (10.x) → proxy
local (127.0.0.1) → API`. `src/compartido/infraestructura/red/confianza-proxy.ts` confía en cada salto solo
en su posición y rango (`PROXY_DELANTE=render`, por defecto en producción). Si cambian el plan, la región,
el dominio o se pone un Cloudflare propio con proxy delante, hay que medir de nuevo: el flujo temporal
`medir-proxy.yml` del PR #132 sirve de modelo. Si la cadena cambia sin medir, la API falla cerrada
(cuotas compartidas), nunca deja que el cliente elija su IP.

## 5f. Abrir sin señal: cómo apagarlo

La app se abre sin señal gracias a `/sw.js` (ADR-0039). Si una versión fallara en los celulares: GitHub > Settings > Secrets and
variables > Actions > **Variables**: `SIN_SENAL_APAGADO` = `true`, y corre Despliegue. Los celulares borran lo guardado la próxima vez que
abran la app con señal. Para volver a encenderlo, borra la variable y despliega. Nunca borres `sw.js`.

## 6. Protecciones recomendadas

- Settings > Environments > `produccion` (se crea en el primer despliegue): Deployment branches = solo `main`.
- Settings > Branches > regla para `main`: exigir PR y los checks de CI y Seguridad.
