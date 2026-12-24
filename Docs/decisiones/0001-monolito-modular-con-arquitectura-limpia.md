# ADR-0001: Monolito modular con arquitectura limpia

- Estado: aceptada (2026-12-06, Inge)
- Contexto: el PMS tiene 16 módulos y lo desarrollan una o dos personas. Inge pidió inicialmente microservicios.

## Decisión

Un núcleo NestJS desplegable como una sola unidad, dividido en módulos con fronteras verificadas en CI.
Cada módulo tiene dominio, aplicación, infraestructura y presentación, y solo se comunica por su `index.ts`
o por eventos. Lo que sale del hotel (pagos, webhooks, notificaciones, TRA, archivos) irá en Workers de
Cloudflare. CONTA es un servicio externo.

## Alternativas

| Opción                         | Por qué no                                                                                            |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Microservicios desde el inicio | Multiplica pipelines, bases y transacciones distribuidas entre reserva y folio sin beneficio real hoy |
| Monolito sin fronteras         | Rápido al inicio, imposible de separar después                                                        |

## Consecuencias

- Un módulo se separa en servicio solo con un ADR y datos (carga, equipo, despliegue).
- dependency-cruiser hace fallar el CI si un módulo entra a los archivos internos de otro.
