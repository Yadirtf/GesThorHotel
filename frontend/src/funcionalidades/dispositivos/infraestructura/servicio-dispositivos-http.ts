import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { exito, fallo } from '@gesthor/dominio';

import type { ServicioDispositivos } from '../aplicacion/puertos/servicio-dispositivos';
import { esquemaDispositivos, esquemaInscrito, esquemaSinCuerpo } from './esquemas-dispositivos';
import { traducirErrorDispositivos } from './traducir-error-dispositivos';

const RUTA = '/api/v1/dispositivos';
/** La cookie dice cuál es este dispositivo; la API la pone al marcarlo. */
const CON_COOKIE = { conCookie: true } as const;

export function crearServicioDispositivosHttp(cliente: ClienteHttp): ServicioDispositivos {
  return {
    async listar() {
      const r = await cliente.obtener(RUTA, esquemaDispositivos, CON_COOKIE);
      if (!r.ok) return fallo(traducirErrorDispositivos(r.error));
      return exito(
        r.valor.dispositivos.map(({ id, nombre, venceEn, esEste }) => ({
          id,
          nombre,
          venceEn: new Date(venceEn),
          esEste,
        })),
      );
    },
    async marcar(nombre) {
      const r = await cliente.enviar(RUTA, { nombre }, esquemaInscrito, CON_COOKIE);
      return r.ok ? exito(undefined) : fallo(traducirErrorDispositivos(r.error));
    },
    async quitar(dispositivoId) {
      const r = await cliente.enviar(
        '/api/v1/dispositivos/{dispositivoId}/revocar',
        undefined,
        esquemaSinCuerpo,
        { parametros: { dispositivoId } },
      );
      return r.ok ? exito(undefined) : fallo(traducirErrorDispositivos(r.error));
    },
  };
}
