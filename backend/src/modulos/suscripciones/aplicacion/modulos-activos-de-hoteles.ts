import type { CodigoModulo } from '@gesthor/catalogo';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import { coberturaDe } from '../dominio/cobertura';
import type { CoberturaDeSede } from './consultar-coberturas';
import type { LectorDerechosDeHoteles } from './puertos/lector-derechos-de-hoteles';

/** Qué módulos opcionales están activos en cada sede de varios hoteles, para la consola (#112). */
export class ModulosActivosDeHoteles {
  constructor(
    private readonly derechos: LectorDerechosDeHoteles,
    private readonly reloj: Reloj,
    /** Los de todas las versiones del catálogo, en su orden. */
    private readonly opcionales: readonly CodigoModulo[],
  ) {}

  async ejecutar(
    sesion: SesionDeOperador,
    hoteles: readonly string[],
  ): Promise<ReadonlyMap<string, readonly CoberturaDeSede[]> | 'sin-permiso'> {
    const movimientos = await this.derechos.leer(sesion, hoteles);
    if (movimientos === 'sin-permiso') return movimientos;
    const ahora = this.reloj.ahora();
    return new Map(
      hoteles.map((hotelId) => {
        const suyos = movimientos.filter((m) => m.hotelId === hotelId);
        const sedes = [...new Set(suyos.map((m) => m.sedeId))];
        const activos = this.opcionales.flatMap((modulo) =>
          sedes.flatMap((sedeId) => {
            const deLaSede = suyos.filter((m) => m.sedeId === sedeId);
            const cobertura = coberturaDe(deLaSede, modulo, ahora);
            return cobertura?.estado === 'activo' ? [{ ...cobertura, sedeId, modulo }] : [];
          }),
        );
        return [hotelId, activos];
      }),
    );
  }
}
