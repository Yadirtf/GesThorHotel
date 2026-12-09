// colas-solo-en-eventos: un módulo encola directo en BullMQ, saltándose la outbox transaccional.
import { Queue } from 'bullmq';

export const cola = new Queue('eventos');
