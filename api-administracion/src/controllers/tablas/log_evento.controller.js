// src/controllers/tablas/log_evento.controller.js
// Tabla produccion.log_evento — controlador de LECTURA.
// Se escribe desde SOLO INSERCION: la escribe pr_log desde la base. No se edita ni se borra: es la bitacora.//
// Leerla exige el permiso AUDITORIA_CONSULTAR: es la bitacora del sistema.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "log_evento", modelo: m.LogEvento });
