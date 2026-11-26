import ExcelJS from "exceljs"
import { saveAs } from "file-saver"
import {
  agruparPorGrupo,
  agruparPorItem,
  agruparPorMes,
  agruparPorProveedor,
  etiquetaOrden,
  formatoCantidades,
  totalesCompras,
  type ItemCompra,
} from "@/lib/compras"

// Colores institucionales (mismos que lib/excel-export.ts)
const COLOR_PRIMARIO = "1E3A5F"
const COLOR_SECUNDARIO = "DB0455"
const COLOR_GRIS_CLARO = "F5F5F5"
const COLOR_TOTAL = "E8EEF5"
const FORMATO_SOLES = '"S/" #,##0.00'
const FORMATO_NUMERO = "#,##0.##"
const FORMATO_PCT = "0.0%"

const formatoCantidad = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 })

function fechaCorta(iso: string | null): string {
  if (!iso) return ""
  const [a, m, d] = iso.slice(0, 10).split("-")
  return `${d}/${m}/${a}`
}

function encabezado(hoja: ExcelJS.Worksheet, columnas: number, titulo: string, detalle: string) {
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

function titulos(hoja: ExcelJS.Worksheet, textos: string[]) {
  const fila = hoja.getRow(4)
  textos.forEach((t, i) => {
    const celda = fila.getCell(i + 1)
    celda.value = t
    celda.font = { bold: true, color: { argb: "FFFFFF" } }
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR_PRIMARIO } }
    celda.alignment = { horizontal: "center", vertical: "middle", wrapText: true }
  })
  fila.height = 30
}

function estilo(fila: ExcelJS.Row, columnas: number, fondo: string | null, negrita = false) {
  for (let c = 1; c <= columnas; c++) {
    const celda = fila.getCell(c)
    const borde = { style: "thin" as const, color: { argb: "D0D0D0" } }
    celda.border = { top: borde, bottom: borde, left: borde, right: borde }
    if (fondo) celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fondo } }
    if (negrita) celda.font = { bold: true }
  }
}

function formatos(fila: ExcelJS.Row, mapa: Record<number, string>) {
  for (const [col, fmt] of Object.entries(mapa)) fila.getCell(Number(col)).numFmt = fmt
}

interface Hoja {
  nombre: string
  titulo: string
  columnas: { titulo: string; ancho: number; formato?: string; ajustar?: boolean }[]
  filas: (string | number)[][]
  total?: (string | number)[]
}

function agregarHoja(libro: ExcelJS.Workbook, h: Hoja, detalle: string) {
  const hoja = libro.addWorksheet(h.nombre, { views: [{ state: "frozen", ySplit: 4 }] })
  hoja.columns = h.columnas.map((c) => ({ width: c.ancho }))
  encabezado(hoja, h.columnas.length, h.titulo, detalle)
  titulos(hoja, h.columnas.map((c) => c.titulo))
  const fmts: Record<number, string> = {}
  h.columnas.forEach((c, i) => { if (c.formato) fmts[i + 1] = c.formato })

  h.filas.forEach((valores, i) => {
    const fila = hoja.addRow(valores)
    formatos(fila, fmts)
    h.columnas.forEach((c, j) => {
      if (c.ajustar) fila.getCell(j + 1).alignment = { wrapText: true, vertical: "top" }
    })
    estilo(fila, h.columnas.length, i % 2 === 1 ? COLOR_GRIS_CLARO : null)
  })
  if (h.filas.length > 0) {
    hoja.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + h.filas.length, column: h.columnas.length } }
  }
  if (h.total) {
    const fila = hoja.addRow(h.total)
    formatos(fila, fmts)
    estilo(fila, h.columnas.length, COLOR_TOTAL, true)
  }
}

const TIPO = (t: string) => (t === "B" ? "Bien" : "Servicio")

/**
 * Exporta el reporte de compras del año (ya filtrado) a un libro con
 * resumen por grupo, familia, ítem, mes, proveedor y el detalle de órdenes.
 */
