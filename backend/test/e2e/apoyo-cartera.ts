import { vi } from 'vitest';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { pesos, RESERVA } from '../unitarias/folios/folios-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';

/** Una página del estado de cuenta (#101): una retención y las cuentas que se le pasaron. */
const comun = {
  ...{ id: uuid(1), sedeId: SEDE_1, monto: pesos(1_000n) },
  ...{ registradoEn: new Date('2026-12-22T17:00:00.123Z'), registradoPor: uuid(5) },
};
export const RENGLON = {
  ...{ ...comun, clase: 'cuenta' as const, reservaId: RESERVA, cuenta: 1 },
  deshecho: {
    ...{ en: new Date('2026-12-23T17:00:00Z'), por: uuid(6) },
    motivo: 'empresa-no-acepta' as const,
  },
};
const RETUVO = {
  ...{ ...comun, clase: 'retencion' as const, retencion: 'reteica' as const, deshecho: null },
};
export const deCompania = vi.fn(() =>
  Promise.resolve({
    renglones: [RETUVO, ...Array.from({ length: 50 }, () => RENGLON)],
    ...{ saldo: pesos(51_000n), saldoEnSede: pesos(50_000n), saldoDelHotel: pesos(60_000n) },
  }),
);
