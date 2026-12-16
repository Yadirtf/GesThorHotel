import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';
import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ServicioSedes } from '../aplicacion/puertos/servicio-sedes';
import type { ErrorSedes } from '../dominio/sede';
import { esquemaSede, esquemaSedes, esquemaSinCuerpo } from './esquemas-sedes';
import { traducirErrorSedes } from './traducir-error-sedes';

const convertir = <T, U>(r: Resultado<T, ErrorHttp>, f: (v: T) => U): Resultado<U, ErrorSedes> =>
  r.ok ? exito(f(r.valor)) : fallo(traducirErrorSedes(r.error));
const igual = <T>(v: T): T => v;
const nada = (): void => undefined;

/** Adaptador HTTP de las sedes. La sede activa la pone el cliente en cada petición. */
export function crearServicioSedesHttp(cliente: ClienteHttp): ServicioSedes {
  const deLaSede = (sedeId: string) => ({ parametros: { sedeId } });
  return {
    listar: async () =>
      convertir(await cliente.obtener('/api/v1/sedes', esquemaSedes), (v) => v.sedes),
    crear: async (sede) =>
      convertir(await cliente.enviar('/api/v1/sedes', sede, esquemaSede), igual),
    editar: async (sedeId, cambios) =>
      convertir(
        await cliente.actualizar('/api/v1/sedes/{sedeId}', cambios, esquemaSede, deLaSede(sedeId)),
        igual,
      ),
    cambiarEstado: async (sedeId, estado) =>
      convertir(
        await cliente.enviar(
          estado === 'activa'
            ? '/api/v1/sedes/{sedeId}/reactivar'
            : '/api/v1/sedes/{sedeId}/desactivar',
          undefined,
          esquemaSinCuerpo,
          deLaSede(sedeId),
        ),
        nada,
      ),
  };
}
