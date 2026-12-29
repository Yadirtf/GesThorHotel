import { type ReactNode, useState } from 'react';

import { textoNit } from '@/compartido/ui/texto-nit';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { useTextoQuieto } from '@/compartido/ui/use-texto-quieto';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { CompaniaOpcion, Opciones } from '../dominio/companias';
import { CargaFallida } from './aviso-error-companias';
import { useOpcionesCompanias } from './use-companias';

/** Con menos, se encuentran de un vistazo y el buscador estorba. */
const DESDE_CUANTAS_SE_BUSCA = 9;
const ESPERA_MS = 350;
const SOLO_CON_PLAZO =
  'Solo salen las que pagan después. El plazo lo pone el dueño en los datos de la empresa.';
const PEDIRLA = 'Pídele al dueño o al administrador que la registre.';

/** Las empresas activas del hotel, para decir por cuál viene alguien. */
export function ElegirCompania({
  titulo: pregunta = '¿Por cuál empresa viene?',
  soloConPlazo = false,
  actual,
  enfocar,
  enlaceNueva,
  alElegir,
}: {
  readonly titulo?: string;
  /** Solo las que pagan después (#101). Las ve quien maneja las empresas. */
  readonly soloConPlazo?: boolean;
  /** La que ya tiene. */
  readonly actual: string | null;
  readonly enfocar: boolean;
  /** Solo para quien puede registrarlas. */
  readonly enlaceNueva: ReactNode;
  readonly alElegir: (compania: CompaniaOpcion) => void;
}) {
  const [texto, setTexto] = useState('');
  const { quieto } = useTextoQuieto(texto.trim(), ESPERA_MS);
  const todas = useOpcionesCompanias('', soloConPlazo).data;
  const { data, isPlaceholderData, refetch } = useOpcionesCompanias(quieto, soloConPlazo);
  const hayMuchas =
    todas?.ok === true &&
    (todas.valor.hayMas || todas.valor.companias.length >= DESDE_CUANTAS_SE_BUSCA);
  const titulo = <h3 className="font-semibold">{pregunta}</h3>;
  return (
    <div className="space-y-4">
      {enfocar ? <ZonaEnfocada>{titulo}</ZonaEnfocada> : titulo}
      {hayMuchas || texto !== '' ? (
        <Campo
          etiqueta="Buscar por nombre o NIT"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          maxLength={200}
          // Busca sola: dentro de un formulario, Enter lo enviaría.
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
          }}
        />
      ) : null}
      {!data ? (
        <CargandoFichas etiqueta="Cargando las empresas" cantidad={2} />
      ) : data.ok ? (
        <Encontradas
          opciones={data.valor}
          buscando={isPlaceholderData}
          {...{ texto: quieto, soloConPlazo, actual, enlaceNueva, alElegir }}
        />
      ) : (
        <CargaFallida error={data.error} reintentar={() => void refetch()} />
      )}
    </div>
  );
}

function Encontradas({
  opciones: { companias, hayMas },
  texto,
  buscando,
  soloConPlazo = false,
  actual,
  enlaceNueva,
  alElegir,
}: {
  readonly opciones: Opciones;
  readonly texto: string;
  readonly buscando: boolean;
} & Omit<Parameters<typeof ElegirCompania>[0], 'enfocar' | 'titulo'>) {
  if (companias.length === 0 && !buscando && !hayMas) {
    if (soloConPlazo) return <NingunaConPlazo buscada={texto !== ''} />;
    return texto ? (
      <>
        <p role="status">Ninguna empresa coincide. Revisa el nombre o el NIT.</p>
        <NoEsta enlaceNueva={enlaceNueva} />
      </>
    ) : (
      <EstadoVacio
        nivel={3}
        icono="maletin"
        titulo="Aún no hay empresas activas"
        descripcion={enlaceNueva ? 'Regístrala primero y vuelve aquí.' : PEDIRLA}
        accion={enlaceNueva}
      />
    );
  }
  return (
    <div className="space-y-3" aria-busy={buscando}>
      <ListaFichas etiqueta="Empresas">
        {companias.map((c) => (
          <Ficha
            key={c.companiaId}
            titulo={c.razonSocial}
            detalles={[
              <span key="nit" className="tabular-nums">
                {textoNit(c.nit)}
              </span>,
            ]}
            accion={<Accion compania={c} actual={actual} alElegir={alElegir} />}
          />
        ))}
      </ListaFichas>
      {hayMas ? (
        <p className="text-texto-suave">Hay más. Busca por el nombre o el NIT para encontrarlas.</p>
      ) : soloConPlazo ? (
        <p className="text-detalle text-texto-suave">{SOLO_CON_PLAZO}</p>
      ) : (
        <NoEsta enlaceNueva={enlaceNueva} />
      )}
    </div>
  );
}

const NingunaConPlazo = ({ buscada }: { readonly buscada: boolean }) =>
  buscada ? (
    <p role="status">Ninguna empresa que pague después coincide. {SOLO_CON_PLAZO}</p>
  ) : (
    <EstadoVacio
      nivel={3}
      icono="maletin"
      titulo="Ninguna empresa paga después"
      descripcion={SOLO_CON_PLAZO}
    />
  );

/** Ya se vieron todas: qué hacer si la suya no está registrada. */
const NoEsta = ({ enlaceNueva }: { readonly enlaceNueva: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-3">
    <p>¿No está? {enlaceNueva ? null : PEDIRLA}</p>
    {enlaceNueva}
  </div>
);

const Accion = ({
  compania,
  actual,
  alElegir,
}: { readonly compania: CompaniaOpcion } & Pick<
  Parameters<typeof ElegirCompania>[0],
  'actual' | 'alElegir'
>) =>
  compania.companiaId === actual ? (
    <span className="text-texto-suave">Es la que tiene</span>
  ) : (
    <Boton
      variante="secundario"
      aria-label={`Elegir ${compania.razonSocial}`}
      onClick={() => {
        alElegir(compania);
      }}
    >
      Elegir
    </Boton>
  );
