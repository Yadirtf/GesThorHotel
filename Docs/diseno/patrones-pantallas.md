# Patrones de pantalla

## Anatomía de una pantalla de trabajo

```
Barra superior (marca · sede · preferencias · cuenta) fija, translúcida
Menú                 a la izquierda desde 1024 px; en pantallas menores, el botón «Menú» abre una hoja
Pagina
  EncabezadoPagina   antetítulo · h1 · frase · [acción principal]
  Contenido          tarjetas, tabla o formulario
  BarraAcciones      solo si hay formulario
```

- Un solo `h1` por pantalla, dentro de `EncabezadoPagina`. Las secciones usan `h2`.
- Una sola acción principal (`Boton` primario) visible a la vez. Las demás son secundarias o fantasma.
- El ancho sigue al contenido: formularios y lectura en `angosta`, tableros y tablas en `ancha`.
- En el celular, la acción principal queda al alcance del pulgar (abajo) y nada exige zoom ni
  desplazamiento horizontal a 320 px.

## Menú e Inicio

- Cada funcionalidad declara su entrada en `composicion.ts`: un sustantivo corto («Tarifas»), su grupo y su permiso.
  Los títulos de grupo solo salen con cinco opciones o más.
- La persona ve lo que su rol permite y su hotel tiene. Lo que no contrató no aparece ni se anuncia; lo que se apagó
  sigue en su lugar con «Solo lectura».
- Inicio pregunta qué va a hacer y ofrece hasta cuatro tareas, con verbo («Cambiar precios»). No repite el menú.
- A quien solo ve lo suyo en una pantalla (la camarera), Inicio la lleva directo a su lista, en modo guiado y sin «Inicio»
  en el menú. Se decide por permisos, no por el nombre del rol.
- Mientras a la sede le falte algo para recibir reservas, Inicio abre con «Prepara {sede}»: pasos que se marcan solos con
  lo que ya existe y una sola acción principal, la que toca. Se puede dejar para después y, completa, no vuelve a salir.
- Una dirección de un módulo apagado explica qué pasa y qué hacer; nunca un error ni una pantalla vacía.
- Sin menú en entrar, registro, invitación, elegir sede y la portada.

## Acceso (registro, entrar, recuperar)

`DisposicionAcceso`: panel de marca a la izquierda en escritorio con un lema y tres beneficios para el
hotel (no funciones del sistema); en el celular solo el formulario. Foco inicial en el primer campo vacío.

## Estados: toda vista que carga datos tiene los cuatro

| Estado | Patrón |
| --- | --- |
| Cargando | `Esqueleto` con la forma y el alto del contenido final (nada salta) y `aria-busy` en el contenedor |
| Vacío | `EstadoVacio`: qué verá aquí, por qué aún no hay nada y el botón de la primera acción |
| Error | `Aviso` de peligro con qué pasó en palabras del hotel y **Reintentar**; lo ya cargado sigue visible |
| Éxito | Confirma lo hecho (`Aviso` de éxito o la tarjeta de `RegistroExitoso`), toma el foco y ofrece el siguiente paso |

## Acciones destructivas o irreversibles

Anular un cargo, cerrar el día, emitir una factura: `Dialogo` que nombra exactamente lo que pasará
(«Se anulará el cargo de $45.000 de la cuenta de la reserva 1203»), botón con el verbo (`peligro`) y cancelar como
opción segura por defecto. Lo que se puede deshacer no pide confirmación: se hace y se ofrece deshacer.

## Listas y tablas

`Tabla` con encabezados visibles, cifras alineadas a la derecha con `tabular-nums`, dinero con
separador de miles y sin decimales cuando son cero, fechas `dd/mm/aaaa`. En el celular, cada fila
se vuelve una tarjeta con lo esencial; nunca una tabla con desplazamiento horizontal para una tarea diaria.

## Tableros

Primero lo que el turno necesita ahora (llegadas, salidas, habitaciones sucias, caja abierta), con el
número grande y la acción al lado. Los gráficos van debajo y siguen la guía de visualización.
