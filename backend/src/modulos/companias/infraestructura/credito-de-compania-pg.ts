import { sql } from 'drizzle-orm';
import type { TransaccionAbierta } from '../../../compartido/aplicacion/puertos/transaccion-abierta';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type {
  CompaniaConCredito,
  CreditoDeCompania,
} from '../aplicacion/puertos/credito-de-compania';
import type { Compania } from '../dominio/compania';
import { leerUna } from './leer-companias-pg';

export class CreditoDeCompaniaPg implements CreditoDeCompania {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa, companiaId: string): Promise<CompaniaConCredito | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) =>
      soloCredito(await leerUna(tx, sql`id = ${companiaId}`)),
    );
  }

  /** `NO KEY`: no hace esperar a quien reserva por esa compañía, que solo la señala. */
  async retener(abierta: TransaccionAbierta, companiaId: string) {
    const tx = recibir(abierta);
    return soloCredito(await leerUna(tx, sql`id = ${companiaId} FOR NO KEY UPDATE`));
  }
}

const soloCredito = (c: Compania | null): CompaniaConCredito | null =>
  c && {
    ...{ companiaId: c.companiaId, nit: c.nit.aTexto(), razonSocial: c.razonSocial },
    ...{ archivada: c.archivada, credito: c.credito },
  };
