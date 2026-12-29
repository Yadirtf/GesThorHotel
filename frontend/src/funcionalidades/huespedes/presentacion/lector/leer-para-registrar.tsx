import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { DocumentoLeido } from '../../dominio/documento-leido';
import { nombreCompleto } from '../../dominio/huespedes';
import type { HuespedEscrito } from '../../dominio/validar-huesped';
import { AvisoDocumentoLeido } from './aviso-documento-leido';
import { BotonLeerDocumento } from './boton-leer-documento';
import { type Lectura, type PonerLeido, useLeerParaRegistrar } from './use-leer-para-registrar';

/** El camino a la ficha de quien ya está registrado. */
export type EnlaceARegistrado = (huespedId: string, texto: string, numero: string) => ReactNode;

/** Al registrar: lee el documento y llena sus datos. */
export function LeerParaRegistrar({
  escrito,
  alPoner,
  alEscribir,
  enlaceFicha,
}: {
  readonly escrito: HuespedEscrito;
  readonly alPoner: PonerLeido;
  readonly alEscribir: () => void;
  readonly enlaceFicha: EnlaceARegistrado;
}) {
  const { lectura, buscando, leer, empezarCon } = useLeerParaRegistrar(escrito, alPoner);
  return (
    <div className="space-y-4">
      <BotonLeerDocumento
        ocupado={buscando}
        mientras="Buscando si ya está…"
        alLeer={leer}
        alEscribir={alEscribir}
      />
      {lectura ? (
        <ZonaEnfocada key={`${lectura.tipo}${String(lectura.vez)}`}>
          <LoQuePaso {...{ lectura, enlaceFicha }} alEmpezar={empezarCon} />
        </ZonaEnfocada>
      ) : null}
    </div>
  );
}

function LoQuePaso({
  lectura,
  enlaceFicha,
  alEmpezar,
}: {
  readonly lectura: Lectura;
  readonly enlaceFicha: EnlaceARegistrado;
  readonly alEmpezar: (leido: DocumentoLeido) => void;
}) {
  const { leido } = lectura;
  if (lectura.tipo === 'lleno') return <AvisoDocumentoLeido leido={leido} />;
  if (lectura.tipo === 'registrado') {
    return (
      <Aviso tono="info" titulo="Ya está registrado">
        <p>{nombreCompleto(lectura.huesped)}</p>
        <div className="mt-3">
          {enlaceFicha(lectura.huesped.huespedId, 'Ver su ficha', leido.numero)}
        </div>
      </Aviso>
    );
  }
  return (
    <Aviso tono="advertencia" titulo="Lo que escribiste no es igual a este documento">
      <p>
        El documento dice {leido.nombres} {leido.apellidos}, número {leido.numero}. Si es a quien
        vas a registrar, empieza con él: se borra lo demás.
      </p>
      <Boton
        variante="secundario"
        className="mt-3 h-auto max-w-full whitespace-normal"
        onClick={() => {
          alEmpezar(leido);
        }}
      >
        Empezar con este documento
      </Boton>
    </Aviso>
  );
}
