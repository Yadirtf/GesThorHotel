# Backend de GesThorHotel

API del núcleo PMS: NestJS 12 + TypeScript, PostgreSQL en Neon con Drizzle ORM, desplegada en Render.
Es un **monolito modular con arquitectura limpia**: cada módulo de negocio tiene sus cuatro capas y solo
se comunica con otros por su `index.ts` o por eventos.

## Correr en local

```bash
pnpm install                     # desde la raíz del repo
cp backend/.env.example backend/.env   # y completa DATABASE_URL con tu rama de Neon
pnpm --filter @gesthor/backend dev
curl http://localhost:3000/api/v1/salud
```

| Script             | Qué hace                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------- |
| `dev`              | Arranca con recarga                                                                      |
| `lint`             | ESLint (tipado estricto, archivos ≤ 200 líneas) y reglas de capas con dependency-cruiser |
| `typecheck`        | `tsc --noEmit`                                                                           |
| `test`             | Pruebas unitarias y e2e con cobertura (umbral 80 %)                                      |
| `test:integracion` | PostgreSQL local (`DATABASE_URL_PRUEBA`) y Redis local (`REDIS_URL_PRUEBA`)              |
| `build`            | Compila a `dist/` y genera `openapi.json` (contrato con el frontend, ADR-0008)           |
| `db:generar`       | Genera una migración desde el esquema de Drizzle                                         |
| `db:migrar`        | Aplica migraciones pendientes (usa la URL **directa** de Neon, sin `-pooler`)            |

## Estructura

```
src/
  main.ts                       # solo arranca
  app.module.ts                 # reúne módulos
  arranque/                     # crear y configurar la app (helmet, CORS, prefijo /api, versión)
  compartido/                   # transversal, sin lógica de negocio
    dominio/                    # ContextoEmpresa, EventoDominio (Dinero y Resultado vienen de @gesthor/dominio)
    aplicacion/puertos/         # Reloj, ...
    infraestructura/            # configuración validada con zod, Neon + Drizzle, logs pino, reloj
    presentacion/               # filtro de errores, limitador de peticiones
  modulos/
    salud/                      # módulo de ejemplo con el patrón completo
      dominio/                  # tipos y reglas puras
      aplicacion/               # casos de uso y puertos (interfaces + tokens)
      infraestructura/          # adaptadores que implementan los puertos
      presentacion/             # controladores HTTP y mapeo de respuestas
      salud.module.ts           # composición: único archivo que conoce todas las capas
      index.ts                  # API pública del módulo
migraciones/                    # SQL versionado de Drizzle; nunca se edita una migración ya aplicada
test/
  unitarias/                    # dominio y casos de uso, sin red ni base de datos
  e2e/                          # API completa con supertest
  integracion/                  # PostgreSQL real: migraciones, restricciones, conexión
    rls/                        # roles, catálogo y aislamiento entre empresas (probarAislamiento)
```

## Reglas que el CI verifica

- `dominio/` no importa nada externo ni otras capas; solo `@gesthor/dominio` y `@gesthor/catalogo` (`paquetes/`).
- `aplicacion/` solo importa dominio y sus puertos: los casos de uso son clases TypeScript puras,
  se registran en el `*.module.ts` con `useFactory`.
- `presentacion/` nunca importa `infraestructura/`.
- Un módulo no importa archivos internos de otro, solo su `index.ts`.
- Sin ciclos. Archivos de máximo 200 líneas y funciones de máximo 60.
- Dinero siempre con `Dinero` (bigint en centavos), nunca `number` ni `parseFloat`.
- El pool de PostgreSQL no sale de `compartido/infraestructura/base-datos/`: los adaptadores reciben
  `EJECUTOR_EMPRESA` y todo acceso a datos de negocio pasa por `ejecutarEnEmpresa`, que fija el contexto de
  empresa en la transacción. ESLint impide escribir `set_config` o `SET ROLE` en otro lugar.
- `test/arquitectura/` prueba que estas reglas siguen fallando: corre dependency-cruiser y ESLint sobre
  fixtures que las violan a propósito. Una regla nueva necesita su fixture en `test/arquitectura/fixtures/`.

## Datos multi-empresa (ADR-0005)

```ts
// En un adaptador de persistencia (infraestructura/persistencia/):
constructor(@Inject(EJECUTOR_EMPRESA) private readonly ejecutor: EjecutorEmpresa) {}

listar(contexto: ContextoEmpresa) {
  return this.ejecutor.ejecutar(contexto, (tx) => tx.select().from(huespedes));
}
```

- `ContextoEmpresa` solo se crea con `crearContextoEmpresa`, que valida los ids y que la sede activa esté entre
  las permitidas. Con `soloLectura: true` la base rechaza cualquier escritura.
- La API se conecta con `gesthor_app`, que no es dueño de las tablas; las tablas usan `FORCE ROW LEVEL SECURITY`
  con una sola política `FOR ALL` (empresa, y sede cuando aplica). Sin contexto no se ve ninguna fila.
- Cada tabla nueva: migración con RLS, política y `GRANT` a `gesthor_app`, y una prueba de una línea con
  `probarAislamiento({ tabla, conSede })`. La prueba de catálogo falla si se olvida.

## Eventos y colas (ADR-0009)

```ts
// En el repositorio, dentro de la misma transacción del cambio:
await this.ejecutor.ejecutar(contexto, async (tx) => {
  await tx.insert(reservas).values(fila);
  await registrarEventos(tx, reserva.eventos()); // o se guardan los dos o ninguno
});

// En el *.module.ts del módulo que reacciona (en onModuleInit; después lanza):
this.manejadores.registrar({
  nombre: 'facturacion.facturar-estadia', // <modulo>.<reaccion>, estable
  tipos: ['reservas.cerrada'],
  manejar: (evento) => this.facturar.ejecutar(contextoDeEvento(evento), evento.carga),
});
```

- La carga lleva ids, montos y fechas; nunca nombres, documentos ni otros datos personales.
- Cada manejador recibe cada evento al menos una vez y sin orden garantizado: con terceros usa `evento.id`
  como llave de idempotencia. Tras unas 15 horas de fallos la entrega se abandona y se alerta.
- Sin `DATABASE_URL_DESPACHADOR` o `REDIS_URL` las colas no arrancan y los eventos esperan en la outbox.
- `test:integracion` necesita además `REDIS_URL_PRUEBA` (Redis local; usa la base que indique y la vacía).

## Agregar un módulo nuevo

1. Crea `src/modulos/<nombre>/` con `dominio/`, `aplicacion/`, `infraestructura/`, `presentacion/`.
2. Escribe primero el dominio y sus pruebas en `test/unitarias/<nombre>/`.
3. Declara los puertos en `aplicacion/puertos/` (interfaz + `Symbol`) y el caso de uso como clase pura.
4. Implementa los adaptadores en `infraestructura/` y el controlador en `presentacion/`.
5. Conecta todo en `<nombre>.module.ts`, expón lo público en `index.ts` y agrégalo a `app.module.ts`.
6. Las tablas van en `infraestructura/persistencia/<nombre>.tabla.ts`, con `empresa_id`, RLS y prueba
   de aislamiento (ver «Datos multi-empresa»). drizzle-kit las encuentra por ese patrón; no hay archivo central de esquema.

## Endpoints

| Ruta                     | Uso                                                                  |
| ------------------------ | -------------------------------------------------------------------- |
| `GET /api/v1/salud/vivo` | Health check de Render (no toca dependencias)                        |
| `GET /api/v1/salud`      | Estado de dependencias: 200 si todo responde, 503 si algo está caído |
