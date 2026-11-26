// Lógica pura del reporte de compras (sin acceso a BD, para probarla con Jest).
// Agrupa los ítems de las órdenes de compra/servicio del SIGA según su
// clasificación en el catálogo: Grupo → Familia → Ítem.

export type TipoCompra = "B" | "S"
export type Naturaleza = "TODOS" | "CONSUMIBLE" | "ACTIVO"

export interface ItemCompra {
  tipo_bien: TipoCompra
  nro_orden: number
  fecha_orden: string | null
  grupo_codigo: string
  grupo_nombre: string | null
  familia_codigo: string
  familia_nombre: string | null
  item_codigo: string
  item_nombre: string | null
  unidad: string | null
  cantidad: number
  monto_soles: number
  es_activo: boolean
  proveedor: string | null
  ruc: string | null
}

export interface FiltroCompras {
  tipo?: TipoCompra | "TODOS"
  naturaleza?: Naturaleza
  texto?: string
  grupo?: string | null
  mes?: number | null // 1..12
}

export const NOMBRES_MES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
]

export function normalizar(texto: string): string {
  return texto.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim()
}

export function etiquetaOrden(tipo: TipoCompra, nro: number, anio: number | string): string {
  return `${tipo === "B" ? "OC" : "OS"} ${nro}-${anio}`
}

export function mesDe(item: Pick<ItemCompra, "fecha_orden">): number | null {
  if (!item.fecha_orden) return null
  const m = Number(item.fecha_orden.slice(5, 7))
  return m >= 1 && m <= 12 ? m : null
}

/**
 * Filtra los ítems. El texto busca todas sus palabras (sin tildes) en el
 * ítem, la familia, el grupo, el proveedor o el código: «papel bond» encuentra
 * «PAPEL BOND 80 g TAMAÑO A4».
 */
export function filtrarCompras<T extends ItemCompra>(items: T[], filtro: FiltroCompras): T[] {
  const palabras = filtro.texto ? normalizar(filtro.texto).split(" ").filter(Boolean) : []
  return items.filter((i) => {
    if (filtro.tipo && filtro.tipo !== "TODOS" && i.tipo_bien !== filtro.tipo) return false
    if (filtro.naturaleza === "ACTIVO" && !(i.tipo_bien === "B" && i.es_activo)) return false
    if (filtro.naturaleza === "CONSUMIBLE" && !(i.tipo_bien === "B" && !i.es_activo)) return false
    if (filtro.grupo && `${i.tipo_bien}-${i.grupo_codigo}` !== filtro.grupo) return false
    if (filtro.mes && mesDe(i) !== filtro.mes) return false
    if (palabras.length > 0) {
      const texto = normalizar(
        [i.item_nombre, i.familia_nombre, i.grupo_nombre, i.proveedor, i.item_codigo, i.ruc].filter(Boolean).join(" ")
      )
      if (!palabras.every((p) => texto.includes(p))) return false
    }
    return true
  })
}

export interface Totales {
  monto: number
  items: number
  ordenes: number
}

function claveOrden(i: ItemCompra): string {
  return `${i.tipo_bien}-${i.nro_orden}`
}

export function totalesCompras(items: ItemCompra[]): Totales & { proveedores: number } {
  const ordenes = new Set<string>()
  const proveedores = new Set<string>()
  let monto = 0
  for (const i of items) {
    monto += i.monto_soles
    ordenes.add(claveOrden(i))
    if (i.ruc || i.proveedor) proveedores.add(i.ruc || i.proveedor!)
  }
  return { monto, items: items.length, ordenes: ordenes.size, proveedores: proveedores.size }
}

// Cantidad por unidad de medida: no se suman «millares» con «empaques x 500»
export interface CantidadPorUnidad {
  unidad: string
  cantidad: number
}

export interface FilaItem extends Totales {
  clave: string
  tipo_bien: TipoCompra
  codigo: string
  nombre: string
  familia: string
  grupo: string
  cantidades: CantidadPorUnidad[]
  precioPromedio: number | null // solo si hay una única unidad
}

export interface FilaFamilia extends Totales {
  clave: string
  codigo: string
  nombre: string
  detalle: FilaItem[] // ítems de la familia (`items` es el contador de Totales)
}

export interface FilaGrupo extends Totales {
  clave: string // "B-71"
  tipo_bien: TipoCompra
  codigo: string
  nombre: string
  esActivo: boolean // mayoría del monto en familias de activo fijo
  familias: FilaFamilia[]
}

class Acumulador {
  monto = 0
  items = 0
  ordenes = new Set<string>()
  agregar(i: ItemCompra) {
    this.monto += i.monto_soles
    this.items++
    this.ordenes.add(claveOrden(i))
  }
  totales(): Totales {
    return { monto: this.monto, items: this.items, ordenes: this.ordenes.size }
  }
}

function sumarCantidad(mapa: Map<string, number>, unidad: string | null, cantidad: number) {
  const u = unidad?.trim() || "UNIDAD"
  mapa.set(u, (mapa.get(u) ?? 0) + cantidad)
}

function cantidadesOrdenadas(mapa: Map<string, number>): CantidadPorUnidad[] {
  return [...mapa.entries()]
    .map(([unidad, cantidad]) => ({ unidad, cantidad: Math.round(cantidad * 100) / 100 }))
    .sort((a, b) => b.cantidad - a.cantidad)
}

