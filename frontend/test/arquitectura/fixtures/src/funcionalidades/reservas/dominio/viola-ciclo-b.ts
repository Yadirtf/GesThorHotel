// import-x/no-cycle: b importa a y a importa b.
import { a } from './viola-ciclo-a';

export const b = (): string => typeof a;
