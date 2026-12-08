// src/controllers/tablas/auditoria.controller.js
// Tabla produccion.auditoria — controlador de LECTURA.
// Se escribe desde SOLO INSERCION: la escriben los disparadores de auditoria. No se edita ni se borra.//
// Leerla exige el permiso AUDITORIA_CONSULTAR: es la bitacora del sistema.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "auditoria", modelo: m.Auditoria });
