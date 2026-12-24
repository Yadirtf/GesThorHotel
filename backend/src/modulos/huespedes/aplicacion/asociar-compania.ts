import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { errorHuespedes, type ErrorHuespedes } from '../dominio/errores-huespedes';
import { estaBloqueado, type Huesped } from '../dominio/huesped';
import { cubreCompania } from '../dominio/textos-autorizacion';
import type { CompaniaDelHuesped, LeerCompania } from './puertos/compania-del-huesped';
import type { RepositorioHuespedes } from './puertos/huespedes';
import type { ProtectorDocumentos } from './puertos/protector-documentos';
import { aVista, type VistaHuesped } from './vista-huesped';

/** Dice por cuál empresa o agencia viene el huésped, o la quita (#92). Quitarla siempre se puede. */
export class AsociarCompania {
  constructor(
    private readonly huespedes: RepositorioHuespedes,
    private readonly protector: ProtectorDocumentos | null,
    private readonly reloj: Reloj,
    private readonly leerCompania: LeerCompania,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    huespedId: string,
    { companiaId, version }: { readonly companiaId: string | null; readonly version: number },
  ): Promise<Resultado<VistaHuesped, ErrorHuespedes>> {
    const contexto = contextoDe(solicitante);
    // Antes de abrir la transacción, para no ocupar dos conexiones. Si la archivan entretanto queda asociada y
    // archivada, igual que si lo hicieran un momento después.
    const compania = companiaId === null ? null : await this.leerCompania(contexto, companiaId);
    const guardado = await this.huespedes.cambiar<Huesped>(contexto, async (c) => {
      const previo = await c.leer(huespedId);
      if (!previo) return fallo(errorHuespedes('huesped.no_encontrado'));
      const impedimento = companiaId === null ? null : sinPermiso(previo);
      if (impedimento) return fallo(impedimento);
      // Antes que la versión: repetir un cambio ya guardado no es un choque.
      if (previo.companiaId === companiaId) return exito(previo);
      if (previo.version !== version) return fallo(errorHuespedes('huesped.version_vieja'));
      const noSirve = companiaId === null ? null : noSePuedeElegir(compania);
      if (noSirve) return fallo(noSirve);
      await c.asociar(huespedId, companiaId);
      await c.registrar({
        tipo: 'huespedes.huesped-actualizado',
        ocurridoEn: this.reloj.ahora(),
        // Sin decir cuál: una persona y su empresa juntas son un dato personal.
        carga: { huespedId, version: version + 1, campos: ['compania'] },
      });
      return exito({ ...previo, companiaId, version: version + 1 });
    });
    if (!guardado.ok) return guardado;
    return exito(aVista(guardado.valor, solicitante.empresaId, this.protector));
  }
}

function sinPermiso(huesped: Huesped): ErrorHuespedes | null {
  if (estaBloqueado(huesped)) return errorHuespedes('huesped.sin_autorizacion');
  return cubreCompania(huesped.autorizacion.versionTexto)
    ? null
    : errorHuespedes('autorizacion.no_cubre_compania');
}

function noSePuedeElegir(compania: CompaniaDelHuesped | null): ErrorHuespedes | null {
  if (!compania) return errorHuespedes('huesped.compania_no_encontrada');
  return compania.archivada ? errorHuespedes('huesped.compania_archivada') : null;
}
