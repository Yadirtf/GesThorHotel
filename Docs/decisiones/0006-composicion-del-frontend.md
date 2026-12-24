# ADR-0006: Composición del frontend por descriptor descubierto y rutas por archivo

- Estado: aceptada (2026-12-08, historia #50, PR 134).
- Amplía la regla de composición de `Docs/arquitectura/arquitectura-limpia.md` para el frontend.

## Contexto

Vienen 16 módulos. Con la composición anterior, `app/dependencias.ts`, `app/proveedores/proveedor-dependencias.tsx`
y `app/enrutador/enrutador.tsx` sumaban líneas con cada funcionalidad: archivos centrales que crecen
sin límite y donde chocan los PR.

## Alternativas

|        | Opción                                                               | A favor                                                              | En contra                                                                       |
| ------ | -------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| A      | Arreglo manual de descriptores en `app/`                             | Explícito, no depende de Vite                                        | Una línea por funcionalidad en un archivo central; no cumple #50                |
| **B**  | **`import.meta.glob` descubre `funcionalidades/*/composicion.ts`**   | **Cero ediciones en `app/`**                                         | **Ata el descubrimiento a Vite; la conexión puerto → adaptador sale de `app/`** |
| C      | Glob sobre un archivo por funcionalidad dentro de `app/`             | La composición sigue en `app/`                                       | `app/` gana un archivo por funcionalidad                                        |
| D      | Contenedor de inyección (inversify u otro)                           | Patrón conocido                                                      | Dependencia y complejidad sin ganancia para este tamaño                         |
| **R1** | **Rutas por archivo con `@tanstack/router-plugin` (árbol generado)** | **Una ruta = un archivo, tipos estrictos y code splitting por ruta** | **Código generado y un plugin más en el build**                                 |
| R2     | Rutas en código exportadas por cada funcionalidad                    | Sin generación                                                       | Hay que registrarlas en algún lugar central o perder los tipos                  |

## Decisión

B y R1.

- Cada funcionalidad exporta en `composicion.ts` `funcionalidad = definirFuncionalidad({ nombre, fabrica, Proveedor })`
  (`src/compartido/composicion`). `composicion.ts` conecta sus adaptadores con sus casos de uso.
- `app/` solo aporta los servicios transversales (`ContextoComposicion`: hoy el cliente HTTP), descubre los
  descriptores, los valida (nombre igual a la carpeta, solo `.ts`) y anida los proveedores por nombre.
- Las funcionalidades no se pasan casos de uso entre fábricas: colaboran por su `index.ts` (presentación)
  o por el backend. Los proveedores son independientes entre sí, así que el orden no importa.
- Las páginas viven en `src/app/rutas/`, una por archivo. El elemento de capas `app-rutas` solo deja
  importar `app/`, `compartido/ui` y el `index.ts` de las funcionalidades, nunca su `composicion.ts`.

## Consecuencias

- Agregar una funcionalidad o una página no edita ningún archivo existente de `app/`; solo cambia el
  árbol generado `app/enrutador/arbol-rutas.gen.ts`, que se sube al repositorio y el CI verifica que esté al día.
- El árbol generado es el único archivo que ignoran lint, Prettier y cobertura (ruta exacta).
- `@tanstack/router-plugin` queda fijado a una versión exacta; se actualiza con Dependabot como el resto.
- Todas las funcionalidades entran al paquete inicial (el glob es `eager`); las páginas sí se dividen
  por ruta. Se mide el tamaño del paquete al llegar a 3 o 4 funcionalidades y, si hace falta, se separa
  la fábrica (ligera) del proveedor.
- `Route`, `__root.tsx`, `index.tsx` y `routeTree` quedan en inglés porque los exige TanStack Router.
- Cambiar de Vite obligaría a reemplazar el descubrimiento por la opción A o C.

## Precisión (#153): servicios transversales opcionales

`ContextoComposicion` también lleva servicios transversales que pueden faltar según la configuración, como
`retoHumano` (Cloudflare Turnstile), que vale `null` sin `VITE_TURNSTILE_SITIO`. Su interfaz vive en
`compartido/dominio/reto-humano.ts` aunque recibe un elemento del DOM: `compartido/` no tiene capa de
aplicación y la infraestructura no puede importar `ui/`. Si aparecen más puertos compartidos, se crea
`compartido/aplicacion/puertos` con su regla y fixture y se mueven allí.

## Precisión (#68): el menú se declara en el descriptor

- Cada funcionalidad con pantalla propia declara `menu` en su `composicion.ts` (`EntradaMenu`: ruta, texto, icono,
  grupo, orden, permiso, módulo opcional y atajo para Inicio). `app/menu/` junta las entradas, rechaza rutas y lugares
  repetidos y arma con ellas la barra lateral, la hoja del celular y los atajos de Inicio. Una funcionalidad nueva
  aparece sin editar `app/`; lo único que `app/` pone es Inicio.
- `armarMenu` es una función pura de las entradas y la sede activa: primero el permiso, después el módulo. Lo que no se
  contrató no aparece; lo que está en solo lectura sigue en su lugar, marcado y sin atajo.
- `PantallaTrabajo` busca la entrada a la que pertenece la ruta y exige su módulo, así una pantalla no puede olvidarlo.
  Las pantallas que solo crean o cambian pasan `escribe`.
- `compartido/composicion` puede usar los nombres de los iconos de `compartido/ui`: una entrada con un icono que no
  existe no compila.
- Ocultar es comodidad, no seguridad: la API exige permiso y módulo en cada petición. Cuando exista la primera pantalla
  de un módulo opcional, ante un `403 modulo.no_contratado` o `modulo.solo_lectura` llama a `useRefrescarAcceso()`,
  para que el menú se ponga al día sin recargar.
  Ese mismo PR prueba que el `modulo` de cada entrada exista en `@gesthor/catalogo`: mal escrito, no aparecería nunca.
- «Salir» está fuera de las pantallas, así que lo que quede sin guardar se declara con `useSalidaConAviso`
  (`app/navegacion`), que también le pregunta a la persona antes de cerrar la sesión.
