import { exito, fallo } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import type { ServicioCortesias } from '../aplicacion/puertos/servicio-cortesias';
import { ultimoDiaAntesDe } from '../dominio/aviso-modulo';

/** La forma del contrato. El cliente HTTP exige que coincida exactamente. */
const esquemaAvisos = z.object({
  avisos: z.array(
    z.object({
      sedeId: z.string(),
      modulo: z.string(),
      origen: z.enum(['prueba', 'regalo']),
      tipo: z.enum(['por-vencer', 'vencido']),
      venceEn: z.string(),
    }),
  ),
});

export const crearServicioCortesiasHttp = (cliente: ClienteHttp): ServicioCortesias => ({
  async avisos() {
    const r = await cliente.obtener('/api/v1/avisos-de-modulos', esquemaAvisos);
    if (!r.ok) return fallo('sin-avisos');
    return exito(
      r.valor.avisos.map(({ venceEn, ...a }) => ({ ...a, ultimoDia: ultimoDiaAntesDe(venceEn) })),
    );
  },
});
