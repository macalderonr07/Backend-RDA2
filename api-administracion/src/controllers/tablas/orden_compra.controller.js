// src/controllers/tablas/orden_compra.controller.js
// Tabla produccion.orden_compra — controlador de LECTURA.
// Se escribe desde compras (POST /compras/ordenes, PUT /compras/ordenes/:id/lineas).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "orden_compra", modelo: m.OrdenCompra });
