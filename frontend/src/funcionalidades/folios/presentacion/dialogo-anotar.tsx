import { type ReactNode, useId } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type { ErrorAnotar, Folio } from '../dominio/folio';
import { AvisoIntento } from './aviso-intento';
import type { TextoAviso } from './textos-anotar';
import type { Que } from './textos-intento';
import type { Anotar, Pedido } from './use-anotar';

/** Lo que ya no se arregla cambiando lo escrito. */
const SIN_ARREGLO: ReadonlySet<string> = new Set([
  'no-admite-consumos',
  'id-en-uso',
  'llena',
  'ya-anulado',
  'reparto-cambio',
  'reparto-tope',
  'pide-autorizacion',
  'no-encontrada',
  'sin-permiso',
  'pide-contrasena',
]);

interface PropiedadesDialogoAnotar<P extends Pedido> {
  readonly que: Que;
  readonly titulo: string;
  readonly deQuien: string;
  readonly pie: string;
  readonly boton: string;
  readonly enviando: string;
  readonly anotar: Anotar<P>;
  readonly folio: Folio;
  /** Ya no hay nada que anotar: se dice en vez del formulario. */
  readonly yaNo?: TextoAviso | null;
  /** Quita algo en vez de anotarlo. */
  readonly peligro?: boolean;
  /** false: falta algo por escribir, y no mandó nada. */
  readonly alEnviar: () => boolean;
  readonly children: ReactNode;
}

/** Marco de los formularios de la cuenta: el botón dice el valor, porque lo anotado no se edita. */
export function DialogoAnotar<P extends Pedido>({
  anotar: { cerrar, intento, duda, ...anotar },
  que,
  folio,
  yaNo = null,
  peligro = false,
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
            <Boton
              type="submit"
              form={id}
              variante={peligro ? 'peligro' : 'primario'}
              cargando={anotar.enviando}
            >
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
        <QuePaso {...{ que, error, duda, folio }} yaNo={terminal ? yaNo : null} />
        {terminal ? null : (
          <Preguntas fijas={duda || anotar.enviando} pie={textos.pie}>
            {children}
          </Preguntas>
        )}
      </form>
    </Dialogo>
  );
}

/** Lo que se pregunta; fijas: ya se mandó, y se reintenta lo mismo. */
const Preguntas = ({
  fijas,
  pie,
  children,
}: {
  readonly fijas: boolean;
  readonly pie: string;
  readonly children: ReactNode;
}) => (
  <>
    <fieldset disabled={fijas} className="min-w-0 space-y-5">
      {children}
    </fieldset>
    <p className="text-detalle text-texto-suave">{pie}</p>
  </>
);

const QuePaso = ({
  yaNo,
  error,
  ...de
}: Omit<Parameters<typeof AvisoIntento>[0], 'error'> & {
  readonly error: ErrorAnotar | null;
  readonly yaNo: TextoAviso | null;
}) =>
  yaNo ? (
    <Aviso tono="info" titulo={yaNo.titulo}>
      <p>{yaNo.detalle}</p>
    </Aviso>
  ) : (
    error && <AvisoIntento {...de} error={error} />
  );
