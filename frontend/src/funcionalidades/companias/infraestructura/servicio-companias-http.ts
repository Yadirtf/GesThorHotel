import { Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import type { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioCompanias } from '../aplicacion/puertos/servicio-companias';
import type { Compania, Credito, ErrorCompanias } from '../dominio/companias';
import {
  esquemaCompania,
  esquemaCompanias,
  esquemaOpciones,
  esquemaSinCuerpo,
} from './esquemas-companias';
import { traducirErrorCompanias } from './traducir-error-companias';

type Recibida = z.output<typeof esquemaCompania>;

/** Un tope que no se entiende no se puede callar: mostrar «sin tope» sería mentir. */
function cupoDe(texto: string): Dinero {
  const cupo = Dinero.deTexto(texto);
  if (!cupo.ok) throw new Error('La API mandó un tope que no es dinero');
  return cupo.valor;
}
const aCompania = ({ credito, ...c }: Recibida): Compania => ({
  ...c,
  credito: credito && {
    plazoDias: credito.plazoDias,
    cupo: credito.cupo === null ? null : cupoDe(credito.cupo),
  },
});
const aCuerpo = (credito: Credito | null) =>
  credito && { plazoDias: credito.plazoDias, cupo: credito.cupo?.aTexto() ?? null };

const convertir = <T, U>(
  r: Resultado<T, ErrorHttp>,
  f: (v: T) => U,
): Resultado<U, ErrorCompanias> =>
  r.ok ? exito(f(r.valor)) : fallo(traducirErrorCompanias(r.error));

const nada = (): void => undefined;

const BASE = '/api/v1/companias';

export function crearServicioCompaniasHttp(cliente: ClienteHttp): ServicioCompanias {
  const de = (companiaId: string) => ({ parametros: { companiaId } });
  return {
    buscar: async (busqueda) =>
      convertir(await cliente.enviar(`${BASE}/busquedas`, busqueda, esquemaCompanias), (v) => ({
        ...v,
        companias: v.companias.map(aCompania),
      })),
    opciones: async (texto) =>
      convertir(await cliente.enviar(`${BASE}/opciones`, { texto }, esquemaOpciones), (v) => v),
    leer: async (companiaId) =>
      convertir(
        await cliente.obtener(`${BASE}/{companiaId}`, esquemaCompania, de(companiaId)),
        aCompania,
      ),
    registrar: async ({ credito, ...compania }) =>
      convertir(
        await cliente.enviar(BASE, { ...compania, credito: aCuerpo(credito) }, esquemaCompania),
        aCompania,
      ),
    editar: async (companiaId, { credito, ...cambios }) =>
      convertir(
        await cliente.actualizar(
          `${BASE}/{companiaId}`,
          { ...cambios, ...(credito === undefined ? {} : { credito: aCuerpo(credito) }) },
          esquemaCompania,
          de(companiaId),
        ),
        aCompania,
      ),
    archivar: async (companiaId) =>
      convertir(
        await cliente.enviar(
          `${BASE}/{companiaId}/archivar`,
          undefined,
          esquemaSinCuerpo,
          de(companiaId),
        ),
        nada,
      ),
    reactivar: async (companiaId) =>
      convertir(
        await cliente.enviar(
          `${BASE}/{companiaId}/reactivar`,
          undefined,
          esquemaSinCuerpo,
          de(companiaId),
        ),
        nada,
      ),
  };
}
