import { exito } from '@gesthor/dominio';

import { CON_SESION, type Manejadores } from './app-falsa';
import { ANA, SEDE_A } from './datos-equipo';

// Datos de ejemplo de los flujos de huéspedes (solo pruebas).
export const LUZ = '50000000-0000-4000-8000-000000000001';
export const BUSCAR = 'POST /api/v1/huespedes/busquedas';
export const REGISTRAR = 'POST /api/v1/huespedes';
export const FICHA = 'GET /api/v1/huespedes/{huespedId}';
export const CORREGIR = 'PATCH /api/v1/huespedes/{huespedId}';
export const AUTORIZAR = 'POST /api/v1/huespedes/{huespedId}/autorizaciones';
export const ASOCIAR = 'PUT /api/v1/huespedes/{huespedId}/compania';
export const OPCIONES = 'POST /api/v1/companias/opciones';
export const REVELAR = 'POST /api/v1/huespedes/{huespedId}/documento/revelar';
export const AUTORIZACION = 'GET /api/v1/autorizacion-datos';
export const CONTACTO = 'PUT /api/v1/autorizacion-datos/contacto';

export const acceso = (...permisos: string[]) => ({
  miembroId: ANA,
  esDueno: false,
  sedes: [{ sedeId: SEDE_A, nombre: 'Centro', rol: 'recepcion', permisos }],
});
export const luz = {
  huespedId: LUZ,
  nombres: 'Luz Marina',
  apellidos: 'Pérez',
  telefono: '+573001234567',
  documento: { tipo: 'cc', terminaEn: '4321' },
  compania: null as object | null,
  version: 1,
  autorizacion: {
    numero: 1,
    estado: 'otorgada',
    versionTexto: '2026-12-25',
    cubreCompania: true,
    canal: 'presencial',
    registradaEn: '2026-12-22T15:00:00.000Z',
  },
};
export const luzBloqueada = {
  ...luz,
  telefono: null,
  autorizacion: { ...luz.autorizacion, numero: 2, estado: 'revocada', canal: 'telefono' },
};
export const encontrada = {
  huespedId: LUZ,
  nombres: luz.nombres,
  apellidos: luz.apellidos,
  telefonoTerminaEn: '4567',
  documento: luz.documento,
  estado: 'otorgada',
};
export const ABIERTA = {
  abierta: true,
  versionTexto: '2026-12-25',
  texto: 'Hotel Centro usará tus datos para tu reserva.',
  contacto: { responsable: 1, correo: 'datos@hotel.co', telefono: '+573009998877' },
};
export const SIN_CONTACTO = { ...ABIERTA, texto: null, contacto: null };

export const conHuespedes = (...permisos: string[]): Manejadores => ({
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () => exito(acceso('huespedes.gestionar', ...permisos)),
  [AUTORIZACION]: () => exito(ABIERTA),
  [BUSCAR]: () => exito({ huespedes: [], hayMas: false }),
  [FICHA]: () => exito(luz),
});

/** Dos empresas por las que puede venir. */
const una = (n: number, razonSocial: string) => ({
  companiaId: `92000000-0000-4000-8000-00000000000${n}`,
  nit: '900373913-4',
  razonSocial,
});
export const ANDINOS = una(1, 'Transportes Andinos');
export const VIAJES = una(2, 'Viajes del Putumayo');
