import { configuracionWorkers } from './eslint.base.mjs';

export default configuracionWorkers(import.meta.dirname, [
  // El registro es el único lugar que escribe en la consola de Workers.
  { files: ['src/registro.ts'], rules: { 'no-console': 'off' } },
]);
