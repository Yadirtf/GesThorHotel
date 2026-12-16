import { createHash, randomBytes } from 'node:crypto';
import type { GeneradorTokens } from '../aplicacion/puertos/invitaciones';

/** 32 bytes del sistema operativo en base64url; a la base solo va su SHA-256 (como los refresh, ADR-0012). */
export const tokensInvitacion: GeneradorTokens = {
  nuevo() {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: createHash('sha256').update(token, 'utf8').digest() };
  },
};
