// src/controllers/tablas/categoria.controller.js
// Tabla produccion.categoria — controlador de LECTURA.
// Su alta, edicion y baja viven en el recurso generico /api/v1/categorias
// (una sola descripcion en src/recursos/registro.js los atiende a todos).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "categoria", modelo: m.Categoria });
