# Agentes y cuándo intervienen

Los agentes están definidos en `.claude/agents/` y cualquier sesión de Claude Code los puede usar.

| Agente | Cuándo | Qué entrega |
| --- | --- | --- |
| `arquitecto` | Al diseñar una historia y antes de abrir el PR | Hallazgos de capas, módulos y responsabilidad única; propuesta de ADR si hace falta |
| `qa` | Antes de abrir el PR | Mapa criterio de aceptación → prueba, pruebas faltantes escritas, resultado de `pnpm verificar` |
| `seguridad-atacante` | En cada cambio, antes de fusionar | Hallazgos priorizados con forma de explotarlos y corrección |

Flujo por historia:

1. El agente principal implementa la historia en su rama.
2. `arquitecto` y `qa` revisan en paralelo; sus hallazgos se corrigen.
3. `seguridad-atacante` revisa el diff final. Críticos y altos se corrigen en el mismo PR; medios y bajos
   se corrigen o quedan como issue con `area:seguridad`.
4. El PR resume qué encontró cada agente y qué se corrigió.

Además del agente, el CI corre en cada PR CodeQL, gitleaks, `pnpm audit` y la revisión de dependencias nuevas.
