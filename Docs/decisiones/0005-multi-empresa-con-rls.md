# ADR-0005: Multi-empresa y multi-sede con Row Level Security

- Estado: aceptada (2026-12-06, Inge pidió fusionar el PR).
- Revisado por el agente de seguridad: sus 3 hallazgos altos y 5 medios quedaron incorporados.
- Historia: #38. La implementa #47.

## Contexto

GesThorHotel guarda en una sola base (Neon) los datos de todas las empresas y sus sedes. Un error en una
consulta no puede mostrarle a un hotel los huéspedes, folios o reservas de otro. El filtro en el código
(`WHERE empresa_id = ...`) no basta: basta un olvido. Además, la API se conecta a Neon por el pooler en
modo transacción, así que cualquier ajuste de sesión puede pasar de una petición a otra.

## Alternativas

| Opción                                                                      | A favor                                                                          | En contra                                                                            |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **RLS con rol de aplicación no dueño y contexto por transacción (elegida)** | La base rechaza lo que el código olvide; un solo esquema; funciona con el pooler | Exige disciplina en migraciones y una prueba por tabla                               |
| Solo filtro en el código                                                    | Simple                                                                           | Un olvido es una fuga; no hay segunda barrera                                        |
| Un esquema por empresa                                                      | Aislamiento fuerte                                                               | Migrar 500 esquemas, conexiones y consultas consolidadas de cadenas se vuelven caras |
| Una base por empresa                                                        | Aislamiento total                                                                | Costo y operación impagables en la capa gratuita y para 1 o 2 personas               |

## Decisión

### 1. Dos roles en PostgreSQL

| Rol                                | Lo usa                                                 | Permisos                                                                                                                                              |
| ---------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dueño (el rol por defecto de Neon) | Solo las migraciones (`NEON_DATABASE_URL_MIGRACIONES`) | Crea y altera tablas; es dueño de todo                                                                                                                |
| `gesthor_app`                      | La API (`DATABASE_URL` en Render)                      | `SELECT, INSERT, UPDATE, DELETE` sobre tablas de negocio; solo `INSERT` en la outbox. No es dueño, no tiene `BYPASSRLS` ni `CREATE` en ningún esquema |
| `gesthor_worker`                   | El despachador de la outbox                            | Lee la outbox y procesa cada evento dentro de `ejecutarEnEmpresa` con el `empresa_id` de la fila                                                      |
| `gesthor_lectura`                  | Workers de Cloudflare vía Hyperdrive                   | Solo `SELECT`, con el mismo contexto por transacción; caché de Hyperdrive desactivada                                                                 |

- Una migración crea `gesthor_app` con `NOLOGIN` si no existe y le da los permisos. Inge lo habilita una sola
  vez en el editor SQL de Neon con `ALTER ROLE gesthor_app LOGIN PASSWORD '...'` y pone esa URL en Render.
