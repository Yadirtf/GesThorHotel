import { type ReactNode, useId } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type { Folio, PedidoDeConsumo, PedidoDePago } from '../dominio/folio';
import { AvisoIntento } from './aviso-intento';
import type { Anotar } from './use-anotar';

/** Lo que ya no se arregla cambiando lo escrito. */
const SIN_ARREGLO: ReadonlySet<string> = new Set([
  'no-admite-consumos',
  'id-en-uso',
  'llena',
  'no-encontrada',
  'sin-permiso',
  'pide-contrasena',
]);

interface PropiedadesDialogoAnotar<P extends PedidoDeConsumo | PedidoDePago> {
  readonly que: 'consumo' | 'pago';
  readonly titulo: string;
  readonly deQuien: string;
  readonly pie: string;
  readonly boton: string;
  readonly enviando: string;
  readonly anotar: Anotar<P>;
  readonly folio: Folio;
  /** Ya no hay nada que anotar: se dice en vez del formulario. */
  readonly yaNo?: string | null;
  /** false: falta algo por escribir, y no mandó nada. */
  readonly alEnviar: () => boolean;
  readonly children: ReactNode;
}

/** Marco de los dos formularios de la cuenta: el botón dice el valor, porque lo anotado no se edita. */
export function DialogoAnotar<P extends PedidoDeConsumo | PedidoDePago>({
  anotar: { cerrar, intento, duda, ...anotar },
  que,
  folio,
  yaNo = null,
  children,
  ...textos
}: PropiedadesDialogoAnotar<P>) {
  const id = useId();
  const error = intento?.error ?? null;
  const seguro = !duda && !anotar.enviando;
  const terminal = seguro && (yaNo !== null || (error !== null && SIN_ARREGLO.has(error)));
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      bloqueado={anotar.enviando}
      titulo={textos.titulo}
      descripcion={textos.deQuien}
      acciones={
        <>
          <Boton variante="secundario" disabled={anotar.enviando} onClick={cerrar}>
            Volver
          </Boton>
          {terminal ? null : (
            <Boton type="submit" form={id} cargando={anotar.enviando}>
              {anotar.enviando ? textos.enviando : duda ? 'Reintentar' : textos.boton}
            </Boton>
          )}
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-5"
        onSubmit={(evento) => {
          evento.preventDefault();
          if (duda && intento) anotar.enviar(intento.pedido);
          else if (!textos.alEnviar()) enfocarPrimerError(evento.currentTarget);
        }}
      >
        {terminal && yaNo ? (
          <YaNo titulo={yaNo} />
        ) : error ? (
          <AvisoIntento {...{ que, error, duda, folio }} />
        ) : null}
        {terminal ? null : (
          <>
            <fieldset disabled={duda || anotar.enviando} className="min-w-0 space-y-5">
              {children}
            </fieldset>
            <p className="text-detalle text-texto-suave">{textos.pie}</p>
          </>
        )}
      </form>
    </Dialogo>
  );
}

const YaNo = ({ titulo }: { readonly titulo: string }) => (
  <Aviso tono="info" titulo={titulo}>
    <p>Lo registró otro equipo. No se anotó nada más.</p>
  </Aviso>
);
