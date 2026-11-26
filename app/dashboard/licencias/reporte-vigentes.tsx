"use client"

import { useMemo, useState } from "react"
import { AlertTriangle, FileSpreadsheet, Info, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { etiquetaTipoLicencia, reporteVigentesPorTipo } from "@/lib/licencias"
import { exportarReporteVigentesExcel } from "@/lib/excel-export-licencias"
import type { Licencia } from "./licencias-cliente"

const formatoSoles = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" })
const formatoEntero = new Intl.NumberFormat("es-PE")

function aFechaCorta(iso: string | null): string {
  if (!iso) return "—"
  const [a, m, d] = iso.slice(0, 10).split("-")
  return `${d}/${m}/${a}`
}

function hoyIso(): string {
  // Fecha de Lima (UTC-5, sin horario de verano)
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

interface Props {
  licencias: Licencia[]
  cargando: boolean
}

export function ReporteVigentes({ licencias, cargando }: Props) {
  const anioActual = new Date().getFullYear()
  // Por defecto el cierre del año anterior (p. ej. pregunta 31: cierre de 2025)
  const [corte, setCorte] = useState(`${anioActual - 1}-12-31`)
  const [soloSoftware, setSoloSoftware] = useState(true)
  const [exportando, setExportando] = useState(false)

  const atajos = [
    { etiqueta: `Cierre ${anioActual - 1}`, valor: `${anioActual - 1}-12-31` },
    { etiqueta: `Cierre ${anioActual - 2}`, valor: `${anioActual - 2}-12-31` },
    { etiqueta: "Hoy", valor: hoyIso() },
  ]

  const reporte = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(corte)) return null
    return reporteVigentesPorTipo(licencias, new Date(`${corte}T00:00:00.000Z`), { soloSoftware })
  }, [licencias, corte, soloSoftware])

  const excluidas = useMemo(
    () => (reporte && soloSoftware
      ? reporteVigentesPorTipo(licencias, reporte.corte).licencias.length - reporte.licencias.length
      : 0),
    [licencias, reporte, soloSoftware]
  )

  const sinClasificar = reporte?.licencias.filter((l) => l.tipo === "OTRO").length ?? 0

  const exportar = async () => {
    if (!reporte) return
    setExportando(true)
    try {
      await exportarReporteVigentesExcel({
        corte,
        soloSoftware,
        filas: reporte.filas,
        total: reporte.total,
        licencias: reporte.licencias,
      })
    } catch {
      toast.error("No se pudo generar el Excel")
    } finally {
      setExportando(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Licencias vigentes a una fecha de corte, según su tipo</CardTitle>
        <CardDescription>
          Para responder, por ejemplo, «cantidad de licencias vigentes de software que tiene la entidad al cierre
          del año {anioActual - 1}, según su tipo».
        </CardDescription>
        <div className="flex flex-wrap items-end gap-3 pt-2">
          <div className="grid gap-1.5">
            <Label htmlFor="corte">Fecha de corte</Label>
            <Input
              id="corte"
              type="date"
              value={corte}
              onChange={(e) => setCorte(e.target.value)}
              className="w-[170px]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {atajos.map((a) => (
              <Button
                key={a.etiqueta}
                type="button"
                size="sm"
                variant={corte === a.valor ? "default" : "outline"}
                onClick={() => setCorte(a.valor)}
              >
                {a.etiqueta}
              </Button>
            ))}
          </div>
          <label className="flex items-center gap-2 pb-1.5 text-sm">
            <Switch checked={soloSoftware} onCheckedChange={setSoloSoftware} />
            Solo software (excluir certificados SSL y suscripciones a contenido)
          </label>
          <Button
            variant="outline"
            size="sm"
            onClick={exportar}
            disabled={!reporte || reporte.filas.length === 0 || exportando}
            className="ml-auto"
          >
            {exportando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
            Exportar Excel
          </Button>
        </div>
      </CardHeader>

      <CardContent className="grid gap-4">
        {cargando ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : !reporte ? (
          <p className="py-6 text-center text-muted-foreground">Indica una fecha de corte válida.</p>
        ) : reporte.filas.length === 0 ? (
          <p className="py-6 text-center text-muted-foreground">
            No hay licencias registradas vigentes al {aFechaCorta(corte)}. Regístralas desde la pestaña «Órdenes del
            SIGA» (incluye el año anterior al corte: las licencias anuales compradas entonces pueden seguir vigentes).
          </p>
        ) : (
          <>
            <p className="text-lg">
              Al <strong>{aFechaCorta(corte)}</strong> la entidad tenía{" "}
              <strong className="tabular-nums">{formatoEntero.format(reporte.total.cantidad)}</strong> licencias{" "}
              {soloSoftware ? "de software " : ""}vigentes en{" "}
              <strong className="tabular-nums">{reporte.total.registros}</strong> adquisiciones, por{" "}
              <strong className="tabular-nums">{formatoSoles.format(reporte.total.montoSoles)}</strong>.
            </p>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo de licencia</TableHead>
                    <TableHead className="text-right">Cantidad de licencias</TableHead>
                    <TableHead className="text-right">Adquisiciones</TableHead>
                    <TableHead className="text-right">Monto</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reporte.filas.map((f) => (
                    <TableRow key={f.tipo}>
                      <TableCell className={cn(!f.esSoftware && "text-muted-foreground")}>
                        {f.etiqueta}
                        {f.registrosSinCantidad > 0 && (
                          <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">
                            ({f.registrosSinCantidad} sin cantidad)
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatoEntero.format(f.cantidad)}</TableCell>
                      <TableCell className="text-right tabular-nums">{f.registros}</TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap">{formatoSoles.format(f.montoSoles)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell className="font-semibold">Total</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatoEntero.format(reporte.total.cantidad)}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{reporte.total.registros}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatoSoles.format(reporte.total.montoSoles)}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>

            {(reporte.total.registrosSinCantidad > 0 || sinClasificar > 0 || reporte.total.perpetuas > 0) && (
              <div className="grid gap-1.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <div className="flex items-center gap-2 font-medium">
                  <AlertTriangle className="h-4 w-4" />
                  Revisa antes de reportar
                </div>
                <ul className="ml-6 list-disc">
                  {reporte.total.registrosSinCantidad > 0 && (
                    <li>
                      {reporte.total.registrosSinCantidad} adquisición(es) sin cantidad de licencias: se contaron como 1.
                      Complétalas en «Registradas» (p. ej. número de cuentas de correo o usuarios).
                    </li>
                  )}
                  {sinClasificar > 0 && <li>{sinClasificar} licencia(s) con tipo «Otro software».</li>}
                  {reporte.total.perpetuas > 0 && (
                    <li>{reporte.total.perpetuas} licencia(s) sin fecha de fin, contadas como perpetuas.</li>
                  )}
                </ul>
              </div>
            )}

            <div className="flex items-start gap-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Vigente = inicio de vigencia en o antes del corte y fin en o después. Sin fecha de fin se considera
                perpetua mientras siga activa.
                {excluidas > 0 && ` Se excluyeron ${excluidas} certificado(s) o suscripción(es) a contenido.`}
              </span>
            </div>

            <details className="rounded-md border">
              <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
                Ver detalle ({reporte.licencias.length} adquisiciones)
              </summary>
              <div className="overflow-x-auto border-t">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Licencia</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead className="text-right">Cant.</TableHead>
                      <TableHead>Orden</TableHead>
                      <TableHead>Inicio</TableHead>
                      <TableHead>Fin</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reporte.licencias.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="max-w-[340px] whitespace-normal">
                          <div className="font-medium">{l.nombre}</div>
                          {l.proveedor && <div className="text-xs text-muted-foreground">{l.proveedor}</div>}
                        </TableCell>
                        <TableCell className="text-sm">{etiquetaTipoLicencia(l.tipo)}</TableCell>
                        <TableCell className="text-right tabular-nums">{l.cantidad ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {l.sigaNroOrden !== null && l.sigaAnoEje !== null
                            ? `${l.sigaTipoBien === "B" ? "OC" : "OS"} ${l.sigaNroOrden}-${l.sigaAnoEje}`
                            : "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{aFechaCorta(l.fechaInicio)}</TableCell>
                        <TableCell className="whitespace-nowrap">{l.fechaFin ? aFechaCorta(l.fechaFin) : "Perpetua"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </details>
          </>
        )}
      </CardContent>
    </Card>
  )
}
