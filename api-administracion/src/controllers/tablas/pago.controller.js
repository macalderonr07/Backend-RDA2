// src/controllers/tablas/pago.controller.js
// Tabla produccion.pago — controlador de LECTURA.
// Se escribe desde ventas (POST /ventas/pedidos/:id/pagos, fn_registrar_pago): valida el saldo y deja bitacora.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "pago", modelo: m.Pago });
