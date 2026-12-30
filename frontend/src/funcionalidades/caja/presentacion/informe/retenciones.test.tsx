import { Dinero } from '@gesthor/dominio';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { Retenciones } from './retenciones';

afterEach(cleanup);

it('sin el NIT, que soporte no recibe, no escribe «null» (#118)', () => {
  const retencion = {
    empresa: { companiaId: 'c1', nit: null, razonSocial: 'Viajes del Sur SAS' },
    retencion: 'reteica' as const,
    persona: null,
    cuantas: 1,
    vigente: Dinero.cero(),
    anulado: Dinero.cero(),
  };
  render(<Retenciones retenciones={[retencion]} hayMas={false} />);
  expect(screen.getByRole('listitem')).toHaveTextContent('Viajes del Sur SAS');
  expect(screen.getByRole('listitem')).not.toHaveTextContent(/NIT|null/);
});
