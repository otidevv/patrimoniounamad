import ExcelJS from "exceljs"
import { saveAs } from "file-saver"

// Bien tal como lo devuelve /api/patrimonio/buscar (solo los campos exportados)
export interface BienBusquedaExcel {
  codigo_patrimonial: string
  descripcion: string
  marca: string | null
  modelo: string | null
  serie: string | null
  color: string | null
  nombre_depend: string | null
  abreviatura: string | null
  responsable: string | null
  usuario: string | null
  ubicacion_fisica: string | null
  nombre_sede: string | null
  fecha_alta: string | null // dd/mm/aaaa (ya formateada por el SIGA)
  valor_compra: number | null
  valor_neto: number | null
}

// Colores institucionales (mismos que lib/excel-export.ts)
const COLOR_PRIMARIO = "1E3A5F"
const COLOR_SECUNDARIO = "DB0455"
const COLOR_GRIS_CLARO = "F5F5F5"
const FORMATO_SOLES = '"S/" #,##0.00'

const COLUMNAS: { titulo: string; ancho: number }[] = [
  { titulo: "N°", ancho: 6 },
  { titulo: "Código patrimonial", ancho: 16 },
  { titulo: "Descripción", ancho: 42 },
  { titulo: "Marca", ancho: 16 },
  { titulo: "Modelo", ancho: 20 },
  { titulo: "Serie", ancho: 22 },
  { titulo: "Color", ancho: 12 },
  { titulo: "Dependencia", ancho: 36 },
  { titulo: "Responsable", ancho: 32 },
  { titulo: "Usuario final", ancho: 32 },
  { titulo: "Ubicación física", ancho: 28 },
  { titulo: "Sede", ancho: 26 },
  { titulo: "Fecha de alta", ancho: 13 },
  { titulo: "Valor de compra", ancho: 15 },
  { titulo: "Valor neto", ancho: 15 },
]

/**
 * Relación de bienes de una búsqueda (p. ej. "laptop") para descargar.
 * `criterio` se imprime en la cabecera: qué se buscó y qué filtros había.
 */
export async function exportarBusquedaBienesExcel(bienes: BienBusquedaExcel[], criterio: string) {
  const libro = new ExcelJS.Workbook()
  libro.creator = "SIGA Patrimonio UNAMAD"
  libro.created = new Date()

  const hoja = libro.addWorksheet("Bienes", { views: [{ state: "frozen", ySplit: 4 }] })
  hoja.columns = COLUMNAS.map((c) => ({ width: c.ancho }))
  const ultima = hoja.getColumn(COLUMNAS.length).letter

  const cabecera: [string, Partial<ExcelJS.Font>, string | null][] = [
    ["SISTEMA DE GESTIÓN PATRIMONIAL - UNAMAD", { bold: true, size: 14, color: { argb: "FFFFFF" } }, COLOR_PRIMARIO],
    ["RELACIÓN DE BIENES PATRIMONIALES", { bold: true, size: 12, color: { argb: "FFFFFF" } }, COLOR_SECUNDARIO],
    [
      `${criterio} · ${bienes.length} bienes · Generado: ${new Date().toLocaleString("es-PE", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: "America/Lima",
      })}`,
      { italic: true, size: 10, color: { argb: "666666" } },
      null,
    ],
  ]
  cabecera.forEach(([texto, fuente, fondo], i) => {
    const n = i + 1
    hoja.mergeCells(`A${n}:${ultima}${n}`)
    const celda = hoja.getCell(`A${n}`)
    celda.value = texto
    celda.font = fuente
    celda.alignment = { horizontal: fondo ? "center" : "left", vertical: "middle" }
    if (fondo) celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fondo } }
    hoja.getRow(n).height = 24
  })

  const titulos = hoja.getRow(4)
  COLUMNAS.forEach((c, i) => {
    const celda = titulos.getCell(i + 1)
    celda.value = c.titulo
    celda.font = { bold: true, color: { argb: "FFFFFF" } }
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR_PRIMARIO } }
    celda.alignment = { horizontal: "center", vertical: "middle", wrapText: true }
  })
  titulos.height = 30

  bienes.forEach((b, i) => {
    const fila = hoja.addRow([
      i + 1,
      b.codigo_patrimonial,
      b.descripcion,
      b.marca ?? "",
      b.modelo ?? "",
      b.serie ?? "",
      b.color ?? "",
      b.nombre_depend ?? b.abreviatura ?? "",
      b.responsable ?? "",
      b.usuario ?? "",
      b.ubicacion_fisica ?? "",
      b.nombre_sede ?? "",
      b.fecha_alta ?? "",
      b.valor_compra ?? "",
      b.valor_neto ?? "",
    ])
    // Código como texto para no perder ceros a la izquierda
    fila.getCell(2).numFmt = "@"
    fila.getCell(3).alignment = { wrapText: true, vertical: "top" }
    fila.getCell(14).numFmt = FORMATO_SOLES
    fila.getCell(15).numFmt = FORMATO_SOLES
    for (let c = 1; c <= COLUMNAS.length; c++) {
      const celda = fila.getCell(c)
      celda.border = {
        top: { style: "thin", color: { argb: "D0D0D0" } },
        bottom: { style: "thin", color: { argb: "D0D0D0" } },
        left: { style: "thin", color: { argb: "D0D0D0" } },
        right: { style: "thin", color: { argb: "D0D0D0" } },
      }
      if (i % 2 === 1) celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR_GRIS_CLARO } }
    }
  })

  const suma = (campo: "valor_compra" | "valor_neto") => bienes.reduce((t, b) => t + (b[campo] ?? 0), 0)
  const total = hoja.addRow([])
  total.getCell(13).value = "TOTAL"
  total.getCell(14).value = suma("valor_compra")
  total.getCell(15).value = suma("valor_neto")
  total.font = { bold: true }
  total.getCell(14).numFmt = FORMATO_SOLES
  total.getCell(15).numFmt = FORMATO_SOLES

  hoja.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + bienes.length, column: COLUMNAS.length } }

  const buffer = await libro.xlsx.writeBuffer()
  saveAs(new Blob([buffer]), `relacion_bienes_${new Date().toISOString().slice(0, 10)}.xlsx`)
}
