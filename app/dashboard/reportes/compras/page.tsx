import { redirect } from "next/navigation"
import { getUserPermisos } from "@/lib/auth"
import { ComprasCliente } from "./compras-cliente"

export default async function ComprasPage() {
  const permisos = await getUserPermisos()
  if (!permisos.REPORTES?.ver) redirect("/dashboard")
  return <ComprasCliente />
}
