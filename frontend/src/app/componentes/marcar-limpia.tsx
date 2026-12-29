import { BotonYaLimpia } from '@/funcionalidades/limpieza';
import type { MarcarLimpia } from '@/funcionalidades/reservas';

/** «Ya está limpia», desde donde se entrega la llave. */
export const marcarLimpia: MarcarLimpia = ({ estado, ...habitacion }, alQuedar) =>
  estado && <BotonYaLimpia habitacion={{ ...habitacion, estado }} alQuedar={alQuedar} />;
