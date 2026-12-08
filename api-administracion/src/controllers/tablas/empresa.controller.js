// src/controllers/tablas/empresa.controller.js
// Tabla produccion.empresa — controlador de LECTURA.
// Se escribe desde datos de la empresa emisora (se cargan al instalar la base).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "empresa", modelo: m.Empresa });
