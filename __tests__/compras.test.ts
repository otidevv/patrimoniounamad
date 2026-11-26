import {
  agruparPorGrupo,
  agruparPorItem,
  agruparPorMes,
  agruparPorProveedor,
  filtrarCompras,
  totalesCompras,
  type ItemCompra,
} from "@/lib/compras"

function item(p: Partial<ItemCompra>): ItemCompra {
  return {
    tipo_bien: "B",
    nro_orden: 1,
    fecha_orden: "2025-03-10",
    grupo_codigo: "71",
    grupo_nombre: "PAPELERÍA EN GENERAL Y ÚTILES, MATERIALES DE OFICINA",
    familia_codigo: "71.72.0005",
    familia_nombre: "PAPELES BOND",
    item_codigo: "71.72.0005.0224",
    item_nombre: "PAPEL BOND 80 g TAMAÑO  A4",
    unidad: "MILLAR",
    cantidad: 10,
    monto_soles: 300,
    es_activo: false,
    proveedor: "LIBRERIA SAC",
    ruc: "20111111111",
    ...p,
  }
}

const papel1 = item({})
const papel2 = item({ nro_orden: 2, cantidad: 5, monto_soles: 160, unidad: "EMP X 500", fecha_orden: "2025-04-02" })
const lapicero = item({
  nro_orden: 2, familia_codigo: "71.60.0001", familia_nombre: "BOLÍGRAFOS O LAPICEROS",
  item_codigo: "71.60.0001.0022", item_nombre: "BOLÍGRAFO COLOR AZUL", unidad: "UNIDAD", cantidad: 100, monto_soles: 50,
  fecha_orden: "2025-04-02",
})
const cpu = item({
  nro_orden: 3, grupo_codigo: "74", grupo_nombre: "OFICINA", familia_codigo: "74.08.9950",
  familia_nombre: "UNIDAD CENTRAL DE PROCESO - CPU", item_codigo: "74.08.9950.0001", item_nombre: "COMPUTADORA",
  unidad: "UNIDAD", cantidad: 2, monto_soles: 8000, es_activo: true, proveedor: "TECNO EIRL", ruc: "20222222222",
})
const limpieza = item({
  tipo_bien: "S", nro_orden: 3, grupo_codigo: "06", grupo_nombre: "SERVICIO DE ASEO Y LIMPIEZA",
  familia_codigo: "06.01.0001", familia_nombre: "LIMPIEZA", item_codigo: "06.01.0001.0001",
  item_nombre: "SERVICIO DE LIMPIEZA", unidad: "SERVICIO", cantidad: 1, monto_soles: 1000, fecha_orden: "2025-12-01",
})
const todos = [papel1, papel2, lapicero, cpu, limpieza]

describe("filtrarCompras", () => {
  it("busca todas las palabras sin tildes en ítem, familia y grupo", () => {
    expect(filtrarCompras(todos, { texto: "papel bond" })).toEqual([papel1, papel2])
    expect(filtrarCompras(todos, { texto: "papeleria utiles" })).toHaveLength(3)
    expect(filtrarCompras(todos, { texto: "boligrafo" })).toEqual([lapicero])
  })

  it("filtra por tipo y naturaleza (los servicios no son consumibles ni activos)", () => {
    expect(filtrarCompras(todos, { tipo: "S" })).toEqual([limpieza])
    expect(filtrarCompras(todos, { naturaleza: "ACTIVO" })).toEqual([cpu])
    expect(filtrarCompras(todos, { naturaleza: "CONSUMIBLE" })).toEqual([papel1, papel2, lapicero])
  })

  it("filtra por mes de la orden", () => {
    expect(filtrarCompras(todos, { mes: 4 })).toEqual([papel2, lapicero])
  })
})

describe("totalesCompras", () => {
  it("cuenta órdenes distintas por tipo (OC 3 y OS 3 son órdenes diferentes)", () => {
    const t = totalesCompras(todos)
    expect(t.monto).toBe(9510)
    expect(t.items).toBe(5)
    expect(t.ordenes).toBe(4)
    expect(t.proveedores).toBe(2)
  })
})

describe("agruparPorItem", () => {
  it("suma cantidades por unidad de medida sin mezclar millares con empaques", () => {
    const [cpuFila, papel] = agruparPorItem([papel1, papel2, cpu])
    expect(cpuFila.nombre).toBe("COMPUTADORA")
    expect(papel.monto).toBe(460)
    expect(papel.ordenes).toBe(2)
    expect(papel.cantidades).toEqual([
      { unidad: "MILLAR", cantidad: 10 },
      { unidad: "EMP X 500", cantidad: 5 },
    ])
    expect(papel.precioPromedio).toBeNull() // dos unidades distintas
    expect(cpuFila.precioPromedio).toBe(4000)
  })

  it("los servicios no muestran cantidad", () => {
    expect(agruparPorItem([limpieza])[0].cantidades).toEqual([])
  })
})

describe("agruparPorGrupo", () => {
  it("arma el árbol grupo → familia → ítem ordenado por monto", () => {
    const grupos = agruparPorGrupo(todos)
    expect(grupos.map((g) => g.clave)).toEqual(["B-74", "S-06", "B-71"])
    const papeleria = grupos[2]
    expect(papeleria.monto).toBe(510)
    expect(papeleria.ordenes).toBe(2)
    expect(papeleria.esActivo).toBe(false)
    expect(papeleria.familias.map((f) => f.nombre)).toEqual(["PAPELES BOND", "BOLÍGRAFOS O LAPICEROS"])
    expect(papeleria.familias[0].detalle).toHaveLength(1)
    expect(papeleria.familias[0].items).toBe(2) // líneas de orden
    expect(grupos[0].esActivo).toBe(true)
  })
})

describe("agruparPorMes", () => {
  it("devuelve los 12 meses separando bienes y servicios", () => {
    const meses = agruparPorMes(todos)
    expect(meses).toHaveLength(12)
    expect(meses[2]).toMatchObject({ mes: 3, monto: 8300, bienes: 8300, servicios: 0, ordenes: 2 })
    expect(meses[3]).toMatchObject({ monto: 210, ordenes: 1 })
    expect(meses[11]).toMatchObject({ servicios: 1000 })
    expect(meses[0].monto).toBe(0)
  })
})

describe("agruparPorProveedor", () => {
  it("agrupa por RUC con su rubro principal", () => {
    const [tecno, libreria] = agruparPorProveedor(todos)
    expect(tecno).toMatchObject({ ruc: "20222222222", monto: 8000, ordenes: 1, grupoPrincipal: "OFICINA" })
    // incluye la OS de limpieza (mismo RUC): su rubro principal es el de mayor monto
    expect(libreria).toMatchObject({ monto: 1510, ordenes: 3, grupoPrincipal: "SERVICIO DE ASEO Y LIMPIEZA" })
  })
})
