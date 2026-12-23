import { type Modulo } from '../modulo.js';

// Versión 2026-12-23. PUBLICADA: no se edita (una prueba guarda su huella). Un cambio es otra versión.
// Sin precios: los pone el dueño del producto en la oferta (ADR-0020).

type Opcional = [codigo: string, nombre: string, descripcion: string, epica: number];

const opcional = (
  [codigo, nombre, descripcion, epica]: Opcional,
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
};

export const MODULOS_2026_12_23: readonly Modulo[] = [
  nucleo,
  opcional(
    [
      'facturacion-electronica',
      'Facturación electrónica',
      'Factura electrónica DIAN al check-out, por partes y de grupo, vía CONTA',
      17,
    ],
    'proximamente',
  ),
  opcional(
    [
      'servicios',
      'Servicios configurables',
      'Productos y servicios por unidad, peso, tiempo o cita, con cargo al folio',
      21,
    ],
    'proximamente',
  ),
  opcional(
    [
      'pos-inventario',
      'POS e inventario',
      'Punto de venta táctil, bodegas, compras y alertas de stock',
      22,
    ],
    'proximamente',
    ['servicios'],
  ),
  opcional(
    ['lavanderia', 'Lavandería', 'Órdenes por prenda o peso con cargo al folio', 23],
    'proximamente',
    ['servicios'],
  ),
  opcional(
    [
      'mantenimiento',
      'Mantenimiento',
      'Órdenes de trabajo, bloqueo de habitaciones y preventivo',
      24,
    ],
    'proximamente',
  ),
  opcional(
    ['motor-reservas', 'Motor de reservas', 'Sitio de reservas del hotel con pago en línea', 25],
    'proximamente',
  ),
  opcional(
    [
      'channel-manager',
      'Channel manager',
      'Tarifas, disponibilidad y reservas sincronizadas con los canales',
      26,
    ],
    'proximamente',
  ),
  opcional(
    [
      'dias-de-sol',
      'Días de sol y paquetes',
      'Venta de piscina y servicios a visitantes sin alojamiento',
      27,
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
    ],
    'proximamente',
  ),
  opcional(
    ['eventos', 'Eventos y espacios', 'Agenda, cotizaciones, contratos y anticipos de eventos', 29],
    'proximamente',
    ['servicios'],
  ),
  opcional(
    ['comunicacion', 'Comunicación', 'Bandeja única de WhatsApp y correo, encuestas y reseñas', 30],
    'proximamente',
  ),
  opcional(
    [
      'portal-empresas',
      'Empresas y agencias',
      'Portal con convenios, reservas y estado de cuenta',
      31,
    ],
    'proximamente',
  ),
  opcional(
    ['continuidad', 'Continuidad', 'Recepción sin internet y copia descargable', 32],
    'proximamente',
  ),
  opcional(
    ['ingresos', 'Ingresos', 'Tarifas dinámicas sugeridas y ventas adicionales', 33],
    'proximamente',
  ),
  opcional(
    ['ecosistema', 'Ecosistema', 'API pública, webhooks y cerraduras inteligentes', 34],
    'proximamente',
  ),
  opcional(
    ['fidelizacion', 'Fidelización e IA', 'Puntos para huéspedes y asistente del dueño', 35],
    'proximamente',
  ),
];
