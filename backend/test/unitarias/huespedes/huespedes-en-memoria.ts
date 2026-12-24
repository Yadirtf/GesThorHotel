import { randomUUID } from 'node:crypto';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type {
  HuespedNuevo,
  RepositorioHuespedes,
} from '../../../src/modulos/huespedes/aplicacion/puertos/huespedes';
import type { CompaniaDelHuesped } from '../../../src/modulos/huespedes/aplicacion/puertos/compania-del-huesped';
import type { ProtectorDocumentos } from '../../../src/modulos/huespedes/aplicacion/puertos/protector-documentos';
import { AsociarCompania } from '../../../src/modulos/huespedes/aplicacion/asociar-compania';
import { BuscarHuespedes } from '../../../src/modulos/huespedes/aplicacion/buscar-huespedes';
import { BuscarPorNombre } from '../../../src/modulos/huespedes/aplicacion/buscar-por-nombre';
import { CambiarAutorizacion } from '../../../src/modulos/huespedes/aplicacion/cambiar-autorizacion';
import { EditarHuesped } from '../../../src/modulos/huespedes/aplicacion/editar-huesped';
import { GestionarContacto } from '../../../src/modulos/huespedes/aplicacion/gestionar-contacto';
import {
  type HuespedPedido,
  RegistrarHuesped,
} from '../../../src/modulos/huespedes/aplicacion/registrar-huesped';
import { RevelarDocumento } from '../../../src/modulos/huespedes/aplicacion/revelar-documento';
import type { Autorizacion } from '../../../src/modulos/huespedes/dominio/autorizacion';
import type { Huesped } from '../../../src/modulos/huespedes/dominio/huesped';
import type { Responsable } from '../../../src/modulos/huespedes/dominio/responsable';
import { VERSION_VIGENTE } from '../../../src/modulos/huespedes/dominio/textos-autorizacion';
import { ProtectorDocumentosNode } from '../../../src/modulos/huespedes/infraestructura/protector-documentos-node';

const AHORA = new Date('2026-12-22T15:00:00Z');
const reloj = { ahora: () => AHORA };
export const EMPRESA = 'aaaaaaaa-0000-4000-8000-000000000001';
export const recepcion = {
  empresaId: EMPRESA,
  cuentaId: 'aaaaaaaa-0000-4000-8000-0000000000aa',
  acceso: { sedeActivaId: EMPRESA, sedes: [{ sedeId: EMPRESA }] },
} as unknown as Solicitante;

