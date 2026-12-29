import { Dinero } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import type { EmpresaQueDebe } from '../dominio/estado-de-cuenta';
import { AvisoDeudas } from './aviso-deudas';
import { LineaDeDeuda } from './linea-de-deuda';
import { SUMA_SEDES } from './textos-estado';
import type { Deudas } from './use-por-cobrar';

/** De la que más debe a la que menos; las que ya pagaron quedan al final, para volver a mirar sus pagos. */
export function ListaDeudoras({
  deudas,
  variasSedes,
  buscaLasDemas = false,
  enlaceCuenta,
}: {
  readonly deudas: Deudas;
  readonly variasSedes: boolean;
  /** Al lado está la lista completa, con su buscador. */
  readonly buscaLasDemas?: boolean;
  readonly enlaceCuenta: (empresa: EmpresaQueDebe) => ReactNode;
}) {
  if (deudas.error) return <AvisoDeudas deudas={deudas} />;
  const { leidas } = deudas;
  if (!leidas) return <CargandoFichas etiqueta="Cargando lo que te deben" />;
  const { empresas, hayMas } = leidas;
  if (empresas.length === 0) {
    return (
      <EstadoVacio
        icono="maletin"
        titulo="Ninguna empresa te debe"
        descripcion="Cuando una quede debiendo una cuenta, aparece aquí con el total."
      />
    );
  }
  const total = empresas.reduce((suma, { saldo }) => suma.sumar(saldo), Dinero.cero());
  return (
    <div className="space-y-3">
      <AvisoDeudas deudas={deudas} />
      {hayMas ? (
        <p>
          Estas son las 100 que más te deben.
          {buscaLasDemas ? ' Las demás búscalas en Activas.' : null}
        </p>
      ) : (
        <div>
          <p className="font-semibold tabular-nums">
            {total.esCero() ? 'Ninguna te debe' : `Te deben en total ${textoDinero(total)}`}
          </p>
          {variasSedes ? <p className="text-detalle text-texto-suave">{SUMA_SEDES}</p> : null}
        </div>
      )}
      <ListaFichas etiqueta="Lo que debe cada empresa">
        {empresas.map((e) => (
          <Ficha
            key={e.companiaId}
            titulo={e.razonSocial}
            detalles={[<LineaDeDeuda key="debe" saldo={e.saldo} />]}
            accion={enlaceCuenta(e)}
          />
        ))}
      </ListaFichas>
    </div>
  );
}
