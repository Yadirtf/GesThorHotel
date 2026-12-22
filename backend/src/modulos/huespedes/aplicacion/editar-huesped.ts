import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { errorHuespedes, type ErrorHuespedes } from '../dominio/errores-huespedes';
import {
  type DatosEscritos,
  type DatosLeidos,
  estaBloqueado,
  type Huesped,
  leerDatos,
  seIdentifica,
} from '../dominio/huesped';
import { esDeOtraFicha, esElDocumento } from './mismo-documento';
import type { HuespedNuevo, RepositorioHuespedes } from './puertos/huespedes';
import type { ProtectorDocumentos } from './puertos/protector-documentos';
import { aVista, type VistaHuesped } from './vista-huesped';

/** Corrige los datos que lleguen; null quita. La versión es la que la persona tenía en pantalla. */
export class EditarHuesped {
  constructor(
    private readonly huespedes: RepositorioHuespedes,
    private readonly protector: ProtectorDocumentos | null,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    huespedId: string,
    { version, ...escrito }: Partial<DatosEscritos> & { readonly version: number },
  ): Promise<Resultado<VistaHuesped, ErrorHuespedes>> {
    const leidos = leerDatos(escrito);
    if (!leidos.ok) return leidos;
    if (leidos.valor.documento && !this.protector) {
      return fallo(errorHuespedes('huesped.cifrado_no_disponible'));
    }
    const { empresaId } = solicitante;
    const guardado = await this.huespedes.cambiar<Huesped>(contextoDe(solicitante), async (c) => {
      const previo = await c.leer(huespedId);
      if (!previo) return fallo(errorHuespedes('huesped.no_encontrado'));
      if (estaBloqueado(previo)) return fallo(errorHuespedes('huesped.sin_autorizacion'));
      // Antes de comparar: si no, un 200 o un 409 dirían si el número escrito es el guardado.
      if (version !== previo.version && version !== previo.version - 1) {
        return fallo(errorHuespedes('huesped.version_vieja'));
      }
      const { nuevo, campos } = this.aplicar(previo, leidos.valor, empresaId);
      // Antes que la versión: repetir un cambio ya guardado no es un choque.
      if (campos.length === 0) return exito(previo);
      if (previo.version !== version) return fallo(errorHuespedes('huesped.version_vieja'));
      if (!seIdentifica(nuevo)) return fallo(errorHuespedes('huesped.sin_identificar'));
      const titular = { empresaId, huespedId };
      if (await esDeOtraFicha(c, leidos.valor.documento, titular, this.protector)) {
        return fallo(errorHuespedes('huesped.documento_en_uso'));
      }
      await c.actualizar(nuevo);
      await c.registrar({
        tipo: 'huespedes.huesped-actualizado',
        ocurridoEn: this.reloj.ahora(),
        carga: { huespedId, version: version + 1, campos },
      });
      return exito({ ...nuevo, version: version + 1, autorizacion: previo.autorizacion });
    });
    return guardado.ok ? exito(aVista(guardado.valor, empresaId, this.protector)) : guardado;
  }

  private aplicar(
    previo: Huesped,
    { documento, ...datos }: Partial<DatosLeidos>,
    empresaId: string,
  ): { nuevo: HuespedNuevo; campos: readonly string[] } {
    const { huespedId, nombres, apellidos, telefono } = previo;
    const antes = { nombres, apellidos, telefono };
    const campos: string[] = (['nombres', 'apellidos', 'telefono'] as const).filter(
      (campo) => datos[campo] !== undefined && datos[campo] !== antes[campo],
    );
    const otroDocumento =
      documento !== undefined &&
      !esElDocumento(previo.documento, documento, empresaId, this.protector);
    if (otroDocumento) campos.push('documento');
    const protegido = otroDocumento
      ? documento && (this.protector?.proteger(documento, { empresaId, huespedId }) ?? null)
      : previo.documento;
    return { nuevo: { huespedId, ...antes, ...datos, documento: protegido }, campos };
  }
}
