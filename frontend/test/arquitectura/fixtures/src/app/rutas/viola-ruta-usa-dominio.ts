// boundaries/dependencies: una página solo compone componentes; el dinero lo maneja su funcionalidad.
import { Dinero } from '@gesthor/dominio';

export const cero = (): Dinero => Dinero.cero();
