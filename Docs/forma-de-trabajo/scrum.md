# Cómo trabajamos: Scrum en GitHub Issues

El backlog vive en [GitHub Issues](https://github.com/Yadirtf/GesThorHotel/issues). Este documento dice
cómo leerlo y cómo moverlo.

## Jerarquía

| Nivel | Qué es | Cómo se ve |
| --- | --- | --- |
| Fase | Etapa del roadmap con meta comercial (0 a 4) | Label `fase:N` |
| Épica | Capacidad grande (`EH-xx`), igual que en el documento de diseño | Issue con `tipo:epica`; sus historias aparecen como sub-issues |
| Historia de usuario | Valor entregable en un sprint: «Como… quiero… para…» con criterios de aceptación | Issue con `tipo:historia`, sub-issue de su épica |
| Tarea o spike | Trabajo técnico o investigación acotada | `tipo:tarea` o `tipo:spike` |
| Sprint | Iteración de 2 semanas | Milestone `Sprint N` |

## Dependencias

Cada historia dice de qué depende de dos formas:
- En el texto, sección **Dependencias**: «Depende de #N».
- En la relación nativa de GitHub «Blocked by», que muestra un aviso en la issue mientras la otra siga abierta.

Una historia no entra a un sprint si alguna de sus dependencias no está cerrada o planeada antes en el mismo sprint.
Si se bloquea durante el sprint, lleva `estado:bloqueada` y un comentario con la causa.

## Labels

- `tipo:` epica, historia, tarea, spike, bug.
- `area:` backend, frontend, base-datos, ci-cd, workers, seguridad, ux, integraciones, docs.
- `prioridad:` alta, media, baja.
- `puntos:` 1, 2, 3, 5, 8 (Fibonacci). Una historia de más de 8 puntos se divide.
- `estado:` en-progreso, en-revision, bloqueada.

## Ciclo de un sprint

1. **Planeación** (lunes de inicio): se eligen historias listas (criterios claros, dependencias resueltas) hasta la capacidad.
2. **Trabajo diario**: una rama y un PR por historia, con `Cierra #N`.
3. **Revisión** (viernes de cierre): demo de lo terminado a Inge.
4. **Retrospectiva**: qué mejorar; se anota en el milestone.
5. **Refinamiento**: las épicas de fases futuras se parten en historias antes de planearlas.

## Definición de Listo (para entrar a un sprint)

- Historia con «Como… quiero… para…», criterios de aceptación verificables y estimación.
- Dependencias cerradas o planeadas antes.
- Si toca dinero, datos personales o integraciones, los riesgos están anotados.

## Definición de Hecho

- Cumple todos los criterios de aceptación, cada uno con una prueba que lo demuestra.
- Cada dato que la historia pide, muestra o guarda está justificado frente al backlog; nada duplica lo
  que administra otra historia.
- Si toca el frontend, sigue `Docs/diseno/` y `disenador-ui` y `ux` no dejan hallazgos bloqueantes ni altos.
- Si toca el backend, cumple `Docs/arquitectura/estandar-backend.md` e `ingeniero-backend` no deja
  hallazgos bloqueantes ni altos.
- `pnpm verificar` pasa: lint, reglas de arquitectura, tipos, pruebas (cobertura ≥ 80 %) y build.
- El flujo de Seguridad pasa (CodeQL, gitleaks, auditoría de dependencias).
- El agente de seguridad revisó el cambio y no quedan hallazgos críticos ni altos.
- Tablas nuevas con `empresa_id`, RLS y prueba de aislamiento.
- Documentación y ADR actualizados si cambió una decisión.
- Fusionado a `main` y desplegado por el flujo automático.
