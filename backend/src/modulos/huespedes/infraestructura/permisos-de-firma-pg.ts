import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { PERMISOS_DE_FIRMA, type PermisosDeFirma } from '../aplicacion/puertos/permiso-de-firma';
import { cubreFirma } from '../dominio/textos-autorizacion';
import { EN_EMPRESA } from './leer-huespedes-pg';

export const permisosDeFirmaPg: PermisosDeFirma = {
  async leer(tx, huespedId) {
    const { rows } = await recibir(tx).execute<{
      nombre: string;
      autoriza: boolean;
      version: string;
      numero: number;
    }>(sql`
      SELECT concat_ws(' ', h.nombres, h.apellidos) AS nombre, a.decision = 'otorgada' AS autoriza,
             a.version_texto AS version, a.numero
        FROM huespedes h
        CROSS JOIN LATERAL (
          SELECT numero, decision, version_texto FROM autorizaciones_huesped u
           WHERE u.empresa_id = h.empresa_id AND u.huesped_id = h.id
           ORDER BY u.numero DESC LIMIT 1) a
       WHERE h.empresa_id = public.app_empresa_id() AND h.id = ${huespedId}`);
    const [fila] = rows;
    if (!fila) return null;
    const { nombre, autoriza, version, numero } = fila;
    const cubre = autoriza && cubreFirma(version);
    return { nombre, autoriza, cubreFirma: cubre, numeroAutorizacion: numero };
  },
  async retener(tx, huespedId) {
    // En dos pasos: tras esperar el bloqueo hay que ver la autorización que dejó el otro cambio.
    await recibir(tx).execute(
      sql`SELECT 1 FROM huespedes WHERE ${EN_EMPRESA} AND id = ${huespedId} FOR SHARE`,
    );
    return this.leer(tx, huespedId);
  },
};

export const PROVEEDOR_PERMISOS_DE_FIRMA: Provider = {
  provide: PERMISOS_DE_FIRMA,
  useValue: permisosDeFirmaPg,
};
