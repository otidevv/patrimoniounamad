import ExcelJS from "exceljs"
import { saveAs } from "file-saver"
import { ETIQUETAS_ESTADO, etiquetaTipoLicencia, type EstadoLicencia, type FilaReporteTipo } from "@/lib/licencias"

export interface LicenciaExcel {
  nombre: string
  tipo: string
  proveedor: string | null
  cantidad: number | null
  montoSoles: number | null
  sigaAnoEje: number | null
  sigaTipoBien: string | null
  sigaNroOrden: number | null
  fechaInicio: string | null
  fechaFin: string | null
  dependencia: { nombre: string; siglas: string | null } | null
  responsable: string | null
  estado: EstadoLicencia
}

// Colores institucionales (mismos que lib/excel-export.ts)
const COLOR_PRIMARIO = "1E3A5F"
const COLOR_SECUNDARIO = "DB0455"
const COLOR_GRIS_CLARO = "F5F5F5"
const FORMATO_SOLES = '"S/" #,##0.00'

function fechaCorta(iso: string | null): string {
  if (!iso) return ""
  const [a, m, d] = iso.slice(0, 10).split("-")
  return `${d}/${m}/${a}`
}

function orden(l: LicenciaExcel): string {
  if (!l.sigaTipoBien || l.sigaNroOrden === null || l.sigaAnoEje === null) return ""
  return `${l.sigaTipoBien === "B" ? "OC" : "OS"} ${l.sigaNroOrden}-${l.sigaAnoEje}`
}

function encabezadoHoja(hoja: ExcelJS.Worksheet, columnas: number, titulo: string, detalle: string) {
  const ultima = hoja.getColumn(columnas).letter
  const filas: [string, Partial<ExcelJS.Font>, string | null][] = [
    ["SISTEMA DE GESTIÓN PATRIMONIAL - UNAMAD", { bold: true, size: 14, color: { argb: "FFFFFF" } }, COLOR_PRIMARIO],
    [titulo, { bold: true, size: 12, color: { argb: "FFFFFF" } }, COLOR_SECUNDARIO],
    [detalle, { italic: true, size: 10, color: { argb: "666666" } }, null],
  ]
  filas.forEach(([texto, fuente, fondo], i) => {
    const n = i + 1
    hoja.mergeCells(`A${n}:${ultima}${n}`)
    const celda = hoja.getCell(`A${n}`)
    celda.value = texto
    celda.font = fuente
    celda.alignment = { horizontal: fondo ? "center" : "left", vertical: "middle", wrapText: true }
    if (fondo) celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fondo } }
    hoja.getRow(n).height = fondo ? 24 : 32
  })
}

function filaTitulos(hoja: ExcelJS.Worksheet, numero: number, titulos: string[]) {
  const fila = hoja.getRow(numero)
  titulos.forEach((t, i) => {
    const celda = fila.getCell(i + 1)
    celda.value = t
    celda.font = { bold: true, color: { argb: "FFFFFF" } }
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR_PRIMARIO } }
    celda.alignment = { horizontal: "center", vertical: "middle", wrapText: true }
  })
  fila.height = 30
}

function bordes(fila: ExcelJS.Row, columnas: number, zebra: boolean) {
  for (let c = 1; c <= columnas; c++) {
    const celda = fila.getCell(c)
    celda.border = {
      top: { style: "thin", color: { argb: "D0D0D0" } },
      bottom: { style: "thin", color: { argb: "D0D0D0" } },
      left: { style: "thin", color: { argb: "D0D0D0" } },
      right: { style: "thin", color: { argb: "D0D0D0" } },
    }
    if (zebra) celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR_GRIS_CLARO } }
  }
}

