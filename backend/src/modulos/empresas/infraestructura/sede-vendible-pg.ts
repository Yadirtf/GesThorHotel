import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { SEDE_VENDIBLE, type SedeVendible } from '../aplicacion/puertos/sede-vendible';

export const sedeVendiblePg: SedeVendible = {
  async retenerActiva(tx) {
    const { rows } = await recibir(tx).execute(sql`
      SELECT 1 FROM sedes
       WHERE empresa_id = public.app_empresa_id() AND id = public.app_sede_id() AND estado = 'activa'
         FOR SHARE`);
    return rows.length > 0;
  },
  async nombre(tx) {
    const { rows } = await recibir(tx).execute<{ nombre: string }>(sql`
      SELECT nombre FROM sedes WHERE empresa_id = public.app_empresa_id() AND id = public.app_sede_id()`);
    if (!rows[0]) throw new Error('La sede activa no existe');
    return rows[0].nombre;
  },
};

export const PROVEEDOR_SEDE_VENDIBLE: Provider = {
  provide: SEDE_VENDIBLE,
  useValue: sedeVendiblePg,
};
