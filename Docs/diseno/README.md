# Sistema de diseño de GesThorHotel

Este documento dice cómo se ve y cómo se siente GesThorHotel. Cualquier pantalla nueva lo sigue; el agente
`disenador-ui` la diseña con él antes de programarla y la revisa con capturas antes del PR.

- [Patrones de pantalla](patrones-pantallas.md): acceso, encabezado, estados, listas y tableros.
- [Patrones de formulario](patrones-formularios.md): qué se pide, cómo se agrupa, cómo se valida y cómo se envía.

El código vive en `frontend/src/compartido/ui` (componentes) y `frontend/src/app/estilos` (tokens).

## 1. Principios

1. **El hotel no espera.** Cada tarea frecuente se hace en el menor número de pasos posible, con una
   mano, en el celular, con interrupciones. Si el sistema puede decidir algo solo, lo decide.
2. **Calma y confianza.** Un hotel maneja dinero y datos de huéspedes: la interfaz se ve ordenada,
   cálida y seria. Nada parpadea, nada grita; el color fuerte se reserva para la acción principal y para
   lo que de verdad requiere atención.
3. **Nada genérico.** Cada pantalla tiene un propósito escrito en una frase, una acción principal y
   textos pensados para el hotel colombiano. Si una pantalla podría ser de cualquier sistema, no está lista.
4. **Nunca se pierde lo escrito.** Ni con un error, ni al volver atrás, ni con la red caída.
5. **Accesible por defecto.** WCAG 2.2 AA en claro, oscuro y modo guiado. No es una revisión al final:
   los componentes ya lo traen y nadie los reemplaza con HTML suelto.
6. **Cada dato se justifica.** Una pantalla no pide ni muestra nada que el negocio no use hoy o que la
   historia no necesite. Si un dato pertenece a otra historia (inventario, plan, facturación), se pide allá.

## 2. Lenguaje visual

| Elemento | Decisión | Dónde |
| --- | --- | --- |
| Color | Verde selva (primario), terracota (acento y foco), arena (fondos). Solo tokens semánticos (`bg-superficie`, `text-texto-suave`...); la paleta cruda solo en ilustraciones | `tema.css`, `paleta.css` |
| Contraste | Texto 4,5:1 y bordes de control 3:1 en claro y oscuro, comprobado por prueba | `contraste.test.ts` |
| Tipografía | Inter para la interfaz (cifras tabulares con `tabular-nums` en tarifas, folios y fechas); Fraunces solo en títulos (`font-titulo`). Servidas desde el propio dominio | `forma.css`, `app.tsx` |
| Escala | `text-display` (portadas), `text-titulo` (h1), `text-subtitulo` (h2), `text-cuerpo`, `text-detalle` (ayudas), `text-etiqueta` (antetítulos en mayúscula). No se usan tallas sueltas (`text-[17px]`) | `forma.css` |
| Radios | `rounded-control` (campos y botones), `rounded-tarjeta`, `rounded-panel` | `forma.css` |
| Elevación | `shadow-reposo` (campos, tarjetas pequeñas), `shadow-elevada` (tarjetas y botón principal), `shadow-flotante` (menús y diálogos). En oscuro la elevación es un borde claro | `forma.css` |
| Movimiento | Respuesta en 150 ms con `ease-salida`; aparición con `animate-aparecer`; carga con `animate-brillo`. Todo se apaga con `prefers-reduced-motion` | `forma.css`, `global.css` |
| Iconos | Un solo estilo de trazo (`Icono`). Siempre acompañan un texto; un icono solo necesita `titulo` o `aria-label` | `iconos.tsx` |
| Densidad | Estándar y guiada (controles de 56 px, texto de 19 px). Todo control usa `--altura-control` | `densidad.css` |

## 3. Componentes

Una pantalla se arma con estas piezas. Si falta una, se agrega aquí con su prueba y su caso de axe,
no se improvisa dentro de una funcionalidad.

| Componente | Para qué |
| --- | --- |
| `Pagina` | Marco de toda pantalla de trabajo: ancho (`angosta`, `normal`, `ancha`) y ritmo vertical |
| `DisposicionAcceso` | Registro, entrar y recuperar: panel de marca en escritorio, solo el formulario en celular |
| `EncabezadoPagina` | Antetítulo, h1, frase de propósito y acción principal |
| `Tarjeta` | Agrupa contenido relacionado |
| `SeccionFormulario`, `FilaCampos` | Grupo de campos con título numerado y frase de por qué se piden |
| `Campo`, `CampoContrasena`, `CampoSeleccion` | Controles con etiqueta, ayuda y error enlazados. Una fecha es `Campo type="date"`: abre el calendario del celular |
| `CampoDinero` | Pesos enteros: teclado numérico y puntos de miles mientras se escribe. El valor es texto, nunca `number` |
| `BarraAcciones`, `ProgresoFormulario` | Pie del formulario, fijo en formularios largos, con cuánto falta |
| `Boton` (`cargando`) | Acciones; `cargando` bloquea el doble envío sin quitar el foco |
| `Aviso`, `InsigniaEstado` | Mensajes y estados con icono y texto, nunca solo color |
| `EstadoVacio`, `Esqueleto`, `EsqueletoTexto` | Sin datos e información en camino |
| `Tabla`, `Dialogo` | Listas y confirmaciones |
| `HojaInferior` | Opciones en el celular, al alcance del pulgar; se cierra con «Cerrar», Escape o tocando fuera |

## 4. Redacción

- Español de Colombia, tuteo, frases cortas. Sin jerga técnica: «No pudimos guardar», no «Error 500».
- El botón dice lo que pasa: «Registrar mi hotel», «Hacer check-in», nunca «Enviar» ni «Aceptar».
- Mientras ocurre, en gerundio: «Registrando tu hotel…». Al terminar, qué pasó y qué sigue.
- El error dice cómo corregir: «Escribe el NIT sin el dígito de verificación», no «NIT inválido».
- El mismo concepto se llama igual en toda la app (huésped, cuenta, sede, check-in). «Folio» queda en el código: en pantalla es «la cuenta».