export async function exportarComprasExcel(opciones: { anio: number; filtros: string; items: ItemCompra[] }) {
  const { anio, filtros, items } = opciones
  const libro = new ExcelJS.Workbook()
  libro.creator = "SIGA Patrimonio UNAMAD"
  libro.created = new Date()

  const generado = new Date().toLocaleString("es-PE", { dateStyle: "long", timeStyle: "short", timeZone: "America/Lima" })
  const detalle = `Año ${anio} · ${filtros} · Fuente: órdenes de compra y servicio del SIGA (sin anuladas, montos con IGV netos de rebajas) · Generado: ${generado}`
  const total = totalesCompras(items)
  const pct = (m: number) => (total.monto > 0 ? m / total.monto : 0)
  const grupos = agruparPorGrupo(items)

  agregarHoja(libro, {
    nombre: "Por grupo",
    titulo: `COMPRAS ${anio} POR GRUPO DEL CATÁLOGO`,
    columnas: [
      { titulo: "Tipo", ancho: 10 },
      { titulo: "Código", ancho: 9 },
      { titulo: "Grupo", ancho: 60, ajustar: true },
      { titulo: "Naturaleza", ancho: 14 },
      { titulo: "N° órdenes", ancho: 11, formato: FORMATO_NUMERO },
      { titulo: "N° ítems", ancho: 10, formato: FORMATO_NUMERO },
      { titulo: "Monto (S/)", ancho: 18, formato: FORMATO_SOLES },
      { titulo: "% del total", ancho: 11, formato: FORMATO_PCT },
    ],
    filas: grupos.map((g) => [
      TIPO(g.tipo_bien), g.codigo, g.nombre,
      g.tipo_bien === "S" ? "Servicio" : g.esActivo ? "Activo fijo" : "Consumible",
      g.ordenes, g.items, g.monto, pct(g.monto),
    ]),
    total: ["", "", "TOTAL", "", total.ordenes, total.items, total.monto, 1],
  }, detalle)

  agregarHoja(libro, {
    nombre: "Por familia",
    titulo: `COMPRAS ${anio} POR GRUPO Y FAMILIA`,
    columnas: [
      { titulo: "Tipo", ancho: 10 },
      { titulo: "Grupo", ancho: 42, ajustar: true },
      { titulo: "Código familia", ancho: 14 },
      { titulo: "Familia", ancho: 46, ajustar: true },
      { titulo: "N° órdenes", ancho: 11, formato: FORMATO_NUMERO },
      { titulo: "N° ítems", ancho: 10, formato: FORMATO_NUMERO },
      { titulo: "Monto (S/)", ancho: 18, formato: FORMATO_SOLES },
      { titulo: "% del total", ancho: 11, formato: FORMATO_PCT },
    ],
    filas: grupos.flatMap((g) =>
      g.familias.map((f) => [TIPO(g.tipo_bien), g.nombre, f.codigo, f.nombre, f.ordenes, f.items, f.monto, pct(f.monto)])
    ),
    total: ["", "TOTAL", "", "", total.ordenes, total.items, total.monto, 1],
  }, detalle)

  agregarHoja(libro, {
    nombre: "Por ítem",
    titulo: `COMPRAS ${anio} POR ÍTEM (QUÉ SE COMPRÓ Y CUÁNTO)`,
    columnas: [
      { titulo: "Tipo", ancho: 10 },
      { titulo: "Código", ancho: 18 },
      { titulo: "Ítem", ancho: 52, ajustar: true },
      { titulo: "Familia", ancho: 32, ajustar: true },
      { titulo: "Grupo", ancho: 32, ajustar: true },
      { titulo: "Cantidad", ancho: 22, ajustar: true },
      { titulo: "Precio prom. (S/)", ancho: 15, formato: FORMATO_SOLES },
      { titulo: "N° órdenes", ancho: 11, formato: FORMATO_NUMERO },
      { titulo: "Monto (S/)", ancho: 18, formato: FORMATO_SOLES },
    ],
    filas: agruparPorItem(items).map((i) => [
      TIPO(i.tipo_bien), i.codigo, i.nombre, i.familia, i.grupo,
      i.tipo_bien === "B" ? formatoCantidades(i.cantidades, formatoCantidad) : "—",
      i.precioPromedio ?? "", i.ordenes, i.monto,
    ]),
    total: ["", "", "TOTAL", "", "", "", "", total.ordenes, total.monto],
  }, detalle)

  agregarHoja(libro, {
    nombre: "Por mes",
    titulo: `COMPRAS ${anio} POR MES (FECHA DE LA ORDEN)`,
    columnas: [
      { titulo: "Mes", ancho: 14 },
      { titulo: "Bienes (S/)", ancho: 18, formato: FORMATO_SOLES },
      { titulo: "Servicios (S/)", ancho: 18, formato: FORMATO_SOLES },
      { titulo: "Total (S/)", ancho: 18, formato: FORMATO_SOLES },
      { titulo: "N° órdenes", ancho: 11, formato: FORMATO_NUMERO },
      { titulo: "% del total", ancho: 11, formato: FORMATO_PCT },
    ],
    filas: agruparPorMes(items).map((m) => [m.nombre, m.bienes, m.servicios, m.monto, m.ordenes, pct(m.monto)]),
    total: ["TOTAL",
      items.filter((i) => i.tipo_bien === "B").reduce((s, i) => s + i.monto_soles, 0),
      items.filter((i) => i.tipo_bien === "S").reduce((s, i) => s + i.monto_soles, 0),
      total.monto, total.ordenes, 1],
  }, detalle)

  agregarHoja(libro, {
    nombre: "Por proveedor",
    titulo: `COMPRAS ${anio} POR PROVEEDOR`,
    columnas: [
      { titulo: "RUC", ancho: 14 },
      { titulo: "Proveedor", ancho: 46, ajustar: true },
      { titulo: "Rubro principal (grupo)", ancho: 42, ajustar: true },
      { titulo: "N° órdenes", ancho: 11, formato: FORMATO_NUMERO },
      { titulo: "Monto (S/)", ancho: 18, formato: FORMATO_SOLES },
      { titulo: "% del total", ancho: 11, formato: FORMATO_PCT },
    ],
    filas: agruparPorProveedor(items).map((p) => [p.ruc ?? "", p.nombre, p.grupoPrincipal, p.ordenes, p.monto, pct(p.monto)]),
    total: ["", "TOTAL", "", total.ordenes, total.monto, 1],
  }, detalle)

  agregarHoja(libro, {
    nombre: "Detalle",
    titulo: `DETALLE DE ÍTEMS COMPRADOS EN ${anio}`,
    columnas: [
      { titulo: "Orden", ancho: 13 },
      { titulo: "Fecha", ancho: 11 },
      { titulo: "Código", ancho: 18 },
      { titulo: "Ítem", ancho: 50, ajustar: true },
      { titulo: "Familia", ancho: 30, ajustar: true },
      { titulo: "Grupo", ancho: 30, ajustar: true },
      { titulo: "Cantidad", ancho: 11, formato: FORMATO_NUMERO },
      { titulo: "Unidad", ancho: 12 },
      { titulo: "Monto (S/)", ancho: 15, formato: FORMATO_SOLES },
      { titulo: "Proveedor", ancho: 36, ajustar: true },
      { titulo: "RUC", ancho: 13 },
    ],
    filas: items.map((i) => [
      etiquetaOrden(i.tipo_bien, i.nro_orden, anio), fechaCorta(i.fecha_orden), i.item_codigo,
      i.item_nombre ?? "", i.familia_nombre ?? "", i.grupo_nombre ?? "",
      i.tipo_bien === "B" ? i.cantidad : "", i.tipo_bien === "B" ? i.unidad ?? "" : "",
      i.monto_soles, i.proveedor ?? "", i.ruc ?? "",
    ]),
    total: ["TOTAL", "", "", "", "", "", "", "", total.monto, "", ""],
  }, detalle)

  const buffer = await libro.xlsx.writeBuffer()
  saveAs(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `compras-unamad-${anio}.xlsx`
  )
}
