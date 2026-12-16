# Estándar del backend: lógica, datos, rendimiento y operación

Complementa a [arquitectura-limpia.md](arquitectura-limpia.md) (capas y patrones obligatorios). Aquí
están las reglas que hacen que el backend aguante datos reales: que la lógica sea correcta, que el modelo
no guarde basura, que responda rápido con miles de reservas y que se pueda operar de noche sin adivinar.
El agente `ingeniero-backend` diseña y revisa contra este documento. Si algo aquí choca con
`arquitectura-limpia.md` o un ADR, prevalecen ellos; lo que este documento deja «por decidir» se decide
con un ADR en la primera historia que lo necesite.

## 1. Lógica y modelo de datos

- **Cada columna se justifica.** Antes de agregarla: qué caso de uso la escribe, cuál la lee y en qué
  historia. Un dato que administra otra historia (habitaciones del inventario, plan del catálogo,
  impuestos de facturación) no se duplica: se referencia o se espera a esa historia.
- **Un dato, un dueño.** Cada tabla pertenece a un módulo; los demás la conocen por eventos o por la API
  pública del módulo, nunca por SQL.
- **Las reglas viven en el dominio**, no en el controlador ni en SQL suelto: invariantes en el agregado,
  con prueba unitaria por regla y por borde (cero, negativo, máximo, fechas en el cambio de día hotelero).
- **Estados explícitos.** Un ciclo de vida (reserva, folio, factura) es un tipo con sus transiciones
  permitidas; nada de banderas booleanas que combinadas dan estados imposibles.
- **La base de datos también defiende**: `NOT NULL`, `CHECK`, llaves foráneas, `UNIQUE` (incluida la
  unicidad por empresa) y restricciones de exclusión. El dominio valida para dar buen mensaje; la base
  garantiza.
- **Dinero, fechas y textos**: `Dinero` en centavos y `numeric(18,2)`; `timestamptz` para instantes y
  `date` para la fecha hotelera; textos con largo máximo en el esquema zod y en la base.
- **Migraciones** hacia adelante y compatibles con la versión anterior del código mientras se despliega
  (agregar, copiar, cambiar lectores, y solo después borrar). Las generadas por drizzle-kit corren una
  sola vez (ADR-0003); lo que se escribe a mano (roles, extensiones, políticas) se escribe idempotente.

## 2. Rendimiento y escalabilidad

| Tema | Regla |
| --- | --- |
| Índices | Toda consulta de lista o filtro sobre tablas de negocio con RLS tiene un índice que empieza por `empresa_id` (y `sede_id` si filtra por sede); los únicos ya lo exigen por ADR-0005. No aplica a búsquedas por llave primaria ni a las de plataforma que ocurren antes de conocer la empresa (sesiones, outbox). Se revisa con `EXPLAIN (ANALYZE, BUFFERS)` en la prueba de integración o en el PR |
| Listas | Siempre con tope de página en el esquema; nunca listas sin límite ni `OFFSET` sobre tablas que crecen. La forma del cursor en el contrato (keyset con cursor opaco es la recomendada) se fija con un ADR, como precisión de ADR-0008, en la primera historia con una lista paginada |
| N+1 | Prohibido consultar dentro de un ciclo. Se carga en lote (`IN`, `JOIN` o `= ANY($1)`) |
| Columnas | Se seleccionan las que se usan; nada de `select *` hacia la API |
| Transacciones | Cortas y sin llamadas de red adentro. Lo externo (CONTA, Wompi, correo) se registra como evento en la outbox **dentro** de la transacción y se despacha después del commit (ADR-0009) |
| Concurrencia | Lo que dos recepcionistas pueden tocar a la vez (habitación, folio, caja) usa versión optimista o `SELECT … FOR UPDATE` en el orden fijo de las filas, y la prueba lo demuestra con dos transacciones |
| Idempotencia | Repetir una petición que crea, cobra o factura no duplica nada. Por defecto, con ids generados antes de guardar y `UNIQUE(empresa_id, id)`, como ya hace el registro; donde haya que repetir la misma respuesta (cobros, cierre de caja), con llave de idempotencia. El mecanismo del contrato se fija con un ADR en la primera historia de cobro |
| Presupuesto | p95 menor a 300 ms en lecturas y 600 ms en escrituras del día a día con 50 habitaciones y un año de datos. Lo que tarde más va a una tarea en cola y la pantalla muestra su avance |
| Conexiones | Pool acotado (Neon), consultas con `statement_timeout`; nada mantiene una conexión mientras espera la red |
| Caché | Solo con invalidación clara (catálogo, configuración de sede). Nunca datos de un hotel en una caché compartida sin `empresa_id` en la llave |

## 3. Seguridad en la lógica

- Autorización por rol y sede además de RLS: cada ruta con sesión declara `@Requiere(permiso)` o `@SoloSesion()` y la guarda global la resuelve en cada petición (ADR-0013).
  La prueba cubre el rol que no debe poder.
- Respuestas sin datos de más: el esquema de salida lista los campos; nunca se devuelve la fila entera.
- Errores esperables como `Resultado` con un código estable; el cliente decide el mensaje.
- Límite de tamaño en cada entrada (cuerpo, listas, textos) y tope de frecuencia en lo público.

## 4. Operación

- Registro estructurado con id de correlación, empresa y caso de uso; sin datos personales, secretos ni
  tokens (Ley 1581).
- Cada integración registra intentos, resultado y siguiente reintento; lo que agota reintentos queda
  visible en la consola, no solo en un log.
- Cada tarea periódica (purga, cierre, informes) es idempotente, se puede correr dos veces sin daño y
  reporta lo que hizo.