- `gesthor_app` se crea por SQL y no desde la consola de Neon: los roles de la consola o la API son miembros
  de `neon_superuser` (que tiene `BYPASSRLS`, `pg_read_all_data` y `pg_write_all_data`), y los creados por SQL
  no ([documentación de roles de Neon](https://neon.com/docs/manage/roles/)). Una prueba de integración verifica que `gesthor_app` no
  tenga `BYPASSRLS` ni sea miembro de `neon_superuser`.
- Toda tabla de negocio usa `ENABLE` y `FORCE ROW LEVEL SECURITY`. Ojo: el dueño por defecto de Neon es
  miembro de `neon_superuser` y tiene `BYPASSRLS`, así que FORCE no lo frena. Por eso nada que cree una
  migración puede ejecutarse con los permisos del dueño:
  - Vistas siempre con `security_invoker = true`.
  - Funciones y disparadores siempre `SECURITY INVOKER`. `SECURITY DEFINER` solo con excepción escrita en
    un ADR, `SET search_path` fijo y filtro explícito por empresa.
  - Se revoca a `PUBLIC` el `EXECUTE` sobre funciones del esquema de negocio.

### 2. Contexto por transacción: `ejecutarEnEmpresa`

```ts
ejecutarEnEmpresa(contexto: ContextoEmpresa, trabajo: (tx) => Promise<T>): Promise<T>
// ContextoEmpresa = { empresaId, sedeActivaId, sedesPermitidas[], usuarioId, soloLectura? }
```

`empresaId` y `sedesPermitidas` salen solo del token validado contra la tabla de membresías, nunca de
cabeceras ni del cuerpo de la petición. `sedeActivaId` debe estar en `sedesPermitidas` o la petición se rechaza.

1. Abre una transacción.
2. Ejecuta `set_config('app.empresa_id', ..., true)`, `app.sede_id` y `app.sedes` (lista separada por comas),
   con el tercer argumento en `true` para que valgan solo dentro de esa transacción. Así el pooler nunca
   arrastra el contexto a otra petición.
3. Ejecuta el trabajo y hace commit o rollback.

Es la única forma de tocar datos de negocio. El pool y el cliente Drizzle crudos solo se usan dentro de
`compartido/infraestructura/base-datos/`, y una regla de dependency-cruiser lo hace cumplir. La sonda de salud
usa una función propia de esa carpeta. Los repositorios reciben la transacción `tx` como parámetro.
Una regla de lint prohíbe `SET`, `set_config` y SQL crudo interpolado fuera de `base-datos/`. Con
`soloLectura` la transacción abre con `SET TRANSACTION READ ONLY`, así que la base garantiza que no escribe.

### 3. Políticas

Cada tabla de negocio tiene `empresa_id uuid not null` y **una sola** política `FOR ALL` con `USING` y
`WITH CHECK`. Si hubiera varias políticas permisivas, PostgreSQL las uniría con OR y una relajaría a la otra;
por eso la condición de sede va en la misma política con AND (o como política `AS RESTRICTIVE`).

```sql
empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid
```

Sin contexto, `current_setting` devuelve vacío o nulo y la tabla no muestra ni acepta filas: falla cerrada.

Además, porque las claves foráneas y los índices únicos se comprueban sin RLS:

- Claves foráneas compuestas `(empresa_id, id)`, y `(empresa_id, sede_id, id)` en datos de sede. Así una
  empresa no puede apuntar a filas de otra ni averiguar por el error si existen.
- Todo índice único empieza por `empresa_id` (p. ej. documento del huésped único por empresa, no global).
- Claves primarias `uuid`. Los consecutivos visibles (folio, recibo) salen de una tabla de contadores por
  empresa y sede bajo RLS, nunca de secuencias globales que revelan cuánto vende cada hotel.

### 4. Datos de sede y datos compartidos entre sedes

Condición de sede: `sede_id = ANY(string_to_array(nullif(current_setting('app.sedes', true), ''), ',')::uuid[])`.

| Tipo de dato                                                                              | Columna `sede_id` | Política adicional                                                         |
| ----------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------- |
| De la empresa, compartido entre sedes (huéspedes, empresas cliente, tarifas corporativas) | No tiene          | Solo `empresa_id`                                                          |
| De una sede (habitaciones, reservas, folios, caja)                                        | `not null`        | Lectura: `sede_id` está en `app.sedes`. Escritura: `sede_id = app.sede_id` |

Así un recepcionista de la sede A no ve los folios de la sede B, el dueño con todas las sedes en `app.sedes`
ve el consolidado, y un huésped es uno solo para toda la cadena.

**De la empresa, aunque nombre una sede.** `orden_plan_sedes` (#82) tiene `sede_id` solo para decir por qué sede se paga.
La orden es de toda la empresa y solo la ve el dueño, así que sigue la primera fila: aísla por `empresa_id`.

**Tablas de sede que se cambian o se borran (#187).** El `WITH CHECK` de la política permisiva mira cómo queda la
fila, no de qué sede era, y no se aplica al borrar. Con varias sedes en `app.sedes`, eso dejaría cambiar o borrar
filas de otra sede permitida. Por eso, si `gesthor_app`, `gesthor_worker` o `gesthor_lectura` tienen `UPDATE` (aun de
una sola columna) o `DELETE`, la tabla lleva además una política `AS RESTRICTIVE` por comando, para los tres roles,
con `USING (sede_id = public.app_sede_id())`. La primera migración que lo hace es la 0016. Dos consecuencias:

- `SELECT … FOR UPDATE` y `FOR SHARE` también exigen la política de `UPDATE`: solo bloquean filas de la sede activa.
- Una consulta que solo debe ver la sede activa filtra `sede_id = public.app_sede_id()`: la lectura de RLS alcanza
  todas las sedes de la persona, a propósito, para los consolidados.

**Borrado en cascada (#71).** `ON DELETE CASCADE` entre tablas de módulos distintos solo se admite cuando la fila
que se va es un atributo vigente del padre, sin historia propia ni valor contable: el precio de un tipo de
habitación (`tarifas_base`, `precios_temporada`) desaparece con el tipo. Lo que cuenta algo que pasó (reservas,
folios, cargos) lleva la llave foránea sin cascada: la base impide borrar al padre. La cascada corre con los
permisos del dueño de la tabla, así que las políticas de quien borra se aplican al padre, no a los hijos; por eso la
llave incluye siempre `empresa_id` y `sede_id`. El valor que se fue queda en los eventos de precio de ese
`tipo_id`: la auditoría (#67) los une con `habitaciones.tipo-eliminado`. Lo mismo vale dentro de un módulo: el estado
del día (`estados_habitacion`, #81) se va con su habitación.

### 5. Tablas sin empresa

Las tablas de la plataforma (catálogo de módulos, planes, eventos crudos de Wompi, outbox) viven en el esquema
`plataforma`, sin RLS. Ahí `gesthor_app` no tiene `SELECT`: solo `INSERT` en la outbox y lectura del
catálogo público. Nada de `ALTER DEFAULT PRIVILEGES` sobre `plataforma`: cada permiso se da tabla por tabla
en su migración. El esquema de negocio es `public`.

La orden y los pagos del plan de un hotel **sí** son de una empresa: van en `public`, con RLS (ADR-0021).

### 6. Pruebas obligatorias

- **Por tabla**: una prueba de integración con dos empresas (y dos sedes cuando aplica) demuestra que la otra
  empresa no puede leer, insertar, actualizar ni borrar sus filas, y que sin contexto no se ve nada. Se escribe
  con una utilidad común para que cada tabla nueva cueste pocas líneas.
- **De catálogo**: una prueba recorre todos los esquemas que no son del sistema y falla si:
  - una tabla de negocio no tiene `empresa_id`, RLS habilitada y forzada, y exactamente una política permisiva;
  - una vista no tiene `security_invoker = true` o una función es `SECURITY DEFINER` sin excepción registrada;
  - un índice único de negocio no empieza por `empresa_id`;
  - una tabla de sede que se puede cambiar o borrar no tiene las políticas restrictivas de la sección 4;
  - aparece un borrado en cascada que no está en su lista.
- **De roles**: `gesthor_app`, `gesthor_worker` y `gesthor_lectura` no tienen `BYPASSRLS`, no pertenecen a
  `neon_superuser`, no son dueños de ninguna tabla ni tienen `CREATE` en ningún esquema. Otra prueba lista sus
  permisos exactos en `plataforma` y falla si aparece uno nuevo.

## Consecuencias

- Las consultas consolidadas de una cadena funcionan sin código especial: dependen de `app.sedes`.
- «Entrar como el hotel» desde la consola usa un token de plataforma distinto al de usuario, con vencimiento
  corto y motivo obligatorio; fija el contexto de esa empresa con `soloLectura` y deja auditoría de inicio y
  fin que el operador no puede borrar.
- Cada migración que crea una tabla de negocio debe traer su política y su prueba; la prueba de catálogo
  impide olvidarlo.
- Antes de pasar a producción con hoteles reales, Inge debe habilitar `gesthor_app` en Neon y cambiar
  `DATABASE_URL` en Render a ese rol. La API lo verifica al arrancar: en producción, si ya hay tablas con RLS
  y el rol se salta RLS, no arranca.
- Límite conocido: RLS protege contra el código que olvida filtrar, no contra una inyección SQL. Quien ejecute
  SQL arbitrario como `gesthor_app` puede llamar `set_config` con otra empresa. Por eso el control principal
  sigue siendo no tener SQL crudo: ESLint prohíbe `sql.raw` y los textos `set_config`/`SET ROLE` fuera de
  `base-datos/`, y dependency-cruiser impide usar el driver fuera de ahí.
- Los roles no tienen `TEMPORARY` y buscan en `public` antes que en `pg_temp`: con el pooler en modo
  transacción, una tabla temporal podría tapar a la de `public` en la misma conexión del servidor.
