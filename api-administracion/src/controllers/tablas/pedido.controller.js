// src/controllers/tablas/pedido.controller.js
// Tabla produccion.pedido — controlador de LECTURA.
// Se escribe desde ventas (POST /ventas/pedidos, fn_crear_pedido).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "pedido", modelo: m.Pedido });
