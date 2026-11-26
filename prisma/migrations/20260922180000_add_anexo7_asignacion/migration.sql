-- Columnas del Anexo 7 que estaban en el schema sin migración (se aplicaron
-- con db push). IF NOT EXISTS para no fallar en bases que ya las tienen.
ALTER TABLE "asignaciones_inventario" ADD COLUMN IF NOT EXISTS "anexo7Url" TEXT;
ALTER TABLE "asignaciones_inventario" ADD COLUMN IF NOT EXISTS "anexo7GeneradoAt" TIMESTAMP(3);
ALTER TABLE "asignaciones_inventario" ADD COLUMN IF NOT EXISTS "anexo7FirmaInventariadorAt" TIMESTAMP(3);
ALTER TABLE "asignaciones_inventario" ADD COLUMN IF NOT EXISTS "anexo7FirmaUsuarioAt" TIMESTAMP(3);