/** Los huéspedes de una empresa en memoria. */
export function huespedesEnMemoria() {
  const perfiles = new Map<string, Omit<Huesped, 'autorizacion'>>();
  const decisiones = new Map<string, Autorizacion[]>();
  const responsables: Responsable[] = [];
  const eventos: EventoDominio[] = [];
  const leer = (id: string): Huesped | null => {
    const perfil = perfiles.get(id);
    const autorizacion = decisiones.get(id)?.at(-1);
    return perfil && autorizacion ? { ...perfil, autorizacion } : null;
  };
  const mismoDocumento = (a: HuespedNuevo, b: HuespedNuevo) =>
    a.documento && b.documento && Buffer.from(a.documento.indice).equals(b.documento.indice);
  const repositorio: RepositorioHuespedes = {
    responsable: () => Promise.resolve(responsables.at(-1) ?? null),
    leer: (_, id) => Promise.resolve(leer(id)),
    buscar: (_, { indices, telefono }, maximo) =>
      Promise.resolve(
        [...perfiles.keys()]
          .flatMap((id) => leer(id) ?? [])
          .filter(
            (h) =>
              (telefono !== null && h.telefono === telefono) ||
              indices.some((i) => h.documento && Buffer.from(h.documento.indice).equals(i)),
          )
          .slice(0, maximo),
      ),
    // Lo que hace la base con tildes se prueba en integración.
    buscarPorNombre: (_, palabras, maximo) =>
      Promise.resolve(
        [...perfiles.keys()]
          .flatMap((id) => leer(id) ?? [])
          .filter((h) => {
            const nombre = ` ${h.nombres} ${h.apellidos ?? ''}`.toLowerCase();
            return (
              h.autorizacion.decision === 'otorgada' &&
              palabras.every((p) => nombre.includes(` ${p.toLowerCase()}`))
            );
          })
          .slice(0, maximo),
      ),
    cambiar: (_, trabajo) =>
      trabajo({
        responsable: () => Promise.resolve(responsables.at(-1) ?? null),
        definirResponsable: (r) => Promise.resolve(void responsables.push(r)),
        leer: (id) => Promise.resolve(leer(id)),
        esDeOtro: (indices, id) =>
          Promise.resolve(
            [...perfiles.values()].some(
              (h) =>
                h.huespedId !== id &&
                indices.some((i) => h.documento && Buffer.from(h.documento.indice).equals(i)),
            ),
          ),
        crear: (h) => {
          if (perfiles.has(h.huespedId)) return Promise.resolve(false);
          if ([...perfiles.values()].some((o) => mismoDocumento(o, h)))
            return Promise.resolve(false);
          perfiles.set(h.huespedId, { ...h, companiaId: null, version: 1 });
          return Promise.resolve(true);
        },
        autorizar: (id, a) => {
          decisiones.set(id, [...(decisiones.get(id) ?? []), { ...a, registradaEn: AHORA }]);
          return Promise.resolve();
        },
        actualizar: (h) => {
          const previo = perfiles.get(h.huespedId)!;
          perfiles.set(h.huespedId, { ...previo, ...h, version: previo.version + 1 });
          return Promise.resolve();
        },
        asociar: (id, companiaId) => {
          const previo = perfiles.get(id)!;
          perfiles.set(id, { ...previo, companiaId, version: previo.version + 1 });
          return Promise.resolve();
        },
        registrar: (e) => Promise.resolve(void eventos.push(e)),
      }),
  };
  return { repositorio, perfiles, decisiones, eventos };
}

export function armar(
  protector: ProtectorDocumentos | null = new ProtectorDocumentosNode(['ab'.repeat(32)]),
  abierto = true,
) {
  const memoria = huespedesEnMemoria();
  const { repositorio } = memoria;
  const companias = new Map<string, CompaniaDelHuesped>();
  const empresa = () => Promise.resolve({ razonSocial: 'Hotel Sol S.A.S.', nit: '900373913' });
  return {
    ...memoria,
    companias,
    asociar: new AsociarCompania(repositorio, protector, reloj, (_, id) =>
      Promise.resolve(companias.get(id) ?? null),
    ),
    contacto: new GestionarContacto(repositorio, empresa, reloj, abierto),
    registrar: new RegistrarHuesped(repositorio, protector, reloj, abierto),
    editar: new EditarHuesped(repositorio, protector, reloj),
    buscar: new BuscarHuespedes(repositorio, protector),
    porNombre: new BuscarPorNombre(repositorio, protector),
    autorizacion: new CambiarAutorizacion(repositorio, protector, reloj, abierto),
    revelar: new RevelarDocumento(repositorio, protector, reloj),
  };
}

export const CONTACTO = { correo: 'datos@hotel.com', telefono: '3001112233' };
export const leido = (
  canal: 'presencial' | 'telefono' | 'whatsapp' = 'presencial',
  responsable = 1,
) => ({
  versionTexto: VERSION_VIGENTE,
  responsable,
  canal,
});
export const pedido = (cambios: Partial<HuespedPedido> = {}): HuespedPedido => ({
  huespedId: randomUUID(),
  nombres: 'Ana María',
  apellidos: 'Pérez',
  telefono: '3001234567',
  documento: { tipo: 'cc', numero: '1.082.345.678' },
  autorizacion: leido(),
  ...cambios,
});
export const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
  r.ok ? 'ok' : r.error?.codigo;
