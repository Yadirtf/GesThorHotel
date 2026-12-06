# ADR-0005: Multi-empresa y multi-sede con Row Level Security

- Estado: propuesta (2026-12-06). Pasa a aceptada cuando Inge apruebe el PR.
- Historia: #38. La implementa #47.

## Contexto

GesThorHotel guarda en una sola base (Neon) los datos de todas las empresas y sus sedes. Un error en una
consulta no puede mostrarle a un hotel los huéspedes, folios o reservas de otro. El filtro en el código
(`WHERE empresa_id = ...`) no basta: basta un olvido. Además, la API se conecta a Neon por el pooler en
modo transacción, así que cualquier ajuste de sesión puede pasar de una petición a otra.

## Alternativas

| Opción | A favor | En contra |
| --- | --- | --- |
| **RLS con rol de aplicación no dueño y contexto por transacción (elegida)** | La base rechaza lo que el código olvide; un solo esquema; funciona con el pooler | Exige disciplina en migraciones y una prueba por tabla |
| Solo filtro en el código | Simple | Un olvido es una fuga; no hay segunda barrera |
| Un esquema por empresa | Aislamiento fuerte | Migrar 500 esquemas, conexiones y consultas consolidadas de cadenas se vuelven caras |
| Una base por empresa | Aislamiento total | Costo y operación impagables en la capa gratuita y para 1 o 2 personas |

## Decisión

### 1. Dos roles en PostgreSQL

| Rol | Lo usa | Permisos |
| --- | --- | --- |
| Dueño (el rol por defecto de Neon) | Solo las migraciones (`NEON_DATABASE_URL_MIGRACIONES`) | Crea y altera tablas; es dueño de todo |
| `gesthor_app` | La API (`DATABASE_URL` en Render) y, en lectura, los Workers vía Hyperdrive | `SELECT, INSERT, UPDATE, DELETE` sobre tablas de negocio. No es dueño, no tiene `BYPASSRLS` |

- Una migración crea `gesthor_app` con `NOLOGIN` si no existe y le da los permisos. Inge lo habilita una sola
  vez en el editor SQL de Neon con `ALTER ROLE gesthor_app LOGIN PASSWORD '...'` y pone esa URL en Render.
- `gesthor_app` se crea por SQL y no desde la consola de Neon: los roles de la consola o la API son miembros
  de `neon_superuser` (que tiene `BYPASSRLS`, `pg_read_all_data` y `pg_write_all_data`), y los creados por SQL
  no ([documentación de roles de Neon](https://neon.com/docs/manage/roles/)). Una prueba de integración verifica que `gesthor_app` no
  tenga `BYPASSRLS` ni sea miembro de `neon_superuser`.
- Toda tabla de negocio usa `ENABLE` y `FORCE ROW LEVEL SECURITY`, así la política aplica incluso al dueño.

### 2. Contexto por transacción: `ejecutarEnEmpresa`

```ts
ejecutarEnEmpresa(contexto: ContextoEmpresa, trabajo: (tx) => Promise<T>): Promise<T>
// ContextoEmpresa = { empresaId, sedeActivaId, sedesPermitidas[], usuarioId }
```

1. Abre una transacción.
2. Ejecuta `set_config('app.empresa_id', ..., true)`, `app.sede_id` y `app.sedes` (lista separada por comas),
   con el tercer argumento en `true` para que valgan solo dentro de esa transacción. Así el pooler nunca
   arrastra el contexto a otra petición.
3. Ejecuta el trabajo y hace commit o rollback.

Es la única forma de tocar datos de negocio. El pool y el cliente Drizzle crudos solo se usan dentro de
`compartido/infraestructura/base-datos/`, y una regla de dependency-cruiser lo hace cumplir. La sonda de salud
usa una función propia de esa carpeta. Los repositorios reciben la transacción `tx` como parámetro.

### 3. Políticas

Cada tabla de negocio tiene `empresa_id uuid not null` y una política con `USING` y `WITH CHECK`:

```sql
empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid
```

Sin contexto, `current_setting` devuelve vacío o nulo y la tabla no muestra ni acepta filas: falla cerrada.

### 4. Datos de sede y datos compartidos entre sedes

| Tipo de dato | Columna `sede_id` | Política adicional |
| --- | --- | --- |
| De la empresa, compartido entre sedes (huéspedes, empresas cliente, tarifas corporativas) | No tiene | Solo `empresa_id` |
| De una sede (habitaciones, reservas, folios, caja) | `not null` | Lectura: `sede_id` está en `app.sedes`. Escritura: `sede_id = app.sede_id` |

Así un recepcionista de la sede A no ve los folios de la sede B, el dueño con todas las sedes en `app.sedes`
ve el consolidado, y un huésped es uno solo para toda la cadena.

### 5. Tablas sin empresa

Las tablas de la plataforma (catálogo de módulos, planes, eventos crudos de Wompi, outbox) viven en el esquema
`plataforma`, sin RLS y sin permisos para `gesthor_app` salvo los que se listen en su migración. El esquema de
negocio es `public`.

### 6. Pruebas obligatorias

- **Por tabla**: una prueba de integración con dos empresas (y dos sedes cuando aplica) demuestra que la otra
  empresa no puede leer, insertar, actualizar ni borrar sus filas, y que sin contexto no se ve nada. Se escribe
  con una utilidad común para que cada tabla nueva cueste pocas líneas.
- **De catálogo**: una prueba recorre `pg_class` y falla si alguna tabla de `public` no tiene `empresa_id`,
  RLS habilitada y forzada, y al menos una política.
- **De rol**: `gesthor_app` no tiene `BYPASSRLS` ni pertenece a `neon_superuser`, y no es dueño de ninguna tabla.

## Consecuencias

- Las consultas consolidadas de una cadena funcionan sin código especial: dependen de `app.sedes`.
- «Entrar como el hotel» desde la consola fija el contexto de esa empresa, queda auditado y es solo lectura.
- Cada migración que crea una tabla de negocio debe traer su política y su prueba; la prueba de catálogo
  impide olvidarlo.
- Antes de pasar a producción con hoteles reales, Inge debe habilitar `gesthor_app` en Neon y cambiar
  `DATABASE_URL` en Render a ese rol.
