import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type {
  CambiosCompanias,
  RepositorioCompanias,
} from '../../../src/modulos/companias/aplicacion/puertos/companias';
import type { CompaniaPedida } from '../../../src/modulos/companias/aplicacion/registrar-compania';
import type { Compania } from '../../../src/modulos/companias/dominio/compania';

export const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const quien = {
  cuentaId: uuid(900),
  empresaId: uuid(901),
  acceso: { sedeActivaId: uuid(902), sedes: [{ sedeId: uuid(902) }] },
} as unknown as Solicitante;
export const reloj = { ahora: () => new Date('2026-12-23T15:00:00Z') };

export const pedida = (cambios: Partial<CompaniaPedida> = {}): CompaniaPedida => ({
  companiaId: uuid(1),
  nit: '900373913-4',
  razonSocial: 'Viajes del Putumayo S.A.S.',
  correo: 'Pagos@Viajes.com ',
  telefono: null,
  credito: { plazoDias: 30, cupo: '5000000' },
  ...cambios,
});

/** Las compañías de un hotel en memoria: guarda lo que escriben los casos de uso y sus eventos. */
export function companiasEnMemoria(yaHay = 0) {
  const filas = new Map<string, Compania>();
  const eventos: EventoDominio[] = [];
  const buscadas: unknown[] = [];
  /** Lo que otra petición alcanza a guardar justo antes de crear. */
  let antesDeCrear = (): void => undefined;
  const porNit = (nit: string) => [...filas.values()].find((c) => c.nit.base === nit) ?? null;
  const cambios: CambiosCompanias = {
    leer: (id) => Promise.resolve(filas.get(id) ?? null),
    porNit: (nit) => Promise.resolve(porNit(nit)),
    cuantas: () => Promise.resolve(filas.size + yaHay),
    crear: (nueva) => {
      antesDeCrear();
      if (filas.has(nueva.companiaId) || porNit(nueva.nit.base)) return Promise.resolve(false);
      filas.set(nueva.companiaId, { ...nueva, archivada: false, version: 1 });
      return Promise.resolve(true);
    },
    guardar: (c) => {
      filas.set(c.companiaId, { ...c, version: c.version + 1 });
      return Promise.resolve();
    },
    registrar: (evento) => {
      eventos.push(evento);
      return Promise.resolve();
    },
  };
  const repositorio: RepositorioCompanias = {
    leer: (_, id) => cambios.leer(id),
    buscar: (_, busqueda, maximo) => {
      buscadas.push(busqueda);
      const todas = [...filas.values()];
      return Promise.resolve({
        halladas: todas.filter((c) => c.archivada === busqueda.archivadas).slice(0, maximo),
        hayArchivadas: todas.some((c) => c.archivada),
      });
    },
    cambiar: (_, trabajo) => trabajo(cambios),
  };
  return {
    repositorio,
    filas,
    eventos,
    buscadas,
    alCrear: (hacer: () => void) => {
      antesDeCrear = hacer;
    },
  };
}
