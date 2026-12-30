import type { ReactNode } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import type { AnulacionDeCaja, DevolucionDeCaja } from '../../dominio/informe';
import { EN_MEDIO, sinSigno, textoCuando } from '../textos-caja';
import { Seccion } from './seccion';
import { TEXTO_CLASE, textoMotivo, textoQuienAnulo } from './textos-informe-caja';

const cuanto = ({ monto, medio }: DevolucionDeCaja | AnulacionDeCaja): string =>
  `${textoDinero(sinSigno(monto))} ${EN_MEDIO[medio]}`;
const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Sin nada que listar no aparece: casi ninguna caja las tiene. */
function Sucesos({
  id,
  titulo,
  hayMas,
  children,
}: {
  readonly id: string;
  readonly titulo: string;
  readonly hayMas: boolean;
  readonly children: readonly ReactNode[];
}) {
  if (children.length === 0) return null;
  return (
    <Seccion id={id} titulo={titulo}>
      <ListaFichas etiqueta={titulo}>{children}</ListaFichas>
      {hayMas ? (
        <p className="text-texto-suave">Hay más. Aquí están las {children.length} más nuevas.</p>
      ) : null}
    </Seccion>
  );
}

export function Devoluciones({
  devoluciones,
  hayMas,
  ahora,
}: {
  readonly devoluciones: readonly DevolucionDeCaja[];
  readonly hayMas: boolean;
  readonly ahora: number;
}) {
  return (
    <Sucesos id="titulo-devoluciones" titulo="Devoluciones" hayMas={hayMas}>
      {devoluciones.map((d) => (
        <Ficha
          key={d.id}
          titulo={cuanto(d)}
          atenuada={d.anulada}
          insignias={d.anulada ? <InsigniaEstado tono="neutro">Anulada</InsigniaEstado> : null}
          detalles={[
            `Reserva ${d.reserva}`,
            mayuscula(textoCuando(d.registradaEn, ahora)),
            ...(d.deQuienCobro ? ['También cobró en esa reserva'] : []),
          ]}
        />
      ))}
    </Sucesos>
  );
}

export function Anulaciones({
  anulaciones,
  hayMas,
  ahora,
}: {
  readonly anulaciones: readonly AnulacionDeCaja[];
  readonly hayMas: boolean;
  readonly ahora: number;
}) {
  return (
    <Sucesos id="titulo-anulaciones" titulo="Lo que se anuló" hayMas={hayMas}>
      {anulaciones.map((a) => (
        <Ficha
          key={a.id}
          titulo={`${TEXTO_CLASE[a.clase]}: ${cuanto(a)}`}
          detalles={[
            ...(a.reserva === null ? [] : [`Reserva ${a.reserva}`]),
            ...(a.empresa === null ? [] : [a.empresa]),
            textoMotivo(a),
            `${textoQuienAnulo(a)}, ${textoCuando(a.registradaEn, ahora)}`,
          ]}
        />
      ))}
    </Sucesos>
  );
}
