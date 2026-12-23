import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { Orden } from '../dominio/orden';
import { inicioDelDia } from '../dominio/vigencia';
import type { Derechos } from './puertos/derechos';
import type { RepositorioOrdenes } from './puertos/ordenes';

/**
 * Deja los módulos de cada sede como dice la orden (#82): encendidos si está pagada y vigente, apagados si se devolvió.
 * Nunca se fía del evento que lo llamó: lee la orden, así que da igual si llega dos veces, tarde o en desorden.
 */
export class ActivarPlan {
  constructor(
    private readonly ordenes: RepositorioOrdenes,
    private readonly derechos: Derechos,
    private readonly enSede: (contexto: ContextoEmpresa, sedeId: string) => ContextoEmpresa,
  ) {}

  async ejecutar(contexto: ContextoEmpresa, ordenId: string): Promise<void> {
    const orden = await this.leer(contexto, ordenId);
    await this.aplicar(contexto, orden);
    if (orden.estado !== 'pagada') return;
    // Si se devolvió mientras se encendía, el otro aviso pudo pasar antes y no encontrar nada que apagar.
    const alDia = await this.leer(contexto, ordenId);
    if (alDia.estado !== orden.estado) await this.aplicar(contexto, alDia);
  }

  private async leer(contexto: ContextoEmpresa, ordenId: string): Promise<Orden> {
    const orden = await this.ordenes.leer(contexto, ordenId);
    if (!orden) throw new Error('No existe la orden que se iba a activar');
    return orden;
  }

  private async aplicar(contexto: ContextoEmpresa, orden: Orden): Promise<void> {
    const { vigencia, ordenId, estado, catalogoVersion } = orden;
    if (!vigencia) return;
    const fallas: string[] = [];
    for (const { sedeId, modulos } of orden.sedes) {
      if (sedeId === null) throw new Error('La orden pagada no dice de qué sede es');
      const enSede = this.enSede(contexto, sedeId);
      if (estado === 'anulada') {
        anotar(await this.derechos.retirar(enSede, ordenId), sedeId, fallas);
        continue;
      }
      const todos = [...orden.modulosDelPlan, ...modulos];
      // El núcleo va siempre incluido: un plan sin más módulos no enciende nada.
      if (todos.length === 0) continue;
      anotar(
        await this.derechos.otorgar(enSede, {
          modulos: todos,
          pagoRef: ordenId,
          desde: inicioDelDia(vigencia.desde),
          venceEn: inicioDelDia(vigencia.hasta),
          catalogoVersion,
        }),
        sedeId,
        fallas,
      );
    }
    if (fallas.length > 0) throw new Error(`No se pudo activar el plan: ${fallas.join('; ')}`);
  }
}

/**
 * Una sede con problemas no deja sin encender a las demás. El rechazo es una avería: la cola lo reintenta y, si sigue,
 * avisa.
 */
function anotar(
  resultado: Resultado<unknown, { readonly mensaje: string }>,
  sedeId: string,
  fallas: string[],
): void {
  if (!resultado.ok) fallas.push(`sede ${sedeId}: ${resultado.error.mensaje}`);
}
