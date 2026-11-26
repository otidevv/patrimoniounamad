import { redirect } from "next/navigation"
import { getUserPermisos } from "@/lib/auth"
import { LicenciasCliente } from "./licencias-cliente"

export default async function LicenciasPage() {
  const permisos = await getUserPermisos()
  const permiso = permisos.LICENCIAS

  if (!permiso?.ver) redirect("/dashboard")

  return (
    <LicenciasCliente
      puedeCrear={permiso.crear}
      puedeEditar={permiso.editar}
      puedeEliminar={permiso.eliminar}
    />
  )
}
