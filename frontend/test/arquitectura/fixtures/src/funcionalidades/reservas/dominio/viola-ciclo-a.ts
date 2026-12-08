// import-x/no-cycle: a importa b y b importa a.
import { b } from './viola-ciclo-b';

export const a = (): string => b();
