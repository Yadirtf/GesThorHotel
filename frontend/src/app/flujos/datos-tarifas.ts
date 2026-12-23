import { exito } from '@gesthor/dominio';

import { CON_SESION, type Manejadores } from './app-falsa';
import { ANA, SEDE_A } from './datos-equipo';
import { CENTRO, DOBLE, matrimonial } from './datos-habitaciones';

// Datos de ejemplo de los flujos de tarifas (solo pruebas).
export const FAMILIAR = '20000000-0000-4000-8000-000000000002';
export const FIN_DE_ANO = '40000000-0000-4000-8000-000000000001';
export const PASADA = '40000000-0000-4000-8000-000000000002';

export const accesoTarifas = {
  miembroId: ANA,
  esDueno: false,
  sedes: [
    {
      sedeId: SEDE_A,
      nombre: 'Centro',
      rol: 'administrador',
      permisos: ['habitaciones.gestionar', 'tarifas.gestionar'],
    },
  ],
};
export const finDeAno = {
  temporadaId: FIN_DE_ANO,
  nombre: 'Fin de año',
  desde: '2026-12-15',
  hasta: '2027-01-15',
  estanciaMinima: null as number | null,
  precios: [{ tipoId: DOBLE, precio: '180000.00', porPersonas: null }],
};
export const pasada = {
  temporadaId: PASADA,
  nombre: 'Semana Santa',
  desde: '2025-03-29',
  hasta: '2025-04-05',
  estanciaMinima: 3 as number | null,
  precios: [{ tipoId: DOBLE, precio: '150000.00', porPersonas: null }],
};
export const SIN_TARIFAS = { hoy: '2026-12-22', base: [], temporadas: [], planes: [] };
export const TARIFAS = {
  hoy: '2026-12-22',
  base: [
    { tipoId: DOBLE, precio: '120000.00', porPersonas: null },
    { tipoId: FAMILIAR, precio: '210000.00', porPersonas: null },
  ],
  temporadas: [pasada, finDeAno],
  planes: [] as readonly object[],
};

export const conTarifas = (tarifas: object = TARIFAS): Manejadores => ({
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () => exito(accesoTarifas),
  'GET /api/v1/habitaciones': () =>
    exito({
      ...CENTRO,
      tipos: [matrimonial, { ...matrimonial, tipoId: FAMILIAR, nombre: 'Familiar' }],
    }),
  'GET /api/v1/tarifas': () => exito(tarifas),
});
