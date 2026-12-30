import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { sePuedeRetirar } from '../dominio/cliente';
import { type Hotel, hoyEnColombia, type ModuloDeSede } from '../dominio/cortesia';
import { nombreModulo, textoModulo } from './textos-clientes';
import type { PorRetirar } from './use-retirar';

type Sede = Hotel['sedes'][number];

/** Qué tiene o tuvo cada sede. Lo que se dio gratis se puede retirar; lo pagado, no. */
export function SedesCliente({
  sedes,
  accion,
  alRetirar,
}: {
  readonly sedes: readonly Sede[];
  readonly accion: ReactNode;
  readonly alRetirar: (cual: PorRetirar) => void;
}) {
  return (
    <Tarjeta aria-labelledby="titulo-sedes" className="space-y-5">
      <h2 id="titulo-sedes" className="font-titulo text-subtitulo font-semibold">
        Módulos por sede
      </h2>
      {sedes.length === 0 ? (
        <p className="text-texto-suave">
          Este hotel no tiene sedes activas. Cuando active una, podrás darle un módulo.
        </p>
      ) : (
        <ul className="divide-y divide-borde">
          {sedes.map((sede) => (
            <li key={sede.sedeId} className="space-y-2 py-3 first:pt-0 last:pb-0">
              <h3 className="font-semibold break-words">{sede.nombre}</h3>
              {sede.modulos.length === 0 ? (
                <p className="text-texto-suave">Solo lo que trae todo hotel</p>
              ) : (
                <ul className="space-y-4 sm:space-y-2">
                  {sede.modulos.map((m) => (
                    <FilaModulo key={m.modulo} modulo={m} sede={sede} alRetirar={alRetirar} />
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {accion}
    </Tarjeta>
  );
}

function FilaModulo({
  modulo,
  sede,
  alRetirar,
}: {
  readonly modulo: ModuloDeSede;
  readonly sede: Sede;
  readonly alRetirar: (cual: PorRetirar) => void;
}) {
  const nombre = nombreModulo(modulo.modulo);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:min-h-(--altura-control)">
      <p className="min-w-0">
        {nombre}: <span className="text-texto-suave">{textoModulo(modulo, hoyEnColombia())}</span>
      </p>
      {sePuedeRetirar(modulo) ? (
        <Boton
          variante="secundario"
          aria-label={`Retirar ${nombre} de ${sede.nombre}`}
          onClick={() => {
            alRetirar({ modulo, sede });
          }}
        >
          Retirar
        </Boton>
      ) : null}
    </li>
  );
}
