import { configuracionWorkers } from './eslint.base.mjs';

export default configuracionWorkers(import.meta.dirname, [
  // Workers sin nodejs_compat: la base común tampoco puede usar módulos de Node.
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^node:', message: 'Los Workers no tienen módulos de Node.' }] },
      ],
    },
  },
  // El registro es el único lugar que escribe en la consola de Workers.
  { files: ['src/registro.ts'], rules: { 'no-console': 'off' } },
]);
