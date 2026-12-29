import { Dinero } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { LineaDeDeuda } from './linea-de-deuda';
import { SUMA_SEDES } from './textos-estado';
import type { Deudas } from './use-por-cobrar';

/** En la ficha de la empresa: cuánto debe y el camino a su estado de cuenta. */
export function TarjetaCuentaEmpresa({
  deudas: { leidas, error, desactualizada, cargando, reintentar },
  companiaId,
  variasSedes,
  enlace,
}: {
  readonly deudas: Deudas;
  readonly companiaId: string;
  readonly variasSedes: boolean;
  readonly enlace: ReactNode;
}) {
  const suya = leidas?.empresas.find((e) => e.companiaId === companiaId);
  return (
    <Tarjeta aria-labelledby="titulo-cuenta-empresa" className="space-y-3">
      <h2 id="titulo-cuenta-empresa" className="font-titulo text-subtitulo font-semibold">
        Estado de cuenta
      </h2>
      {error ? (
        <p className="text-texto-suave">No pudimos traer cuánto debe.</p>
      ) : !leidas ? (
        <p className="text-texto-suave">Mirando cuánto debe…</p>
      ) : suya || !leidas.hayMas ? (
        <div>
          <p>
            <LineaDeDeuda saldo={suya?.saldo ?? Dinero.cero()} />
          </p>
          {variasSedes ? <p className="text-detalle text-texto-suave">{SUMA_SEDES}</p> : null}
        </div>
      ) : (
        <p className="text-texto-suave">Mira en su estado de cuenta cuánto debe.</p>
      )}
      {error || desactualizada ? (
        <div className="space-y-2">
          {desactualizada ? <p>No pudimos actualizar. Puede haber cambiado.</p> : null}
          <Boton variante="secundario" cargando={cargando} onClick={reintentar}>
            Reintentar
          </Boton>
        </div>
      ) : null}
      {enlace}
    </Tarjeta>
  );
}
