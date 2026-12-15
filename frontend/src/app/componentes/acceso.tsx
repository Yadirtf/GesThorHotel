import type { ReactNode } from 'react';

import { DisposicionAcceso, type PuntoMarca } from '@/compartido/ui/disposicion-acceso';

const PUNTOS: readonly PuntoMarca[] = [
  {
    icono: 'cama',
    titulo: 'Recepción en pocos toques',
    texto: 'Reservas, llegadas y salidas también desde el celular.',
  },
  {
    icono: 'recibo',
    titulo: 'Facturación electrónica',
    texto: 'Pensada para las reglas de la DIAN desde el primer día.',
  },
  {
    icono: 'escudo',
    titulo: 'Tus datos, solo tuyos',
    texto: 'Cada hotel ve únicamente su información.',
  },
];

/** Marco de registro y entrar, con el panel de marca de GesThorHotel. */
export function Acceso({ children }: { readonly children: ReactNode }) {
  return (
    <DisposicionAcceso lema="Tu hotel en orden, de la reserva a la factura." puntos={PUNTOS}>
      {children}
    </DisposicionAcceso>
  );
}
