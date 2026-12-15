# Instrucciones para agentes en GesThorHotel

Responde y documenta en español.

Antes de trabajar, lee:

- `Docs/arquitectura/arquitectura-limpia.md`: capas, reglas de dependencia y estructura. No se rompen sin un ADR.
- `Docs/forma-de-trabajo/scrum.md`: cómo se organizan épicas, historias, sprints y dependencias en GitHub Issues, y la Definición de Hecho.
- `Docs/forma-de-trabajo/agentes.md`: qué agente revisa qué y cuándo.
- `Docs/diseno/` si la historia toca pantallas: principios, lenguaje visual, patrones de pantalla y de formulario.
- `Docs/arquitectura/estandar-backend.md` si toca el backend: lógica, modelo de datos, rendimiento y operación.
- La issue de la historia en la que trabajas y las issues de las que depende.

Reglas que nunca se negocian:

- El dominio no importa frameworks, ORM, HTTP ni SDKs. El CI lo verifica (dependency-cruiser en backend, eslint-plugin-boundaries en frontend).
- Archivos pequeños de responsabilidad única: máximo 200 líneas por archivo.
- Dinero con tipo exacto (`Dinero`, bigint en centavos; `numeric(18,2)` en PostgreSQL); nunca `float`, `number` ni `parseFloat`.
- Folios, cargos y documentos fiscales no se editan ni se borran: se anulan con un movimiento inverso auditado.
- Toda tabla de negocio lleva `empresa_id` (y `sede_id` cuando aplica) con Row Level Security y prueba de aislamiento.
- Llamadas a CONTA, Wompi, MinCIT y canales en cola, idempotentes y con registro de intentos.
- Sin secretos ni certificados en código, logs o commits. Lo que empieza por `VITE_` es público.
- El repositorio CONTA no se toca desde aquí: es otro producto que se desarrolla en paralelo.

Cada dato que una historia pide o guarda se justifica frente al backlog: nada genérico, nada duplicado.
Toda pantalla se diseña con `disenador-ui` antes de programarla y todo cambio del backend con `ingeniero-backend`.

Cada cambio pasa por el agente de seguridad (`.claude/agents/seguridad-atacante.md`) y sus hallazgos críticos o altos se corrigen en el mismo PR.

Una historia por PR, con `Cierra #N` en la descripción.
