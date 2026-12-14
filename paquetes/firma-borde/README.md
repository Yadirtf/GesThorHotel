# @gesthor/firma-borde

Firma HMAC-SHA256 de las peticiones entre los Workers de borde y la API ([ADR-0010](../../Docs/decisiones/0010-workers-de-borde-y-firma.md)).
Solo usa Web Crypto y `@gesthor/dominio`: el mismo código firma en un Worker y verifica en Node.

```ts
import { CABECERA_FIRMA, firmarPeticion, verificarPeticion } from '@gesthor/firma-borde';

const firma = await firmarPeticion(
  { metodo: 'POST', ruta: '/api/v1/x', cuerpo },
  { secreto, ahora },
);
// cabecera x-gesthor-firma: t=<segundos>,n=<nonce>,v1=<hmac hex>

const r = await verificarPeticion(
  { metodo, ruta, cuerpo },
  { secretos: [vigente, anterior], cabecera, ahora },
);
// r.ok → registra r.valor.nonce hasta r.valor.venceEn (RegistroNonces) para rechazar repeticiones
```

| Regla                | Valor                                                                                                           |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Texto firmado        | `v1`, emisor, destino, marca de tiempo, nonce, método, ruta con query y SHA-256 del cuerpo crudo, uno por línea |
| Llave de un servicio | `HMAC-SHA256(maestro, "gesthor-borde-v1:<servicio>")` en hex                                                    |
| Rutas                | sin `//`, `\`, `.`, `..` ni `#` (se reescribirían en el camino)                                                 |
| Ventana              | ±300 s                                                                                                          |
| Secreto              | al menos 32 bytes; se aceptan varios para rotar                                                                 |
| Cuerpo               | hasta 1 MiB                                                                                                     |
| Comparación          | `crypto.subtle.verify`, en tiempo constante                                                                     |