function hojaDetalle(libro: ExcelJS.Workbook, nombre: string, licencias: LicenciaExcel[], titulo: string, detalle: string) {
  const hoja = libro.addWorksheet(nombre, { views: [{ state: "frozen", ySplit: 4 }] })
  const titulos = ["N°", "Licencia", "Tipo", "Cantidad", "Monto (S/)", "Orden SIGA", "Proveedor",
    "Inicio vigencia", "Fin vigencia", "Estado actual", "Dependencia / responsable"]
  hoja.columns = [6, 42, 30, 11, 15, 14, 34, 14, 14, 16, 34].map((width) => ({ width }))
  encabezadoHoja(hoja, titulos.length, titulo, detalle)
  filaTitulos(hoja, 4, titulos)

  licencias.forEach((l, i) => {
    const fila = hoja.addRow([
      i + 1,
      l.nombre,
      etiquetaTipoLicencia(l.tipo),
      l.cantidad ?? "",
      l.montoSoles ?? "",
      orden(l),
      l.proveedor ?? "",
      fechaCorta(l.fechaInicio),
      l.fechaFin ? fechaCorta(l.fechaFin) : "Perpetua / sin fecha",
      ETIQUETAS_ESTADO[l.estado],
      l.dependencia?.siglas || l.dependencia?.nombre || l.responsable || "",
    ])
    fila.getCell(2).alignment = { wrapText: true, vertical: "top" }
    fila.getCell(5).numFmt = FORMATO_SOLES
    bordes(fila, titulos.length, i % 2 === 1)
  })
  hoja.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + licencias.length, column: titulos.length } }
}

function generadoEl(): string {
  return new Date().toLocaleString("es-PE", { dateStyle: "long", timeStyle: "short", timeZone: "America/Lima" })
}

/** Reporte de licencias vigentes a una fecha de corte, resumido por tipo. */
export async function exportarReporteVigentesExcel(opciones: {
  corte: string // AAAA-MM-DD
  soloSoftware: boolean
  filas: FilaReporteTipo[]
  total: Omit<FilaReporteTipo, "tipo" | "etiqueta" | "esSoftware">
  licencias: LicenciaExcel[]
}) {
  const { corte, soloSoftware, filas, total, licencias } = opciones
  const libro = new ExcelJS.Workbook()
  libro.creator = "SIGA Patrimonio UNAMAD"
  libro.created = new Date()

  const alcance = soloSoftware ? "Solo licencias de software (excluye certificados SSL y suscripciones a contenido)" : "Incluye certificados SSL y suscripciones a contenido"
  const detalle = `Fecha de corte: ${fechaCorta(corte)} · ${alcance} · Generado: ${generadoEl()}`

  const hoja = libro.addWorksheet("Resumen por tipo")
  const titulos = ["Tipo de licencia", "Cantidad de licencias", "N° de adquisiciones", "Sin cantidad (contadas como 1)", "Perpetuas / sin fecha de fin", "Monto (S/)"]
  hoja.columns = [48, 16, 16, 18, 18, 18].map((width) => ({ width }))
  encabezadoHoja(hoja, titulos.length, `LICENCIAS VIGENTES AL ${fechaCorta(corte)} SEGÚN SU TIPO`, detalle)
  filaTitulos(hoja, 4, titulos)

  filas.forEach((f, i) => {
    const fila = hoja.addRow([f.etiqueta, f.cantidad, f.registros, f.registrosSinCantidad, f.perpetuas, f.montoSoles])
    fila.getCell(6).numFmt = FORMATO_SOLES
    bordes(fila, titulos.length, i % 2 === 1)
  })
  const filaTotal = hoja.addRow(["TOTAL", total.cantidad, total.registros, total.registrosSinCantidad, total.perpetuas, total.montoSoles])
  filaTotal.font = { bold: true }
  filaTotal.getCell(6).numFmt = FORMATO_SOLES
  bordes(filaTotal, titulos.length, false)

  hoja.addRow([])
  const nota = hoja.addRow([
    "Criterio: una licencia está vigente si su vigencia empezó en o antes de la fecha de corte y termina en o después de ella. " +
      "Las que no tienen fecha de fin se consideran perpetuas y cuentan si siguen activas.",
  ])
  hoja.mergeCells(`A${nota.number}:F${nota.number}`)
  nota.getCell(1).alignment = { wrapText: true }
  nota.getCell(1).font = { italic: true, size: 9, color: { argb: "666666" } }
  nota.height = 30

  hojaDetalle(libro, "Detalle", licencias, `DETALLE DE LICENCIAS VIGENTES AL ${fechaCorta(corte)}`, detalle)

  const buffer = await libro.xlsx.writeBuffer()
  saveAs(new Blob([buffer]), `licencias_vigentes_${corte}.xlsx`)
}

