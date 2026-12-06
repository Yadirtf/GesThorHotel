import { afterEach, describe, expect, it } from 'vitest';
import { urlBasePrueba } from './url-base-prueba';

const original = process.env.DATABASE_URL_PRUEBA;
afterEach(() => {
  process.env.DATABASE_URL_PRUEBA = original;
});

describe('urlBasePrueba', () => {
  it('rechaza hosts que no son locales, como Neon', () => {
    process.env.DATABASE_URL_PRUEBA = 'postgresql://u:c@ep-x-pooler.us-east-2.aws.neon.tech/bd';
    expect(() => urlBasePrueba()).toThrow(/local/);
  });

  it('exige la variable', () => {
    delete process.env.DATABASE_URL_PRUEBA;
    expect(() => urlBasePrueba()).toThrow(/DATABASE_URL_PRUEBA/);
  });
});
