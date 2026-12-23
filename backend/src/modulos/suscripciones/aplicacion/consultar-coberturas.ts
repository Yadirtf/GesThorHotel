import type { CodigoModulo } from '@gesthor/catalogo';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { avisoDe, type Cobertura, coberturaDe } from '../dominio/cobertura';
import type { LectorDerechos } from './puertos/lector-derechos';

export interface CoberturaDeSede extends Cobertura {
  readonly sedeId: string;
  readonly modulo: CodigoModulo;
}

export interface AvisoDeModulo extends CoberturaDeSede {
  readonly tipo: 'por-vencer' | 'vencido';
  readonly venceEn: Date;
}

/** Qué módulos opcionales tiene o tuvo cada sede del contexto y hasta cuándo (#74). Se calcula al leer: no hay cron. */
export class ConsultarCoberturas {
  constructor(
    private readonly derechos: LectorDerechos,
    private readonly reloj: Reloj,
    /** Los de todas las versiones del catálogo: uno retirado también se tuvo. */
    private readonly opcionales: readonly CodigoModulo[],
  ) {}

  /** `noAntesDe`: lo recién otorgado lleva la hora de la base; con el reloj de la API atrasado no se vería. */
  async ejecutar(contexto: ContextoEmpresa, noAntesDe?: Date): Promise<readonly CoberturaDeSede[]> {
    const movimientos = await this.derechos.leer(contexto, this.opcionales);
    const reloj = this.reloj.ahora();
    const ahora = noAntesDe && noAntesDe > reloj ? noAntesDe : reloj;
    return contexto.sedesPermitidas.flatMap((sedeId) => {
      const suyos = movimientos.filter((m) => m.sedeId === sedeId);
      return this.opcionales.flatMap((modulo) => {
        const cobertura = coberturaDe(suyos, modulo, ahora);
        return cobertura ? [{ ...cobertura, sedeId, modulo }] : [];
      });
    });
  }

  /** Las pruebas y los regalos que están por terminar o acaban de hacerlo; primero lo que termina antes. */
  async avisos(contexto: ContextoEmpresa): Promise<readonly AvisoDeModulo[]> {
    const coberturas = await this.ejecutar(contexto);
    const ahora = this.reloj.ahora();
    return coberturas
      .flatMap((c) => {
        const tipo = avisoDe(c, ahora);
        return tipo && c.venceEn ? [{ ...c, tipo, venceEn: c.venceEn }] : [];
      })
      .sort((a, b) => a.venceEn.getTime() - b.venceEn.getTime());
  }
}
