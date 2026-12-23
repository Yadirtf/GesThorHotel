import { Aviso } from '@/compartido/ui/aviso';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { CampoArchivo } from '@/compartido/ui/campo-archivo';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { FilaPorCrear } from '../../dominio/importacion';
import { ordenNatural } from '../../dominio/numeros';
import type { Revision } from '../../dominio/revisar-filas';
import { textoHabitaciones } from '../textos-inventario';
import { ErrorDeEnvio } from './error-de-envio';
import { ACEPTA_EXCEL } from './paso-archivo';
import type { ImportarVivo } from './use-importar';

/** Cómo quedarían, piso por piso, antes de crear nada. */
export function RevisionLista({
  revision,
  importar,
  alSeguir,
}: {
  readonly revision: Revision;
  readonly importar: ImportarVivo;
  readonly alSeguir: (importacionId: string) => void;
}) {
  const { porCrear, existentes, pisosNuevos } = revision;
  const { envio } = importar;
  const cuantas = textoHabitaciones(porCrear.length);
  return (
    <>
      <ErrorDeEnvio key={envio.submittedAt} envio={envio} alSeguir={alSeguir} />
      <ZonaEnfocada>
        <Aviso tono="exito" titulo={`Todo listo para crear ${cuantas}`}>
          <p>{existentes > 0 ? textoExistentes(existentes) : 'Revisa que estén como quieres.'}</p>
        </Aviso>
      </ZonaEnfocada>
      <Tarjeta aria-label="Habitaciones por crear" className="space-y-6">
        <ListaFichas etiqueta="Por piso">
          {porPiso(porCrear).map(({ piso, tipos, cuantas: suyas }) => (
            <Ficha
              key={piso ?? ''}
              titulo={`${piso ?? 'Sin piso'} · ${textoHabitaciones(suyas)}`}
              insignias={
                piso !== null && pisosNuevos.has(piso) ? (
                  <InsigniaEstado tono="neutro" icono="mas">
                    Piso nuevo
                  </InsigniaEstado>
                ) : null
              }
              detalles={tipos.map(([tipo, numeros]) => `${tipo}: ${numeros.join(', ')}`)}
            />
          ))}
        </ListaFichas>
        <CampoArchivo
          etiqueta="Elegir otro archivo"
          acepta={ACEPTA_EXCEL}
          variante="secundario"
          ocupado={envio.isPending}
          alElegir={importar.elegir}
        />
        <BarraAcciones fija>
          <Boton
            className="min-w-0 flex-1 py-2 whitespace-normal sm:flex-none"
            cargando={envio.isPending}
            onClick={() => {
              envio.mutate(porCrear);
            }}
          >
            {envio.isPending ? 'Enviando…' : `Crear ${cuantas}`}
          </Boton>
        </BarraAcciones>
      </Tarjeta>
    </>
  );
}

const textoExistentes = (n: number): string =>
  n === 1 ? '1 ya existe y no se toca.' : `${n} ya existen y no se tocan.`;

interface Grupo {
  readonly piso: string | null;
  readonly cuantas: number;
  readonly tipos: readonly (readonly [tipo: string, numeros: readonly string[]])[];
}

/** Agrupadas como se recorren en el hotel, para notar de un vistazo una que quedó donde no era. */
function porPiso(filas: readonly FilaPorCrear[]): readonly Grupo[] {
  const pisos = [...new Set(filas.map((f) => f.piso))].sort((a, b) =>
    a === null ? 1 : b === null ? -1 : ordenNatural(a, b),
  );
  return pisos.map((piso) => {
    const suyas = filas.filter((f) => f.piso === piso);
    const tipos = [...new Set(suyas.map((f) => f.tipo))].sort(ordenNatural);
    const numerosDe = (tipo: string) =>
      suyas
        .filter((f) => f.tipo === tipo)
        .map((f) => f.numero)
        .sort(ordenNatural);
    return { piso, cuantas: suyas.length, tipos: tipos.map((t) => [t, numerosDe(t)] as const) };
  });
}