/** Agrupa por ítem del catálogo, ordenado por monto descendente. */
export function agruparPorItem(items: ItemCompra[]): FilaItem[] {
  const mapa = new Map<string, { base: ItemCompra; acc: Acumulador; cant: Map<string, number> }>()
  for (const i of items) {
    const clave = `${i.tipo_bien}-${i.item_codigo}`
    let e = mapa.get(clave)
    if (!e) {
      e = { base: i, acc: new Acumulador(), cant: new Map() }
      mapa.set(clave, e)
    }
    e.acc.agregar(i)
    sumarCantidad(e.cant, i.unidad, i.cantidad)
  }
  return [...mapa.entries()]
    .map(([clave, { base, acc, cant }]) => {
      const cantidades = base.tipo_bien === "B" ? cantidadesOrdenadas(cant) : []
      const totales = acc.totales()
      return {
        clave,
        tipo_bien: base.tipo_bien,
        codigo: base.item_codigo,
        nombre: base.item_nombre ?? base.item_codigo,
        familia: base.familia_nombre ?? base.familia_codigo,
        grupo: base.grupo_nombre ?? base.grupo_codigo,
        cantidades,
        precioPromedio:
          cantidades.length === 1 && cantidades[0].cantidad > 0 ? totales.monto / cantidades[0].cantidad : null,
        ...totales,
      }
    })
    .sort((a, b) => b.monto - a.monto)
}

/** Árbol Grupo → Familia → Ítem, cada nivel ordenado por monto descendente. */
export function agruparPorGrupo(items: ItemCompra[]): FilaGrupo[] {
  const grupos = new Map<
    string,
    { base: ItemCompra; acc: Acumulador; montoActivo: number; familias: Map<string, { base: ItemCompra; acc: Acumulador; items: ItemCompra[] }> }
  >()
  for (const i of items) {
    const cg = `${i.tipo_bien}-${i.grupo_codigo}`
    let g = grupos.get(cg)
    if (!g) {
      g = { base: i, acc: new Acumulador(), montoActivo: 0, familias: new Map() }
      grupos.set(cg, g)
    }
    g.acc.agregar(i)
    if (i.tipo_bien === "B" && i.es_activo) g.montoActivo += i.monto_soles
    const cf = `${i.tipo_bien}-${i.familia_codigo}`
    let f = g.familias.get(cf)
    if (!f) {
      f = { base: i, acc: new Acumulador(), items: [] }
      g.familias.set(cf, f)
    }
    f.acc.agregar(i)
    f.items.push(i)
  }

  return [...grupos.entries()]
    .map(([clave, g]) => ({
      clave,
      tipo_bien: g.base.tipo_bien,
      codigo: g.base.grupo_codigo,
      nombre: g.base.grupo_nombre ?? `Grupo ${g.base.grupo_codigo}`,
      esActivo: g.montoActivo > g.acc.monto / 2,
      familias: [...g.familias.entries()]
        .map(([cf, f]) => ({
          clave: cf,
          codigo: f.base.familia_codigo,
          nombre: f.base.familia_nombre ?? f.base.familia_codigo,
          detalle: agruparPorItem(f.items),
          ...f.acc.totales(),
        }))
        .sort((a, b) => b.monto - a.monto),
      ...g.acc.totales(),
    }))
    .sort((a, b) => b.monto - a.monto)
}

export interface FilaMes extends Totales {
  mes: number
  nombre: string
  bienes: number
  servicios: number
}

/** Los 12 meses del año (aunque no tengan compras), por fecha de la orden. */
export function agruparPorMes(items: ItemCompra[]): FilaMes[] {
  const filas = NOMBRES_MES.map((nombre, idx) => ({ mes: idx + 1, nombre, acc: new Acumulador(), bienes: 0, servicios: 0 }))
  for (const i of items) {
    const m = mesDe(i)
    if (!m) continue
    const f = filas[m - 1]
    f.acc.agregar(i)
    if (i.tipo_bien === "B") f.bienes += i.monto_soles
    else f.servicios += i.monto_soles
  }
  return filas.map(({ acc, ...f }) => ({ ...f, ...acc.totales() }))
}

export interface FilaProveedor extends Totales {
  clave: string
  nombre: string
  ruc: string | null
  grupoPrincipal: string // grupo en el que más se le compró
}

export function agruparPorProveedor(items: ItemCompra[]): FilaProveedor[] {
  const mapa = new Map<string, { base: ItemCompra; acc: Acumulador; porGrupo: Map<string, number> }>()
  for (const i of items) {
    const clave = i.ruc || i.proveedor || "SIN PROVEEDOR"
    let e = mapa.get(clave)
    if (!e) {
      e = { base: i, acc: new Acumulador(), porGrupo: new Map() }
      mapa.set(clave, e)
    }
    e.acc.agregar(i)
    const g = i.grupo_nombre ?? i.grupo_codigo
    e.porGrupo.set(g, (e.porGrupo.get(g) ?? 0) + i.monto_soles)
  }
  return [...mapa.entries()]
    .map(([clave, e]) => ({
      clave,
      nombre: e.base.proveedor ?? "Sin proveedor",
      ruc: e.base.ruc,
      grupoPrincipal: [...e.porGrupo.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "",
      ...e.acc.totales(),
    }))
    .sort((a, b) => b.monto - a.monto)
}

export function formatoCantidades(cantidades: CantidadPorUnidad[], formato: Intl.NumberFormat): string {
  return cantidades.map((c) => `${formato.format(c.cantidad)} ${c.unidad}`).join(" + ")
}
