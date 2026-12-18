// Lo que recibe cada pantalla del panel: el estado y las acciones (usePanel)
// más todas las cuentas ya hechas (derivar), con los datos ya cargados.
import type { Cuentas } from './cuentas'
import type { AdminData } from './modelo'
import type { PanelState } from './usePanel'

export type Ctx = Omit<PanelState, 'data'> & Cuentas & { data: AdminData }
