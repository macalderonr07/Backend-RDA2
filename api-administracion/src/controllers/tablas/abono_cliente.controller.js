// src/controllers/tablas/abono_cliente.controller.js
// Tabla produccion.abono_cliente — controlador de LECTURA.
// Se escribe desde ventas (POST /ventas/abonos, fn_registrar_abono).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "abono_cliente", modelo: m.AbonoCliente });
