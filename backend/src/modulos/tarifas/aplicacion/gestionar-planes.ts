import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { HechoDe } from '../../../compartido/dominio/tipos-evento';
import { type ErrorTarifas, errorTarifas } from '../dominio/errores-tarifas';
import {
  type AjustesPedidos,
  leerAjustes,
  mismosAjustes,
  type PlanPedido,
  validarPlanNuevo,
} from '../dominio/plan';
import type { Plan } from '../dominio/tarifario';
import type { RepositorioTarifas } from './puertos/tarifario';

/**
 * Planes de la sede activa (#79). Lo ya reservado guarda el precio de cada noche: cambiar o archivar un plan no lo
 * toca. Repetir una creación o un archivado no hace nada más.
 */
export class GestionarPlanes {
  constructor(
    private readonly tarifas: RepositorioTarifas,
    private readonly reloj: Reloj,
  ) {}

  crear(solicitante: Solicitante, pedido: PlanPedido): Promise<Resultado<Plan, ErrorTarifas>> {
    return this.tarifas.cambiar(contextoDe(solicitante), async (c, { planes }) => {
      const valido = validarPlanNuevo(pedido, planes);
      if (!valido.ok) return valido;
      const { plan, repetido } = valido.valor;
      if (repetido) return exito(plan);
      await c.crearPlan(plan);
      await c.registrar(this.evento('creado', plan));
      return exito(plan);
    });
  }

  ajustar(
    solicitante: Solicitante,
    planId: string,
    cambios: Partial<AjustesPedidos>,
  ): Promise<Resultado<Plan, ErrorTarifas>> {
    return this.tarifas.cambiar(contextoDe(solicitante), async (c, { planes }) => {
      const previo = planes.find((p) => p.planId === planId);
      if (!previo) return fallo(errorTarifas('plan.no_encontrado'));
      const { suplemento = previo.suplemento?.aTexto() ?? null, descuento = previo.descuento } =
        cambios;
      const ajustes = leerAjustes({ suplemento, descuento });
      if (!ajustes.ok) return ajustes;
      const plan = { ...previo, ...ajustes.valor };
      if (mismosAjustes(previo, plan)) return exito(previo);
      await c.ajustarPlan(plan);
      const anterior = { suplemento: previo.suplemento, descuento: previo.descuento };
      await c.registrar(
        this.evento('actualizado', { planId, nombre: plan.nombre, anterior, nueva: ajustes.valor }),
      );
      return exito(plan);
    });
  }

  archivar(solicitante: Solicitante, planId: string): Promise<Resultado<void, ErrorTarifas>> {
    return this.tarifas.cambiar(contextoDe(solicitante), async (c, { planes }) => {
      const previo = planes.find((p) => p.planId === planId);
      if (!previo) {
        return (await c.estaArchivado(planId))
          ? exito(undefined)
          : fallo(errorTarifas('plan.no_encontrado'));
      }
      const sinConvenio = await c.archivarPlan(planId);
      await c.registrar(this.evento('archivado', { planId, nombre: previo.nombre, sinConvenio }));
      return exito(undefined);
    });
  }

  private evento(hecho: HechoDe<'tarifas.plan-'>, carga: unknown) {
    return { tipo: `tarifas.plan-${hecho}` as const, ocurridoEn: this.reloj.ahora(), carga };
  }
}
