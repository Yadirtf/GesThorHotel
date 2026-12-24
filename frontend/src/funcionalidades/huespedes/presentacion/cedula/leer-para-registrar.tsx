import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { CedulaLeida } from '../../dominio/cedula-leida';
import { nombreCompleto } from '../../dominio/huespedes';
import type { HuespedEscrito } from '../../dominio/validar-huesped';
import { AvisoCedulaLeida } from './aviso-cedula-leida';
import { BotonLeerCedula } from './boton-leer-cedula';
import { type Lectura, type PonerCedula, useLeerParaRegistrar } from './use-leer-para-registrar';

/** El camino a la ficha de quien ya está registrado. */
export type EnlaceARegistrado = (huespedId: string, texto: string, numero: string) => ReactNode;

/** Al registrar: lee la cédula y llena sus datos. */
export function LeerParaRegistrar({
  escrito,
  alPoner,
  alEscribir,
  enlaceFicha,
}: {
  readonly escrito: HuespedEscrito;
  readonly alPoner: PonerCedula;
  readonly alEscribir: () => void;
  readonly enlaceFicha: EnlaceARegistrado;
}) {
  const { lectura, buscando, leer, empezarCon } = useLeerParaRegistrar(escrito, alPoner);
  return (
    <div className="space-y-4">
      <BotonLeerCedula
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
  readonly alEmpezar: (cedula: CedulaLeida) => void;
}) {
  const { cedula } = lectura;
  if (lectura.tipo === 'lleno') return <AvisoCedulaLeida />;
  if (lectura.tipo === 'registrado') {
    return (
      <Aviso tono="info" titulo="Ya está registrado">
        <p>{nombreCompleto(lectura.huesped)}</p>
        <div className="mt-3">
          {enlaceFicha(lectura.huesped.huespedId, 'Ver su ficha', cedula.numero)}
        </div>
      </Aviso>
    );
  }
  return (
    <Aviso tono="advertencia" titulo="Lo que escribiste no es igual a esta cédula">
      <p>
        La cédula dice {cedula.nombres} {cedula.apellidos}, número {cedula.numero}. Si es a quien
        vas a registrar, empieza con ella: se borra lo demás.
      </p>
      <Boton
        variante="secundario"
        className="mt-3 h-auto max-w-full whitespace-normal"
        onClick={() => {
          alEmpezar(cedula);
        }}
      >
        Empezar con esta cédula
      </Boton>
    </Aviso>
  );
}
