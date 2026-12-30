// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { CANAL_APAGADO, crearCanalWebSocket } from './infraestructura/canal-websocket';
import { ProveedorEnVivo } from './presentacion/contexto-en-vivo';

export const funcionalidad = definirFuncionalidad({
  nombre: 'en-vivo',
  fabrica: ({ abrirSocket, tokenAcceso, visita }) =>
    abrirSocket
      ? crearCanalWebSocket({
          abrirSocket,
          tokenAcceso: () => visita.leer() ?? tokenAcceso.leer(),
          azar: Math.random,
        })
      : CANAL_APAGADO,
  Proveedor: ProveedorEnVivo,
});
