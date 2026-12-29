import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { HechoDe } from '../../../compartido/dominio/tipos-evento';
import {
  camposDistintos,
  comoPedidos,
  type Compania,
  type DatosPedidos,
  leerDatos,
} from '../dominio/compania';
import { errorCompanias, type ErrorCompanias } from '../dominio/errores-companias';
import type { RepositorioCompanias } from './puertos/companias';

type CambioPedido = Partial<DatosPedidos> & { readonly version: number };

/** Corrige, archiva o vuelve a usar una compañía (#92). Repetir un cambio ya hecho no hace nada más. */
export class CambiarCompania {
  constructor(
    private readonly companias: RepositorioCompanias,
    private readonly reloj: Reloj,
  ) {}

  /** Solo lo que llegue; null quita. La versión es la que la persona tenía en pantalla. */
  editar(
    solicitante: Solicitante,
    companiaId: string,
    { version, ...cambios }: CambioPedido,
    /** También decide a quién se le fía y cuánto. */
    puedeFiar: boolean,
  ): Promise<Resultado<Compania, ErrorCompanias>> {
    return this.companias.cambiar(contextoDe(solicitante), async (c) => {
      const previa = await c.leer(companiaId);
      if (!previa) return fallo(errorCompanias('compania.no_encontrada'));
      const datos = leerDatos({ ...comoPedidos(previa), ...cambios });
      if (!datos.ok) return datos;
      const campos = camposDistintos(previa, datos.valor);
      // Antes que la versión: repetir un cambio ya guardado no es un choque.
      if (campos.length === 0) return exito(previa);
      if (!puedeFiar && campos.includes('credito')) {
        return fallo(errorCompanias('compania.credito_solo_dueno'));
      }
      if (previa.archivada) return fallo(errorCompanias('compania.archivada'));
      if (previa.version !== version) return fallo(errorCompanias('compania.version_vieja'));
      const nueva = { ...previa, ...datos.valor };
      await c.guardar(nueva);
      await c.registrar(
        this.evento('actualizada', {
          companiaId,
          campos,
          anterior: previa.credito,
          nueva: nueva.credito,
        }),
      );
      return exito({ ...nueva, version: version + 1 });
    });
  }

  archivar(
    solicitante: Solicitante,
    companiaId: string,
    archivada: boolean,
  ): Promise<Resultado<void, ErrorCompanias>> {
    return this.companias.cambiar(contextoDe(solicitante), async (c) => {
      const previa = await c.leer(companiaId);
      if (!previa) return fallo(errorCompanias('compania.no_encontrada'));
      if (previa.archivada === archivada) return exito(undefined);
      await c.guardar({ ...previa, archivada });
      await c.registrar(this.evento(archivada ? 'archivada' : 'reactivada', { companiaId }));
      return exito(undefined);
    });
  }

  /** Sin correo, teléfono ni nombre: un NIT puede ser de una persona, y los eventos se guardan mucho tiempo. */
  private evento(hecho: HechoDe<'companias.compania-'>, carga: unknown) {
    return { tipo: `companias.compania-${hecho}` as const, ocurridoEn: this.reloj.ahora(), carga };
  }
}
