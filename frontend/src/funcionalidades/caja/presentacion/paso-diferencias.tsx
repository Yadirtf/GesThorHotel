import type { Dinero } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Diferencia } from '../dominio/caja';
import { motivosPara, seCompensan } from '../dominio/diferencias';
import { TEXTO_MOTIVO, textoFalta, textoSeCompensan } from './textos-caja';
import type { CerrarCaja } from './use-cerrar-caja';

/** Segundo paso, solo si no cuadró: qué falta o sobra en cada medio, y por qué. */
export function PasoDiferencias({ cerrar }: { readonly cerrar: CerrarCaja }) {
  const { contado, descuadre, motivos, revisar, elegirMotivo } = cerrar;
  if (!descuadre || !contado) return null;
  const { diferencias, cambio } = descuadre;
  return (
    <>
      {cambio ? (
        <Aviso tono="advertencia" titulo="La diferencia cambió">
          <p>Se registró o se anuló algo mientras cerrabas. Revisa cómo quedó.</p>
        </Aviso>
      ) : null}
      <PudoSerUno cerrar={cerrar} diferencias={diferencias} />
      {diferencias.map((diferencia) => (
        <Explicar key={diferencia.medio} {...{ diferencia }} contado={contado[diferencia.medio]}>
          <GrupoOpciones
            titulo="¿Qué pasó?"
            enLista
            opciones={motivosPara(diferencia).map((valor) => ({
              valor,
              texto: TEXTO_MOTIVO[valor],
            }))}
            elegida={motivos[diferencia.medio] ?? null}
            alElegir={(motivo) => {
              elegirMotivo(diferencia.medio, motivo);
            }}
            error={revisar && !motivos[diferencia.medio] ? 'Elige qué pasó' : undefined}
          />
        </Explicar>
      ))}
      <p className="text-texto-suave">
        {diferencias.length === 1 ? 'Esta diferencia queda' : 'Estas diferencias quedan'} en la
        actividad del hotel, aunque vuelvas a contar.
      </p>
      <BarraAcciones
        fija
        className="mx-0 px-0 *:*:flex-1 *:*:py-2 *:*:whitespace-normal sm:*:*:flex-none"
      >
        <Boton variante="secundario" disabled={cerrar.enviando} onClick={cerrar.volverAContar}>
          Volver a contar
        </Boton>
        <Boton type="submit" cargando={cerrar.enviando}>
          {cerrar.enviando ? 'Cerrando…' : 'Cerrar así'}
        </Boton>
      </BarraAcciones>
    </>
  );
}

function Explicar({
  diferencia,
  contado,
  children,
}: {
  readonly diferencia: Diferencia;
  readonly contado: Dinero;
  readonly children: ReactNode;
}) {
  const id = `diferencia-${diferencia.medio}`;
  return (
    <Tarjeta aria-labelledby={id} className="space-y-4">
      <div className="space-y-1">
        <h2 id={id} className="font-titulo text-subtitulo font-semibold">
          {textoFalta(diferencia)}
        </h2>
        <p className="text-texto-suave">
          Contaste {textoDinero(contado)}. Debería haber{' '}
          {textoDinero(contado.restar(diferencia.valor))}.
        </p>
        {diferencia.valor.esNegativo() ? null : (
          <p className="text-texto-suave">
            ¿Faltó registrar un pago? Anota lo que contaste, regístralo en la cuenta de la reserva y
            vuelve a cerrar.
          </p>
        )}
      </div>
      {children}
    </Tarjeta>
  );
}

/** Lo que falta en un medio es justo lo que sobra en otro: se explican los dos de un toque. */
function PudoSerUno({
  cerrar: { elegirMotivo },
  diferencias,
}: {
  readonly cerrar: CerrarCaja;
  readonly diferencias: readonly Diferencia[];
}) {
  const compensadas = seCompensan(diferencias);
  if (!compensadas) return null;
  return (
    <Aviso tono="info" titulo="Puede ser un solo pago">
      <p>{textoSeCompensan(compensadas)}</p>
      <div className="mt-3">
        <Boton
          variante="secundario"
          onClick={() => {
            elegirMotivo(compensadas.falta, 'medio-equivocado');
            elegirMotivo(compensadas.sobra, 'medio-equivocado');
          }}
        >
          Sí, fue eso
        </Boton>
      </div>
    </Aviso>
  );
}
