import { NextResponse } from "next/server"
import { getSession, tienePermiso } from "@/lib/auth"
import { listarComprasSiga } from "@/lib/siga"

// GET: Ítems de las órdenes de compra y de servicio del SIGA de un año
export async function GET(request: Request) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    if (!(await tienePermiso("REPORTES", "ver"))) {
      return NextResponse.json({ error: "Sin permiso para ver reportes" }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const anioActual = new Date().getFullYear()
    const anio = parseInt(searchParams.get("anio") || String(anioActual))
    if (!Number.isInteger(anio) || anio < 2000 || anio > anioActual) {
      return NextResponse.json({ error: "Año inválido" }, { status: 400 })
    }

    const items = await listarComprasSiga(anio)
    return NextResponse.json({ anio, items })
  } catch (error) {
    console.error("Error al consultar compras en SIGA:", error)
    return NextResponse.json({ error: "Error al consultar el SIGA" }, { status: 500 })
  }
}
