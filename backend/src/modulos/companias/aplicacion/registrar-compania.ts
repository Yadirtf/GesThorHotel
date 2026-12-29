import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  camposDistintos,
  type Compania,
  type DatosPedidos,
  leerDatos,
  leerNit,
} from '../dominio/compania';
import { errorCompanias, type ErrorCompanias } from '../dominio/errores-companias';
import type { CambiosCompanias, CompaniaNueva, RepositorioCompanias } from './puertos/companias';

/** Freno de abuso: ningún hotel se acerca. Una carrera puede pasarlo por pocas. */
export const MAXIMO_COMPANIAS = 1000;

export interface CompaniaPedida extends DatosPedidos {
  /** Lo genera la app: repetir la petición no crea otra. */
  readonly companiaId: string;
  readonly nit: string;
}

export class RegistrarCompania {
  constructor(
    private readonly companias: RepositorioCompanias,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { companiaId, nit: escrito, ...pedidos }: CompaniaPedida,
    /** También decide a quién se le fía y cuánto. */
    puedeFiar: boolean,
  ): Promise<Resultado<Compania, ErrorCompanias>> {
    const nit = leerNit(escrito);
    if (!nit.ok) return nit;
    const datos = leerDatos(pedidos);
    if (!datos.ok) return datos;
    if (!puedeFiar && datos.valor.credito) {
      return fallo(errorCompanias('compania.credito_solo_dueno'));
    }
    const nueva: CompaniaNueva = { companiaId, nit: nit.valor, ...datos.valor };
    return this.companias.cambiar(contextoDe(solicitante), async (c) => {
      const previa = await yaRegistrada(c, nueva);
      if (previa) return previa;
      if ((await c.cuantas()) >= MAXIMO_COMPANIAS) {
        return fallo(errorCompanias('compania.tope_alcanzado'));
      }
      if (!(await c.crear(nueva))) {
        // Otra petición ganó: pudo ser esta misma repetida.
        return (await yaRegistrada(c, nueva)) ?? fallo(errorCompanias('compania.nit_en_uso'));
      }
      await c.registrar({
        tipo: 'companias.compania-creada',
        ocurridoEn: this.reloj.ahora(),
        carga: { companiaId, credito: nueva.credito },
      });
      return exito({ ...nueva, archivada: false, version: 1 });
    });
  }
}

/** La misma petición repetida devuelve la que creó; otra con ese id o ese NIT, por qué no se puede. */
async function yaRegistrada(
  c: CambiosCompanias,
  nueva: CompaniaNueva,
): Promise<Resultado<Compania, ErrorCompanias> | null> {
  const previa = await c.leer(nueva.companiaId);
  if (previa) return laDeEseId(previa, nueva);
  const conEseNit = await c.porNit(nueva.nit.base);
  if (!conEseNit) return null;
  // La misma petición, que se guardó entre una lectura y la otra.
  if (conEseNit.companiaId === nueva.companiaId) return laDeEseId(conEseNit, nueva);
  return fallo(
    errorCompanias(conEseNit.archivada ? 'compania.nit_archivada' : 'compania.nit_en_uso'),
  );
}

function laDeEseId(previa: Compania, nueva: CompaniaNueva): Resultado<Compania, ErrorCompanias> {
  const misma = previa.nit.esIgualA(nueva.nit) && camposDistintos(previa, nueva).length === 0;
  return misma ? exito(previa) : fallo(errorCompanias('compania.id_en_uso'));
}
