import { CODIGO_NUCLEO, type CodigoModulo } from '@gesthor/catalogo';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { type EstadoDerecho, estadoEn, tramosDe, unir } from '../dominio/vigencia';
import type { RepositorioDerechos } from './puertos/derechos';

/** Estado de un módulo en una sede del contexto. Lo que no se consultó sale `sin-contratar`. */
export type EstadoPorSede = (sedeId: string, modulo: CodigoModulo) => EstadoDerecho;

/**
 * Estado vigente de unos módulos en las sedes del contexto, en una sola consulta (ADR-0011). Es la única puerta
 * de otros módulos a los derechos: la guarda la usa en cada petición, y las colas, los crons y las rutas
 * @SoloBorde de un módulo opcional la llaman justo antes de escribir.
 */
export class ConsultarDerechos {
  constructor(
    private readonly derechos: RepositorioDerechos,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    contexto: ContextoEmpresa,
    modulos: readonly CodigoModulo[],
  ): Promise<EstadoPorSede> {
    const opcionales = modulos.filter((modulo) => modulo !== CODIGO_NUCLEO);
    const movimientos =
      opcionales.length === 0 ? [] : await this.derechos.leer(contexto, opcionales);
    const ahora = this.reloj.ahora();
    return (sedeId, modulo) => {
      // El núcleo va siempre; lo limitará la mora (#90).
      if (modulo === CODIGO_NUCLEO) return 'activo';
      const deLaSede = movimientos.filter((m) => m.sedeId === sedeId);
      return estadoEn(unir(tramosDe(deLaSede, modulo)), ahora);
    };
  }
}
