import { textoNit } from '@/compartido/ui/texto-nit';
import { Boton } from '@/compartido/ui/boton';

import type { Huesped } from '../dominio/huespedes';
import type { AutorizacionLista } from './con-autorizacion';
import { NuevaAutorizacion } from './nueva-autorizacion';
import type { CompaniaElegida, useCompania } from './use-compania';

const TEXTOS = { guardar: 'Guardar y asociar', cancelar: 'Seguir sin empresa' };

/** Lo que autorizó antes no incluía la empresa: se le lee el texto nuevo y, si acepta, se guardan las dos cosas. */
export function PermisoCompania({
  huesped,
  elegida,
  autorizacion,
  claseEnlace,
  compania: { abrir, cancelar, autorizada },
}: {
  readonly huesped: Huesped;
  readonly elegida: CompaniaElegida;
  readonly autorizacion: AutorizacionLista;
  readonly claseEnlace: string;
  readonly compania: Pick<ReturnType<typeof useCompania>, 'abrir' | 'cancelar' | 'autorizada'>;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold break-words">{elegida.razonSocial}</p>
          <p className="text-texto-suave tabular-nums">{textoNit(elegida.nit)}</p>
        </div>
        <Boton
          variante="secundario"
          aria-label={`Cambiar ${elegida.razonSocial} por otra empresa`}
          onClick={abrir}
        >
          Cambiar
        </Boton>
      </div>
      <p>
        <strong className="font-semibold">Falta su permiso para guardar la empresa.</strong> Lo que
        autorizó antes no la incluía. Léele el texto nuevo.
      </p>
      <NuevaAutorizacion
        huesped={huesped}
        autorizacion={autorizacion}
        claseEnlace={claseEnlace}
        textos={TEXTOS}
        alCancelar={cancelar}
        alLograr={autorizada}
      />
    </>
  );
}
