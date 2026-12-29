import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { MarcoAnotar, type TextosDeAnotar } from '@/compartido/ui/marco-anotar';
import type { Anotar, Pedido } from '@/compartido/ui/use-anotar';
import { SeccionAbrirCaja, useEnviarConCaja } from '@/funcionalidades/caja';

import type { ErrorAnotar } from '../dominio/pago-de-empresa';
import { AvisoIntento } from './aviso-intento';
import type { TextoAviso } from './textos-estado';
import { type DeudaAqui, type Que, SIN_ARREGLO } from './textos-pago';

/** Los formularios de lo que paga una empresa: sin caja abierta no se recibe dinero, y se abre ahí mismo. */
export function MarcoPago<P extends Pedido>({
  que,
  anotar: { cerrar, intento, duda, enviando, enviar: mandar },
  aqui,
  yaNo,
  textos,
  listo,
  alEnviar,
  children,
}: {
  readonly que: Que;
  readonly anotar: Anotar<P, ErrorAnotar>;
  readonly aqui: DeudaAqui;
  /** Ya no hay nada que hacer: se dice en vez del formulario. */
  readonly yaNo: TextoAviso | null;
  readonly textos: Omit<TextosDeAnotar, 'deQuien'>;
  /** Nada por corregir: se puede abrir la caja y mandar. */
  readonly listo: boolean;
  /** false: falta algo por escribir, y no mandó nada. */
  readonly alEnviar: () => boolean;
  readonly children: ReactNode;
}) {
  const error = intento?.error ?? null;
  const { caja, faltaCaja, enviar } = useEnviarConCaja(
    { intento, duda, enviar: mandar },
    { listo, alEnviar },
  );
  const terminal =
    !duda && !enviando && (yaNo !== null || (error !== null && SIN_ARREGLO.has(error)));
  return (
    <MarcoAnotar
      textos={{ ...textos, deQuien: `${aqui.empresa} · ${aqui.sede}` }}
      momento={{ abriendo: caja.abriendo, enviando, duda, faltaCaja }}
      terminal={terminal}
      alCerrar={cerrar}
      alEnviar={(formulario) => void enviar(formulario)}
      aviso={
        <>
          {error ? (
            <AvisoIntento {...{ que, error, duda, aqui }} />
          ) : terminal && yaNo ? (
            <Aviso tono="info" titulo={yaNo.titulo}>
              <p>{yaNo.detalle}</p>
            </Aviso>
          ) : null}
          {faltaCaja ? (
            <SeccionAbrirCaja
              abrir={caja}
              ayuda="Cuenta el efectivo del cajón, sin incluir este pago. Si no hay nada, escribe 0."
              pendiente="El pago aún no se ha registrado."
            />
          ) : null}
        </>
      }
    >
      {children}
    </MarcoAnotar>
  );
}
