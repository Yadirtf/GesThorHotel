import { type ReactNode, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { textoNit } from '@/compartido/ui/texto-nit';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import { type CompaniaOpcion, ElegirCompania } from '@/funcionalidades/companias';

import type { QuienResponde } from '../../dominio/responsable-grupo';
import { ElegirPersona, type PropiedadesPersona } from '../seccion-huesped';
import { SeccionQuien } from '../seccion-quien';

/** null: no le corresponde ver las empresas del hotel. */
export type EmpresasDelHotel = {
  /** Solo para quien puede registrarlas. */
  readonly enlaceNueva: ReactNode;
} | null;

/** Quién responde por un grupo nuevo: una persona, o una empresa o agencia (#246). */
export function SeccionResponsable({
  quien,
  error,
  empresas,
  conPrecio,
  alResponder,
  ...persona
}: Omit<PropiedadesPersona, 'elegido' | 'alElegir'> & {
  readonly quien: QuienResponde;
  readonly error: string | undefined;
  readonly empresas: EmpresasDelHotel;
  /** Al apartar todavía no hay precio que decir. */
  readonly conPrecio: boolean;
  readonly alResponder: (cambio: Partial<QuienResponde>) => void;
}) {
  const deEmpresa = empresas !== null && quien.responde === 'empresa';
  return (
    <SeccionQuien
      titulo="¿Quién responde por el grupo?"
      ayuda={`Con su nombre se encuentra el grupo.${
        !deEmpresa
          ? ' No tiene que hospedarse.'
          : conPrecio
            ? ' Si tiene convenio, se pone su tarifa.'
            : ''
      }`}
      error={error}
    >
      {empresas ? (
        <GrupoOpciones
          titulo="Responde"
          tituloOculto
          opciones={[
            { valor: 'persona', texto: 'Una persona' },
            { valor: 'empresa', texto: 'Una empresa o agencia' },
          ]}
          elegida={quien.responde}
          alElegir={(responde) => {
            alResponder({ responde });
          }}
        />
      ) : null}
      {deEmpresa ? (
        <Empresa
          compania={quien.compania}
          enlaceNueva={empresas.enlaceNueva}
          alElegir={(compania) => {
            alResponder({ compania });
          }}
        />
      ) : null}
      {/* Sigue ahí aunque responda una empresa: puede haber una ficha a medio llenar. */}
      <div hidden={deEmpresa}>
        <ElegirPersona {...persona} elegido={quien} alElegir={alResponder} />
      </div>
    </SeccionQuien>
  );
}

function Empresa({
  compania,
  enlaceNueva,
  alElegir,
}: {
  readonly compania: CompaniaOpcion | null;
  readonly enlaceNueva: ReactNode;
  readonly alElegir: (compania: CompaniaOpcion) => void;
}) {
  const [cambiando, setCambiando] = useState(false);
  // Al volver a la pantalla ya estaba así: no se le quita el foco a nada.
  const [hizoAlgo, setHizoAlgo] = useState(false);
  const pasar = (a: boolean) => {
    setHizoAlgo(true);
    setCambiando(a);
  };
  if (!compania || cambiando) {
    return (
      <div className="space-y-4">
        {compania ? (
          <Boton
            variante="secundario"
            onClick={() => {
              pasar(false);
            }}
          >
            Seguir con {compania.razonSocial}
          </Boton>
        ) : null}
        <ElegirCompania
          titulo="¿Cuál empresa?"
          actual={compania?.companiaId ?? null}
          enfocar={cambiando}
          enlaceNueva={enlaceNueva}
          alElegir={(elegida) => {
            alElegir(elegida);
            pasar(false);
          }}
        />
      </div>
    );
  }
  const ficha = (
    <Elegida
      compania={compania}
      alCambiar={() => {
        pasar(true);
      }}
    />
  );
  // Al elegir, el botón que se tocó ya no está.
  return hizoAlgo ? <ZonaEnfocada key={compania.companiaId}>{ficha}</ZonaEnfocada> : ficha;
}

const Elegida = ({
  compania: { razonSocial, nit },
  alCambiar,
}: {
  readonly compania: CompaniaOpcion;
  readonly alCambiar: () => void;
}) => (
  <ListaFichas etiqueta="Empresa que responde">
    <Ficha
      titulo={razonSocial}
      accionDebajo
      detalles={[textoNit(nit)]}
      accion={
        <Boton
          variante="secundario"
          aria-label={`Cambiar ${razonSocial} por otra empresa`}
          onClick={alCambiar}
        >
          Cambiar
        </Boton>
      }
    />
  </ListaFichas>
);