/** Listado de licencias con los filtros aplicados en pantalla. */
export async function exportarLicenciasExcel(licencias: LicenciaExcel[], descripcionFiltros: string) {
  const libro = new ExcelJS.Workbook()
  libro.creator = "SIGA Patrimonio UNAMAD"
  libro.created = new Date()
  hojaDetalle(libro, "Licencias", licencias, "REGISTRO DE LICENCIAS Y SUSCRIPCIONES",
    `${descripcionFiltros} · Generado: ${generadoEl()}`)
  const buffer = await libro.xlsx.writeBuffer()
  saveAs(new Blob([buffer]), `licencias_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export interface OrdenSigaExcel {
  ano_eje: number
  tipo_bien: string
  nro_orden: number
  item_codigo: string
  nombre_item: string | null
  cantidad: number | null
  monto_soles: number | null
  proveedor: string | null
  ruc: string | null
  fecha_orden: string | null
  fecha_recepcion: string | null
  concepto: string | null
  tipo_sugerido: string
  licencia_id: string | null
}

/** Órdenes de compra/servicio de licencias del SIGA, con los filtros de pantalla. */
export async function exportarOrdenesSigaExcel(ordenes: OrdenSigaExcel[], descripcionFiltros: string) {
  const libro = new ExcelJS.Workbook()
  libro.creator = "SIGA Patrimonio UNAMAD"
  libro.created = new Date()

  const hoja = libro.addWorksheet("Órdenes SIGA", { views: [{ state: "frozen", ySplit: 4 }] })
  const titulos = ["N°", "Fecha orden", "Orden", "Código ítem", "Ítem", "Tipo sugerido", "Cantidad",
    "Monto (S/)", "Proveedor", "RUC", "Fecha recepción", "Concepto", "Registrada"]
  hoja.columns = [6, 12, 14, 16, 42, 28, 10, 15, 34, 13, 13, 60, 11].map((width) => ({ width }))
  encabezadoHoja(hoja, titulos.length, "ÓRDENES DE LICENCIAS Y SUSCRIPCIONES EN EL SIGA",
    `${descripcionFiltros} · Generado: ${generadoEl()}`)
  filaTitulos(hoja, 4, titulos)

  ordenes.forEach((o, i) => {
    const fila = hoja.addRow([
      i + 1,
      fechaCorta(o.fecha_orden),
      `${o.tipo_bien === "B" ? "OC" : "OS"} ${o.nro_orden}-${o.ano_eje}`,
      o.item_codigo,
      o.nombre_item ?? "",
      etiquetaTipoLicencia(o.tipo_sugerido),
      // En órdenes de servicio el SIGA guarda el monto en CANT_ITEM
      o.tipo_bien === "B" ? (o.cantidad ?? "") : "",
      o.monto_soles ?? "",
      o.proveedor?.trim() ?? "",
      o.ruc ?? "",
      fechaCorta(o.fecha_recepcion),
      o.concepto?.trim() ?? "",
      o.licencia_id ? "Sí" : "No",
    ])
    fila.getCell(5).alignment = { wrapText: true, vertical: "top" }
    fila.getCell(12).alignment = { wrapText: true, vertical: "top" }
    fila.getCell(8).numFmt = FORMATO_SOLES
    bordes(fila, titulos.length, i % 2 === 1)
  })
  hoja.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + ordenes.length, column: titulos.length } }

  const buffer = await libro.xlsx.writeBuffer()
  saveAs(new Blob([buffer]), `ordenes_licencias_siga_${new Date().toISOString().slice(0, 10)}.xlsx`)
}
