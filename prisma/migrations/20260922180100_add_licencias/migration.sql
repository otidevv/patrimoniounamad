-- AlterEnum
ALTER TYPE "Modulo" ADD VALUE 'LICENCIAS';

-- CreateTable
CREATE TABLE "licencias" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "proveedor" TEXT,
    "cantidad" INTEGER,
    "montoSoles" DOUBLE PRECISION,
    "sigaAnoEje" INTEGER,
    "sigaTipoBien" TEXT,
    "sigaNroOrden" INTEGER,
    "sigaItem" TEXT,
    "fechaOrden" TIMESTAMP(3),
    "fechaInicio" TIMESTAMP(3),
    "fechaFin" TIMESTAMP(3),
    "dependenciaId" TEXT,
    "responsable" TEXT,
    "observaciones" TEXT,
    "renovable" BOOLEAN NOT NULL DEFAULT true,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "registradoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "licencias_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "licencias_fechaFin_idx" ON "licencias"("fechaFin");

-- CreateIndex
CREATE UNIQUE INDEX "licencias_sigaAnoEje_sigaTipoBien_sigaNroOrden_sigaItem_key" ON "licencias"("sigaAnoEje", "sigaTipoBien", "sigaNroOrden", "sigaItem");

-- AddForeignKey
ALTER TABLE "licencias" ADD CONSTRAINT "licencias_dependenciaId_fkey" FOREIGN KEY ("dependenciaId") REFERENCES "dependencias"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licencias" ADD CONSTRAINT "licencias_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

