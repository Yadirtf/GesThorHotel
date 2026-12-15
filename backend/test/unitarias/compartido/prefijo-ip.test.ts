import { describe, expect, it } from 'vitest';
import { prefijoIp } from '../../../src/compartido/presentacion/red/prefijo-ip';

describe('prefijoIp', () => {
  it('IPv4: el límite usa la dirección; lo guardado, la /24', () => {
    expect(prefijoIp('203.0.113.77', 'limite')).toBe('203.0.113.77');
    expect(prefijoIp('203.0.113.77', 'guardar')).toBe('203.0.113.0/24');
    expect(prefijoIp('::ffff:203.0.113.77', 'limite')).toBe('203.0.113.77');
  });

  it('IPv6: toda la /64 cuenta como un cliente, escrita igual aunque venga abreviada', () => {
    const a = prefijoIp('2001:db8:aa:1::1', 'limite');
    expect(a).toBe('2001:db8:aa:1::/64');
    expect(prefijoIp('2001:0DB8:00aa:0001:ffff:1:2:3', 'limite')).toBe(a);
    expect(prefijoIp('2001:db8:aa:1::1', 'guardar')).toBe('2001:db8:aa::/48');
    expect(prefijoIp('::1', 'limite')).toBe('0:0:0:0::/64');
    expect(prefijoIp('fe80::1%eth0', 'limite')).toBe('fe80:0:0:0::/64');
  });

  it('lo que no es IP no se guarda tal cual', () => {
    expect(prefijoIp('no-es-ip', 'guardar')).toBe('desconocida');
    expect(prefijoIp('', 'limite')).toBe('desconocida');
  });
});
