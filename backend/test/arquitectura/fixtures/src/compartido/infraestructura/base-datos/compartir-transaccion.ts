import type { TransaccionAbierta } from '../../aplicacion/puertos/transaccion-abierta';

export const compartir = (): TransaccionAbierta => ({ abierta: true });
