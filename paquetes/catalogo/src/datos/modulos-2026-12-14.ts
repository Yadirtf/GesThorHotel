import { Dinero } from '@gesthor/dominio';
import { type Modulo, type PrecioModulo } from '../modulo.js';

// Versión 2026-12-14. PUBLICADA: no se edita (una prueba guarda su huella). Un cambio es otra versión.
// Precios provisionales hasta #43: el núcleo viene de la propuesta ($6.000 por habitación, mínimo
// $99.000); los opcionales son una base para validar con hoteles.

const fijo = (pesos: bigint): PrecioModulo => ({ forma: 'fijo', porSede: Dinero.dePesos(pesos) });

type Opcional = [codigo: string, nombre: string, descripcion: string, epica: number, pesos: bigint];

const opcional = (
  [codigo, nombre, descripcion, epica, pesos]: Opcional,
  estado: Modulo['estado'],
  dependencias: readonly string[] = [],
): Modulo => ({
  codigo,
  nombre,
  descripcion,
  tipo: 'opcional',
  estado,
  epica,
  dependencias,
  precio: fijo(pesos),
});

const nucleo: Modulo = {
  codigo: 'nucleo',
  nombre: 'Núcleo hotelero',
  descripcion:
    'Habitaciones, tarifas, reservas, recepción, huéspedes, folios y caja, ama de llaves, TRA, cierre del día y modo guiado',
  tipo: 'nucleo',
  estado: 'disponible',
  epica: 9,
  dependencias: [],
  precio: {
    forma: 'por-habitacion',
    porHabitacion: Dinero.dePesos(6_000n),
    minimoPorSede: Dinero.dePesos(99_000n),
  },
};

export const MODULOS_2026_12_14: readonly Modulo[] = [
  nucleo,
  opcional(
    [
      'facturacion-electronica',
      'Facturación electrónica',
      'Factura electrónica DIAN al check-out, por partes y de grupo, vía CONTA',
      17,
      39_000n,
    ],
    'disponible',
  ),
  opcional(
    [
      'servicios',
      'Servicios configurables',
      'Productos y servicios por unidad, peso, tiempo o cita, con cargo al folio',
      21,
      29_000n,
    ],
    'proximamente',
  ),
  opcional(
    [
      'pos-inventario',
      'POS e inventario',
      'Punto de venta táctil, bodegas, compras y alertas de stock',
      22,
      59_000n,
    ],
    'proximamente',
    ['servicios'],
  ),
  opcional(
    ['lavanderia', 'Lavandería', 'Órdenes por prenda o peso con cargo al folio', 23, 19_000n],
    'proximamente',
    ['servicios'],
  ),
  opcional(
    [
      'mantenimiento',
      'Mantenimiento',
      'Órdenes de trabajo, bloqueo de habitaciones y preventivo',
      24,
      19_000n,
    ],
    'proximamente',
  ),
  opcional(
    [
      'motor-reservas',
      'Motor de reservas',
      'Sitio de reservas del hotel con pago en línea',
      25,
      49_000n,
    ],
    'proximamente',
  ),
  opcional(
    [
      'channel-manager',
      'Channel manager',
      'Tarifas, disponibilidad y reservas sincronizadas con los canales',
      26,
      69_000n,
    ],
    'proximamente',
  ),
  opcional(
    [
      'dias-de-sol',
      'Días de sol y paquetes',
      'Venta de piscina y servicios a visitantes sin alojamiento',
      27,
      29_000n,
    ],
    'proximamente',
    ['servicios'],
  ),
  opcional(
    [
      'cadena',
      'Cadena multi-sede',
      'Reservas centrales, perfil compartido y tablero consolidado',
      28,
      39_000n,
    ],
    'proximamente',
  ),
  opcional(
    [
      'eventos',
      'Eventos y espacios',
      'Agenda, cotizaciones, contratos y anticipos de eventos',
      29,
      49_000n,
    ],
    'proximamente',
    ['servicios'],
  ),
  opcional(
    [
      'comunicacion',
      'Comunicación',
      'Bandeja única de WhatsApp y correo, encuestas y reseñas',
      30,
      39_000n,
    ],
    'proximamente',
  ),
  opcional(
    [
      'portal-empresas',
      'Empresas y agencias',
      'Portal con convenios, reservas y estado de cuenta',
      31,
      29_000n,
    ],
    'proximamente',
  ),
  opcional(
    ['continuidad', 'Continuidad', 'Recepción sin internet y copia descargable', 32, 19_000n],
    'proximamente',
  ),
  opcional(
    ['ingresos', 'Ingresos', 'Tarifas dinámicas sugeridas y ventas adicionales', 33, 59_000n],
    'proximamente',
  ),
  opcional(
    ['ecosistema', 'Ecosistema', 'API pública, webhooks y cerraduras inteligentes', 34, 49_000n],
    'proximamente',
  ),
  opcional(
    [
      'fidelizacion',
      'Fidelización e IA',
      'Puntos para huéspedes y asistente del dueño',
      35,
      39_000n,
    ],
    'proximamente',
  ),
];
