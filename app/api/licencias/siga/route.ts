import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession, tienePermiso } from "@/lib/auth"
import { listarOrdenesLicenciaSiga } from "@/lib/siga"
import { sugerirTipoLicencia } from "@/lib/licencias"

// GET: Órdenes de licencias/suscripciones del SIGA, marcando las ya registradas
export async function GET(request: Request) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    if (!(await tienePermiso("LICENCIAS", "ver"))) {
      return NextResponse.json({ error: "Sin permiso para ver licencias" }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const anioActual = new Date().getFullYear()
    const desde = parseInt(searchParams.get("desde") || String(anioActual - 2))
    if (!Number.isInteger(desde) || desde < 2000 || desde > anioActual) {
      return NextResponse.json({ error: "Año inválido" }, { status: 400 })
    }

    const [ordenes, registradas] = await Promise.all([
      listarOrdenesLicenciaSiga(desde),
      prisma.licencia.findMany({
        where: { sigaAnoEje: { gte: desde } },
        select: { id: true, sigaAnoEje: true, sigaTipoBien: true, sigaNroOrden: true, sigaItem: true },
      }),
    ])

    const clave = (a: unknown, t: unknown, n: unknown, i: unknown) => `${a}|${t}|${n}|${i}`
    const idPorOrden = new Map(
      registradas.map((r) => [clave(r.sigaAnoEje, r.sigaTipoBien, r.sigaNroOrden, r.sigaItem), r.id])
    )

    return NextResponse.json({
      ordenes: ordenes.map((o) => ({
        ...o,
        tipo_sugerido: sugerirTipoLicencia(o.nombre_item, o.concepto),
        licencia_id: idPorOrden.get(clave(o.ano_eje, o.tipo_bien, o.nro_orden, o.item_codigo)) ?? null,
      })),
    })
  } catch (error) {
    console.error("Error al consultar órdenes de licencias en SIGA:", error)
    return NextResponse.json({ error: "Error al consultar el SIGA" }, { status: 500 })
  }
}
