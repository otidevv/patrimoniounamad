-- AlterTable
ALTER TABLE "licencias" ADD COLUMN     "tipo" TEXT NOT NULL DEFAULT 'OTRO';

-- CreateIndex
CREATE INDEX "licencias_tipo_idx" ON "licencias"("tipo");

