// src/controllers/tablas/detalle_pedido.controller.js
// Tabla produccion.detalle_pedido — controlador de LECTURA.
// Se escribe desde ventas: las lineas se reemplazan con PUT /ventas/pedidos/:id/lineas (fn_editar_pedido, solo PEN y sin pagos).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "detalle_pedido", modelo: m.DetallePedido });
