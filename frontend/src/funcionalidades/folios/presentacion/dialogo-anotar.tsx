import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { MarcoAnotar, type TextosDeAnotar } from '@/compartido/ui/marco-anotar';
import { useEnviarConCaja } from '@/funcionalidades/caja';

import type { ErrorAnotar, Folio } from '../dominio/folio';
import { AbrirAntes } from './abrir-antes';
import { AvisoIntento } from './aviso-intento';
import type { TextoAviso } from './textos-anotar';
import { DE_EMPRESA } from './textos-empresa';
import { DE_SALIDA } from './textos-salida';
import type { Que } from './textos-intento';
import type { Anotar, Pedido } from './use-anotar';

/** Lo que ya no se arregla cambiando lo escrito. */
const SIN_ARREGLO: ReadonlySet<string> = new Set([
  ...Object.keys(DE_EMPRESA),
  // Si solo cambió la cuenta, se mira cómo queda y se sigue.
  ...Object.keys(DE_SALIDA).filter((error) => error !== 'salida-cambio'),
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

interface PropiedadesDialogoAnotar<P extends Pedido> extends TextosDeAnotar {
  readonly que: Que;
  readonly anotar: Anotar<P>;
  readonly folio: Folio;
  /** Ya no hay nada que anotar: se dice en vez del formulario. */
  readonly yaNo?: TextoAviso | null;
  /** Nada por corregir: se puede abrir la caja y mandar. */
  readonly listo?: boolean;
  /** false: falta algo por escribir, y no mandó nada. */
  readonly alEnviar: () => boolean;
  readonly children: ReactNode;
}

/** Los formularios de la cuenta de una reserva. */
export function DialogoAnotar<P extends Pedido>({
  anotar: { cerrar, intento, duda, enviando, enviar: mandar },
  que,
  folio,
  yaNo = null,
  listo = true,
  alEnviar,
  children,
  enviando: textoEnviando,
  ...textos
}: PropiedadesDialogoAnotar<P>) {
  const error = intento?.error ?? null;
  const { caja, faltaCaja, enviar } = useEnviarConCaja(
    { intento, duda, enviar: mandar },
    { listo, alEnviar },
  );
  const terminal =
    !duda && !enviando && (yaNo !== null || (error !== null && SIN_ARREGLO.has(error)));
  return (
    <MarcoAnotar
      textos={{ ...textos, enviando: textoEnviando }}
      momento={{ abriendo: caja.abriendo, enviando, duda, faltaCaja }}
      terminal={terminal}
      alCerrar={cerrar}
      alEnviar={(formulario) => void enviar(formulario)}
      aviso={
        <>
          <QuePaso {...{ que, error, duda, folio }} yaNo={terminal ? yaNo : null} />
          {faltaCaja ? <AbrirAntes {...{ caja, que }} /> : null}
        </>
      }
    >
      {children}
    </MarcoAnotar>
  );
}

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
