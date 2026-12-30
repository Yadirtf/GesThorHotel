import { z } from 'zod';

const fecha = z.string('Elige la fecha').max(10, 'Elige una fecha válida');
/** Los dos días de un informe. Si existen y en qué orden lo dice el dominio. */
export const esquemaPeriodo = z.strictObject({ desde: fecha, hasta: fecha });
export type ConsultaPeriodo = z.output<typeof esquemaPeriodo>;
