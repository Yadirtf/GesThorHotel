# ADR-0003: Drizzle ORM para el acceso a datos

- Estado: aceptada (2026-12-06, Inge)

## Decisión

Drizzle ORM con el driver `pg` sobre Neon. Las migraciones se generan con drizzle-kit en `backend/migraciones/`
y se aplican en el flujo de despliegue antes de redesplegar la API.

## Alternativas

| Opción            | A favor                                                                       | En contra                                              |
| ----------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------ |
| Drizzle (elegida) | Esquema en TypeScript, migraciones incluidas, cercano a SQL, corre en Workers | Más joven que Prisma                                   |
| Kysely            | Constructor de consultas muy fiel a SQL                                       | Esquema y migraciones aparte                           |
| Prisma            | El más conocido                                                               | Más pesado; complica RLS por transacción y los Workers |

## Consecuencias

- Los repositorios Drizzle viven solo en `infraestructura/persistencia/` de cada módulo.
- RLS se aplica con `set_config('app.empresa_id', ..., true)` dentro de cada transacción.
- Una migración ya aplicada no se edita: se crea otra.
