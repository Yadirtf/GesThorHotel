import { Link } from '@tanstack/react-router';

import { clasesEnlaceSecundario } from './enlace-boton';

/** A lo que debe una empresa, con sus cuentas y sus pagos. */
export const EnlaceEstadoDeCuenta = ({
  companiaId,
  razonSocial,
  texto = 'Estado de cuenta',
}: {
  readonly companiaId: string;
  /** Solo en una lista, para distinguir de cuál es cada enlace. */
  readonly razonSocial?: string;
  readonly texto?: string;
}) => (
  <Link
    to="/empresas/$companiaId/cuenta"
    params={{ companiaId }}
    className={clasesEnlaceSecundario}
    aria-label={razonSocial ? `Estado de cuenta de ${razonSocial}` : undefined}
  >
    {texto}
  </Link>
);
