import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type AutorizacionPedida, esLaMisma, otorgar } from '../dominio/autorizacion';
import { errorHuespedes, type ErrorHuespedes } from '../dominio/errores-huespedes';
import {
  type DatosEscritos,
  type DatosLeidos,
  type Huesped,
  leerDatos,
  seIdentifica,
} from '../dominio/huesped';
import type { CambiosHuespedes, RepositorioHuespedes } from './puertos/huespedes';
import type { ProtectorDocumentos } from './puertos/protector-documentos';
import { esDeOtraFicha, esElDocumento } from './mismo-documento';
import { aVista, type VistaHuesped } from './vista-huesped';

export interface HuespedPedido extends DatosEscritos {
  /** Lo genera la app: repetir la petición no crea otro. */
  readonly huespedId: string;
  readonly autorizacion: AutorizacionPedida;
}

/** Crea el perfil junto con su autorización: sin ella no se guarda nada (Ley 1581). */
export class RegistrarHuesped {
  constructor(
    private readonly huespedes: RepositorioHuespedes,
    private readonly protector: ProtectorDocumentos | null,
    private readonly reloj: Reloj,
    private readonly abierto: boolean,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { huespedId, autorizacion, nombres, apellidos, telefono, documento }: HuespedPedido,
  ): Promise<Resultado<VistaHuesped, ErrorHuespedes>> {
    if (!this.abierto) return fallo(errorHuespedes('huesped.registro_cerrado'));
    const datos = leerDatos({ nombres, apellidos, telefono, documento });
    if (!datos.ok) return datos;
    if (!seIdentifica(datos.valor)) return fallo(errorHuespedes('huesped.sin_identificar'));
    if (datos.valor.documento && !this.protector) {
      return fallo(errorHuespedes('huesped.cifrado_no_disponible'));
    }
    const { empresaId } = solicitante;
    const guardado = await this.huespedes.cambiar(contextoDe(solicitante), async (c) => {
      const previo = await c.leer(huespedId);
      if (previo) return this.repetido(previo, datos.valor, autorizacion, empresaId);
      const sitio = { telefono: datos.valor.telefono, numero: 1 };
      const nueva = otorgar(autorizacion, await c.responsable(), sitio);
      if (!nueva.ok) return nueva;
      const titular = { empresaId, huespedId };
      if (await esDeOtraFicha(c, datos.valor.documento, titular, this.protector)) {
        return fallo(errorHuespedes('huesped.documento_en_uso'));
      }
      const perfil = {
        ...datos.valor,
        huespedId,
        documento:
          datos.valor.documento &&
          (this.protector?.proteger(datos.valor.documento, { empresaId, huespedId }) ?? null),
      };
      if (!(await c.crear(perfil))) {
        // Otra petición ganó: si fue esta misma repetida, vale; si no, el documento ya es de otra ficha.
        const ganador = await c.leer(huespedId);
        if (ganador) return this.repetido(ganador, datos.valor, autorizacion, empresaId);
        return fallo(errorHuespedes('huesped.documento_en_uso'));
      }
      await c.autorizar(huespedId, nueva.valor);
      await this.anotar(c, huespedId, perfil.documento !== null, nueva.valor.canal);
      return exito(await leerCreado(c, huespedId));
    });
    return guardado.ok ? exito(aVista(guardado.valor, empresaId, this.protector)) : guardado;
  }

  private repetido(
    previo: Huesped,
    datos: DatosLeidos,
    pedida: AutorizacionPedida,
    empresaId: string,
  ): Resultado<Huesped, ErrorHuespedes> {
    const vigente = previo.autorizacion;
    const mismaRespuesta =
      vigente.numero > 1 || esLaMisma(vigente, { ...pedida, numero: 1, decision: 'otorgada' });
    const mismo =
      mismaRespuesta &&
      previo.nombres === datos.nombres &&
      previo.apellidos === datos.apellidos &&
      previo.telefono === datos.telefono &&
      esElDocumento(previo.documento, datos.documento, empresaId, this.protector);
    return mismo ? exito(previo) : fallo(errorHuespedes('huesped.id_en_uso'));
  }

  /** Sin datos personales: los eventos viajan por colas y se guardan mucho tiempo. */
  private async anotar(
    c: CambiosHuespedes,
    huespedId: string,
    conDocumento: boolean,
    canal: string,
  ) {
    await c.registrar({
      tipo: 'huespedes.huesped-registrado',
      ocurridoEn: this.reloj.ahora(),
      carga: { huespedId, conDocumento, canal },
    });
  }
}

async function leerCreado(c: CambiosHuespedes, huespedId: string): Promise<Huesped> {
  const creado = await c.leer(huespedId);
  if (!creado) throw new Error('El huésped recién creado no se puede leer');
  return creado;
}
