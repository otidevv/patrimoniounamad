-- Permisos del nuevo módulo LICENCIAS (va en migración aparte porque un valor
-- de enum recién agregado no puede usarse en la misma transacción).
-- ADMIN tiene todo por código; JEFE_PATRIMONIO recibe acceso completo.
INSERT INTO "permisos_rol" ("id", "rolId", "modulo", "ver", "crear", "editar", "eliminar", "reportes", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, r."id", 'LICENCIAS', true,
       r."codigo" IN ('ADMIN', 'JEFE_PATRIMONIO'),
       r."codigo" IN ('ADMIN', 'JEFE_PATRIMONIO'),
       r."codigo" IN ('ADMIN', 'JEFE_PATRIMONIO'),
       true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "roles" r
WHERE r."codigo" IN ('ADMIN', 'JEFE_PATRIMONIO')
ON CONFLICT ("rolId", "modulo") DO NOTHING;
