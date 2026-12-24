import { expect, it } from 'vitest';

import { hoyEnElHotel, nocheEnElHotel } from './estadia';

it('hasta las 5 a. m. en Colombia sigue siendo la noche de ayer', () => {
  const [antes, despues] = [new Date('2026-12-23T09:59:00Z'), new Date('2026-12-23T10:00:00Z')];
  expect([hoyEnElHotel(antes), nocheEnElHotel(antes)]).toEqual(['2026-12-23', '2026-12-22']);
  expect(nocheEnElHotel(despues)).toBe('2026-12-23');
});
