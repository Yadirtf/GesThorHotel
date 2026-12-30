import { type SQL, sql } from 'drizzle-orm';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import type { Transaccion } from '../../src/compartido/infraestructura/base-datos/transaccion';
import { DatosLegalesEmpresaPg } from '../../src/modulos/empresas/infraestructura/datos-legales-empresa-pg';
import { CompaniasBrevesPg } from '../../src/modulos/companias/infraestructura/companias-breves-pg';
import { AsociarCompania } from '../../src/modulos/huespedes/aplicacion/asociar-compania';
import { BuscarHuespedes } from '../../src/modulos/huespedes/aplicacion/buscar-huespedes';
import { BuscarPorNombre } from '../../src/modulos/huespedes/aplicacion/buscar-por-nombre';
import { CambiarAutorizacion } from '../../src/modulos/huespedes/aplicacion/cambiar-autorizacion';
import { EditarHuesped } from '../../src/modulos/huespedes/aplicacion/editar-huesped';
import { GestionarContacto } from '../../src/modulos/huespedes/aplicacion/gestionar-contacto';
import { RegistrarHuesped } from '../../src/modulos/huespedes/aplicacion/registrar-huesped';
import { RevelarDocumento } from '../../src/modulos/huespedes/aplicacion/revelar-documento';
import { ProtectorDocumentosNode } from '../../src/modulos/huespedes/infraestructura/protector-documentos-node';
import { RepositorioHuespedesPg } from '../../src/modulos/huespedes/infraestructura/repositorio-huespedes-pg';
import { CONTACTO } from '../unitarias/huespedes/huespedes-en-memoria';
import { codigo, hotelNuevo, s } from './apoyo-habitaciones';
import { contexto } from './rls/conexion-como-app';

/** Casos de uso de huéspedes (#72) sobre la base real: gesthor_app con RLS por empresa. */
export { s };
const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
const reloj = { ahora: () => new Date() };
export const [VIEJA, NUEVA] = ['ab'.repeat(32), 'cd'.repeat(32)] as const;
export const repositorio = new RepositorioHuespedesPg(ejecutor);
export const breves = new CompaniasBrevesPg(ejecutor);
const empresa = new DatosLegalesEmpresaPg(ejecutor);

export function casos(llaves: readonly string[] = [VIEJA]) {
  const protector = new ProtectorDocumentosNode(llaves);
  return {
    contacto: new GestionarContacto(repositorio, (c) => empresa.leer(c), reloj, true),
    registrar: new RegistrarHuesped(repositorio, protector, reloj, true),
    asociar: new AsociarCompania(repositorio, protector, reloj, async (ctx, id) => {
      const compania = await breves.leer(ctx, id);
      return compania && { ...compania, nit: compania.nit ?? '' };
    }),
    editar: new EditarHuesped(repositorio, protector, reloj),
    buscar: new BuscarHuespedes(repositorio, protector),
    porNombre: new BuscarPorNombre(repositorio, protector),
    autorizacion: new CambiarAutorizacion(repositorio, protector, reloj, true),
    revelar: new RevelarDocumento(repositorio, protector, reloj),
  };
}

/** Un hotel con dos sedes y el contacto para datos personales ya puesto. */
export async function hotelConContacto(): Promise<{
  empresaId: string;
  centro: Solicitante;
  playa: Solicitante;
}> {
  const hotel = await hotelNuevo();
  const r = await casos().contacto.definir(hotel.centro, CONTACTO);
  if (codigo(r) !== 'ok') throw new Error('No se pudo poner el contacto');
  return hotel;
}
export const filas = async <T extends object>(texto: string, valores: unknown[]): Promise<T[]> =>
  (await s.admin.pool.query<T>(texto, valores)).rows;

/** Con qué índices lee una consulta. Con pocas filas la base prefiere leer la tabla entera: ahí no se le deja. */
export async function planDe(
  { empresaId, centro }: { readonly empresaId: string; readonly centro: Solicitante },
  consultar: (tx: Transaccion) => Promise<unknown>,
): Promise<string> {
  const { sedeActivaId } = centro.acceso;
  const lectura = contexto(empresaId, sedeActivaId, [sedeActivaId], true);
  return ejecutarEnEmpresa(s.app, lectura, async (tx) => {
    const consultas: SQL[] = [];
    const execute = (consulta: SQL) => {
      consultas.push(consulta);
      return Promise.resolve({ rows: [] });
    };
    await consultar({ execute } as unknown as Transaccion);
    await tx.execute(sql`SET LOCAL enable_seqscan = off`);
    return JSON.stringify((await tx.execute(sql`EXPLAIN ${consultas[0]}`)).rows);
  });
}

let cedula = 1_000_000_000 + Math.floor(Math.random() * 900) * 1_000_000;
/** Una cédula distinta cada vez. */
export const documento = () => ({ tipo: 'cc', numero: String((cedula += 1)) }) as const;
