import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { type ErrorTarifas, errorTarifas } from '../dominio/errores-tarifas';
import type { Plan } from '../dominio/tarifario';
import type { RepositorioTarifas } from './puertos/tarifario';

/** La empresa o agencia, si es de este hotel. Lo cumple el módulo de compañías. */
export type LeerCompania = (
  contexto: ContextoEmpresa,
  companiaId: string,
) => Promise<{ readonly archivada: boolean } | null>;

/**
 * Qué tarifa de convenio tiene cada empresa en la sede activa (#92): una o ninguna. Lo ya reservado no cambia. Repetir
 * el mismo cambio no hace nada más.
 */
export class GestionarConvenios {
  constructor(
    private readonly tarifas: RepositorioTarifas,
    private readonly leerCompania: LeerCompania,
    private readonly reloj: Reloj,
  ) {}

  async consultar(
    solicitante: Solicitante,
    companiaId: string,
  ): Promise<Resultado<Plan | null, ErrorTarifas>> {
    const contexto = contextoDe(solicitante);
    const [compania, { planes, convenio }] = await Promise.all([
      this.leerCompania(contexto, companiaId),
      this.tarifas.leer(contexto, companiaId),
    ]);
    if (!compania) return fallo(errorTarifas('convenio.compania_no_disponible'));
    return exito(planes.find((p) => p.planId === convenio) ?? null);
  }

  async cambiar(
    solicitante: Solicitante,
    companiaId: string,
    planId: string | null,
  ): Promise<Resultado<Plan | null, ErrorTarifas>> {
    const contexto = contextoDe(solicitante);
    const compania = await this.leerCompania(contexto, companiaId);
    // A una archivada solo se le puede quitar.
    if (!compania || (compania.archivada && planId !== null)) {
      return fallo(errorTarifas('convenio.compania_no_disponible'));
    }
    return this.tarifas.cambiar(contexto, async (c, { planes }) => {
      const nuevo = planes.find((p) => p.planId === planId && p.convenio) ?? null;
      if (planId !== null && !nuevo) return fallo(errorTarifas('convenio.plan_no_disponible'));
      const previoId = await c.convenioDe(companiaId);
      if (previoId === planId) return exito(nuevo);
      await c.cambiarConvenio(companiaId, planId);
      const previo = planes.find((p) => p.planId === previoId);
      await c.registrar({
        tipo: 'tarifas.convenio-cambiado',
        ocurridoEn: this.reloj.ahora(),
        carga: {
          companiaId,
          planAnteriorId: previoId,
          planId,
          anterior: previo?.nombre ?? null,
          nueva: nuevo?.nombre ?? null,
        },
      });
      return exito(nuevo);
    });
  }
}
