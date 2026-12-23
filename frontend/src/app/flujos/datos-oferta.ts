import { exito } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';

export const BASE = '11111111-1111-4111-8111-111111111111';
export const FACTURACION = '22222222-2222-4222-8222-222222222222';
export const EN_LINEA = '33333333-3333-4333-8333-333333333333';
export const FACTURA = 'facturacion-electronica';

const plan = (planId: string, nombre: string, precio: string, minimo: string, mas = {}) => ({
  planId,
  nombre,
  frase: `Frase de ${nombre}`,
  precioHabitacion: precio,
  minimoSede: minimo,
  modulos: [] as string[],
  recomendado: false,
  ...mas,
});

export const OFERTA = {
  numero: 1,
  publicadaEn: '2026-12-23T12:00:00.000Z',
  planes: [
    plan(BASE, 'Esencial', '6000.00', '99000.00', { recomendado: true }),
    plan(FACTURACION, 'Con factura', '7000.00', '129000.00', { modulos: [FACTURA] }),
    plan(EN_LINEA, 'Vende en línea', '12000.00', '239000.00', { modulos: ['motor-reservas'] }),
  ],
  sueltos: [
    { modulo: FACTURA, precio: '39000.00' },
    { modulo: 'motor-reservas', precio: '49000.00' },
  ],
};

export const CON_OFERTA: Manejadores = { 'GET /api/v1/oferta': () => exito(OFERTA) };
