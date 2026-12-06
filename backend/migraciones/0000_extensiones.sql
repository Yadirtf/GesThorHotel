-- Extensiones base del núcleo PMS.
-- btree_gist: restricciones de exclusión por rango de fechas (impide asignar una habitación a dos estadías que se cruzan).
-- pgcrypto: gen_random_uuid() y utilidades criptográficas.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pgcrypto;
