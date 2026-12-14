# Agentes y cuándo intervienen

Los agentes están definidos en `.claude/agents/` y cualquier sesión de Claude Code los puede usar.

| Agente | Cuándo | Qué entrega |
| --- | --- | --- |
| `arquitecto` | Al diseñar una historia y antes de abrir el PR | Hallazgos de capas, módulos y responsabilidad única; propuesta de ADR si hace falta |
| `qa` | Antes de abrir el PR | Mapa criterio de aceptación → prueba, pruebas faltantes escritas, resultado de `pnpm verificar` |
| `pruebas` | En cada historia, antes de abrir el PR | Batería ejecutada por capa (dominio, integración con aislamiento, API y contrato, navegador con Playwright y axe), capturas y fallos reproducibles |
| `ux` | En toda historia que toque el frontend, antes de abrir el PR | Fricciones priorizadas en celular y escritorio, accesibilidad WCAG 2.2 AA y corrección concreta |
| `seguridad-atacante` | En cada cambio, antes de fusionar | Hallazgos priorizados con forma de explotarlos y corrección |

Flujo por historia:

1. El agente principal implementa la historia en su rama.
2. `arquitecto`, `qa`, `pruebas` y, si hay frontend, `ux` revisan en paralelo; sus hallazgos se corrigen
   (los bloqueantes y altos de `ux` en el mismo PR).
3. `seguridad-atacante` revisa el diff final. Críticos y altos se corrigen en el mismo PR; medios y bajos
   se corrigen o quedan como issue con `area:seguridad`.
4. El PR resume qué encontró cada agente y qué se corrigió.

Además del agente, el CI corre en cada PR CodeQL, gitleaks, `pnpm audit` y la revisión de dependencias nuevas.
