import { type ReactNode, useId } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';

import type { ErrorAnotar, Folio } from '../dominio/folio';
import { AbrirAntes } from './abrir-antes';
import { AvisoIntento } from './aviso-intento';
import type { TextoAviso } from './textos-anotar';
import type { Que } from './textos-intento';
import type { Anotar, Pedido } from './use-anotar';
import { useEnviarConCaja } from './use-enviar-con-caja';

/** Lo que ya no se arregla cambiando lo escrito. */
const SIN_ARREGLO: ReadonlySet<string> = new Set([
  'no-admite-consumos',
  'id-en-uso',
  'llena',
  'ya-anulado',
  'reparto-cambio',
  'reparto-tope',
  'pide-autorizacion',
  'anular-propio',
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
  /** Nada por corregir: se puede abrir la caja y mandar. */
  readonly listo?: boolean;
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
  listo = true,
  children,
  ...textos
}: PropiedadesDialogoAnotar<P>) {
  const id = useId();
  const error = intento?.error ?? null;
  const { caja, faltaCaja, enviar } = useEnviarConCaja(
    { intento, duda, enviar: anotar.enviar },
    { listo, alEnviar: textos.alEnviar },
  );
  const ocupado = anotar.enviando || caja.abriendo;
  const terminal =
    !duda && !anotar.enviando && (yaNo !== null || (error !== null && SIN_ARREGLO.has(error)));
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      bloqueado={ocupado}
      titulo={textos.titulo}
      descripcion={textos.deQuien}
      acciones={
        <Botones
          {...{ ocupado, cerrar, peligro: textos.peligro === true }}
          formulario={id}
          enviar={
            terminal
              ? null
              : textoBoton(textos, {
                  ...{ abriendo: caja.abriendo, enviando: anotar.enviando },
                  ...{ duda, faltaCaja },
                })
          }
        />
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-5"
        onSubmit={(evento) => {
          evento.preventDefault();
          void enviar(evento.currentTarget);
        }}
      >
        <QuePaso {...{ que, error, duda, folio }} yaNo={terminal ? yaNo : null} />
        {faltaCaja ? <AbrirAntes {...{ caja, que }} /> : null}
        {terminal ? null : (
          <Preguntas fijas={duda || ocupado} pie={textos.pie}>
            {children}
          </Preguntas>
        )}
      </form>
    </Dialogo>
  );
}

const Botones = ({
  formulario,
  enviar,
  peligro,
  ocupado,
  cerrar,
}: {
  readonly formulario: string;
  /** null: ya no hay nada que mandar. */
  readonly enviar: string | null;
  readonly peligro: boolean;
  readonly ocupado: boolean;
  readonly cerrar: () => void;
}) => (
  <>
    <Boton variante="secundario" disabled={ocupado} onClick={cerrar}>
      Volver
    </Boton>
    {enviar ? (
      <Boton
        type="submit"
        form={formulario}
        variante={peligro ? 'peligro' : 'primario'}
        cargando={ocupado}
      >
        {enviar}
      </Boton>
    ) : null}
  </>
);

function textoBoton(
  { boton, enviando }: Pick<PropiedadesDialogoAnotar<Pedido>, 'boton' | 'enviando'>,
  ahora: Readonly<Record<'abriendo' | 'enviando' | 'duda' | 'faltaCaja', boolean>>,
): string {
  if (ahora.abriendo) return 'Abriendo tu caja…';
  if (ahora.enviando) return enviando;
  if (ahora.duda) return 'Reintentar';
  return ahora.faltaCaja ? `Abrir caja y ${boton.charAt(0).toLowerCase()}${boton.slice(1)}` : boton;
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
