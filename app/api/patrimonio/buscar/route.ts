import { NextRequest, NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import {
  buscarBienPorCodigo,
  buscarBienesPorDescripcion,
  buscarBienesPorDocumento,
  buscarBienesPorSerie,
  verificarConexion,
} from "@/lib/siga"

// GET: Buscar bien por código patrimonial o descripción
export async function GET(request: NextRequest) {
  try {
    const session = await getSession()

    if (!session) {
      return NextResponse.json(
        { error: "No autorizado" },
        { status: 401 }
      )
    }

    const { searchParams } = new URL(request.url)
    const codigo = searchParams.get("codigo")
    const descripcion = searchParams.get("descripcion")
    const documento = searchParams.get("documento")
    const serie = searchParams.get("serie")
    // Tope para no traer media base del SIGA en una sola consulta
    const limitPedido = parseInt(searchParams.get("limit") || "50")
    const limit = Number.isInteger(limitPedido) && limitPedido > 0 ? Math.min(limitPedido, 1000) : 50

    // Verificar conexión primero
    const conexionOk = await verificarConexion()
    if (!conexionOk) {
      return NextResponse.json(
        { error: "No se pudo conectar al servidor SIGA" },
        { status: 503 }
      )
    }

    // Búsqueda por código patrimonial (exacta)
    if (codigo) {
      const bien = await buscarBienPorCodigo(codigo.trim())

      if (!bien) {
        return NextResponse.json(
          { error: "Bien no encontrado", codigo },
          { status: 404 }
        )
      }

      return NextResponse.json({ bien })
    }

    // Búsqueda por descripción (parcial)
    if (descripcion) {
      const bienes = await buscarBienesPorDescripcion(descripcion.trim(), limit)

      return NextResponse.json({
        bienes,
        total: bienes.length,
      })
    }

    // Búsqueda por número de documento (DNI) - límite más alto que búsqueda por texto
    if (documento) {
      const bienes = await buscarBienesPorDocumento(documento.trim(), Math.max(limit, 500))

      return NextResponse.json({
        bienes,
        total: bienes.length,
      })
    }

    // Búsqueda por número de serie (parcial)
    if (serie) {
      const bienes = await buscarBienesPorSerie(serie.trim(), limit)

      return NextResponse.json({
        bienes,
        total: bienes.length,
      })
    }

    return NextResponse.json(
      { error: "Debe proporcionar código patrimonial, descripción, documento o serie" },
      { status: 400 }
    )
  } catch (error) {
    console.error("Error en búsqueda de bien:", error)
    return NextResponse.json(
      { error: "Error interno del servidor" },
      { status: 500 }
    )
  }
}
