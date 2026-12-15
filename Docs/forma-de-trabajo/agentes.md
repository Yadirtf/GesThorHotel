# Agentes y cuándo intervienen

Los agentes están definidos en `.claude/agents/` y cualquier sesión de Claude Code los puede usar.

| Agente | Cuándo | Qué entrega |
| --- | --- | --- |
| `disenador-ui` | Al empezar toda historia con frontend y antes de abrir el PR | Ficha de cada pantalla (propósito, datos justificados, disposición, componentes, estados y textos) y revisión visual con capturas contra `Docs/diseno/` |
| `ingeniero-backend` | Al diseñar toda historia con backend y antes de abrir el PR | Lógica, modelo de datos (sin datos duplicados ni injustificados), consultas e índices, concurrencia, idempotencia y operación contra `Docs/arquitectura/estandar-backend.md` |
| `arquitecto` | Al diseñar una historia y antes de abrir el PR | Hallazgos de capas, módulos y responsabilidad única; propuesta de ADR si hace falta |
| `qa` | Antes de abrir el PR | Mapa criterio de aceptación → prueba, pruebas faltantes escritas, resultado de `pnpm verificar` |
| `pruebas` | En cada historia, antes de abrir el PR | Batería ejecutada por capa (dominio, integración con aislamiento, API y contrato, navegador con Playwright y axe), capturas y fallos reproducibles |
| `ux` | En toda historia que toque el frontend, antes de abrir el PR | Fricciones priorizadas en celular y escritorio, accesibilidad WCAG 2.2 AA y corrección concreta |
| `seguridad-atacante` | En cada cambio, antes de fusionar | Hallazgos priorizados con forma de explotarlos y corrección |

Flujo por historia:

1. **Diseño antes de programar.** Si hay frontend, `disenador-ui` entrega la ficha de cada pantalla; si
   hay backend, `ingeniero-backend` entrega la lógica, el modelo de datos y las consultas. Ambos
   justifican cada dato frente al backlog: lo que pertenece a otra historia no se pide ni se guarda aquí.
2. El agente principal implementa la historia en su rama siguiendo esas fichas.
3. `arquitecto`, `qa`, `pruebas`, `ingeniero-backend` (si hay backend) y, si hay frontend, `disenador-ui`
   y `ux` revisan en paralelo; sus bloqueantes y altos se corrigen en el mismo PR.
4. `seguridad-atacante` revisa el diff final. Críticos y altos se corrigen en el mismo PR; medios y bajos
   se corrigen o quedan como issue con `area:seguridad`.
5. El PR resume qué encontró cada agente y qué se corrigió.

Además del agente, el CI corre en cada PR CodeQL, gitleaks, `pnpm audit` y la revisión de dependencias nuevas.
