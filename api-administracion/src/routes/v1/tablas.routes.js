// src/routes/v1/tablas.routes.js — montado en /api/v1/tablas
//   GET /                 indice: una fila por tabla, con su clave
//   GET /<tabla>          listado paginado (?page, ?limit, ?orden, ?dir)
//   GET /<tabla>/:id      un registro (solo si la tabla tiene clave simple)
//
// UN CONTROLADOR POR TABLA: cada ruta de aqui usa el controlador de SU tabla,
// en src/controllers/tablas/. Cada uno de esos archivos tiene su propio codigo
// —sus columnas, su clave y sus dos manejadores— y se lee solo, sin ir a buscar
// una fabrica. Ninguno conoce Sequelize: eso es del Repository
// (src/repositories/tabla.repository.js), como manda ARQUITECTURA.md 1.2.
//
// Todo esto es de SOLO LECTURA. No es una limitacion que falte completar: es
// la unica forma de que exista una puerta por tabla sin saltear las funciones
// de negocio de la base (un POST a pago insertaria una fila sin
// fn_registrar_pago, es decir sin validar el saldo ni dejar bitacora). Las
// escrituras siguen entrando por el modulo de cada documento, y el comentario
// de cada controlador dice por donde.
//
// Leer exige estar autenticado, como en el resto de la API. La bitacora
// (log_evento, auditoria) exige ademas AUDITORIA_CONSULTAR.
//
// El nombre de la tabla va tal cual en la URL (detalle_orden_compra, no
// detalle-orden-compra) para que el mapa tabla -> controlador -> ruta sea
// literal y se pueda verificar de un vistazo.
import { Router } from "express";
import { RespuestaFactory } from "../../factories/respuesta.factory.js";
import { autenticar, exigirPermiso } from "../../middlewares/autenticacion.js";
import { paginacion, reglasPaginacion } from "../../middlewares/paginacion.js";
import { limitarRitmo } from "../../middlewares/ritmo.js";
import { manejarValidacion } from "../../middlewares/validacion.js";
import { reglasId, reglasIdEntero } from "../../middlewares/validarRecurso.js";
import * as t_abono_cliente from "../../controllers/tablas/abono_cliente.controller.js";
import * as t_atributo from "../../controllers/tablas/atributo.controller.js";
import * as t_auditoria from "../../controllers/tablas/auditoria.controller.js";
import * as t_canal_venta from "../../controllers/tablas/canal_venta.controller.js";
import * as t_catalogo_cambio from "../../controllers/tablas/catalogo_cambio.controller.js";
import * as t_catalogo_reloj from "../../controllers/tablas/catalogo_reloj.controller.js";
import * as t_categoria from "../../controllers/tablas/categoria.controller.js";
import * as t_categoria_atributo from "../../controllers/tablas/categoria_atributo.controller.js";
import * as t_ciudad from "../../controllers/tablas/ciudad.controller.js";
import * as t_cliente from "../../controllers/tablas/cliente.controller.js";
import * as t_combo from "../../controllers/tablas/combo.controller.js";
import * as t_combo_componente from "../../controllers/tablas/combo_componente.controller.js";
import * as t_comprobante_compra from "../../controllers/tablas/comprobante_compra.controller.js";
import * as t_comprobante_venta from "../../controllers/tablas/comprobante_venta.controller.js";
import * as t_cotizacion from "../../controllers/tablas/cotizacion.controller.js";
import * as t_cotizacion_linea from "../../controllers/tablas/cotizacion_linea.controller.js";
import * as t_cuenta_por_cobrar from "../../controllers/tablas/cuenta_por_cobrar.controller.js";
import * as t_datos_facturacion from "../../controllers/tablas/datos_facturacion.controller.js";
import * as t_descuento_volumen from "../../controllers/tablas/descuento_volumen.controller.js";
import * as t_detalle_movimiento from "../../controllers/tablas/detalle_movimiento.controller.js";
import * as t_detalle_nota_credito from "../../controllers/tablas/detalle_nota_credito.controller.js";
import * as t_detalle_orden_compra from "../../controllers/tablas/detalle_orden_compra.controller.js";
import * as t_detalle_pedido from "../../controllers/tablas/detalle_pedido.controller.js";
import * as t_direccion from "../../controllers/tablas/direccion.controller.js";
import * as t_empleado from "../../controllers/tablas/empleado.controller.js";
import * as t_empresa from "../../controllers/tablas/empresa.controller.js";
import * as t_envio from "../../controllers/tablas/envio.controller.js";
import * as t_estado_pedido from "../../controllers/tablas/estado_pedido.controller.js";
import * as t_historial_estado_pedido from "../../controllers/tablas/historial_estado_pedido.controller.js";
import * as t_historial_precio from "../../controllers/tablas/historial_precio.controller.js";
import * as t_log_evento from "../../controllers/tablas/log_evento.controller.js";
import * as t_lote from "../../controllers/tablas/lote.controller.js";
import * as t_marca from "../../controllers/tablas/marca.controller.js";
import * as t_metodo_pago from "../../controllers/tablas/metodo_pago.controller.js";
import * as t_motivo_avance from "../../controllers/tablas/motivo_avance.controller.js";
import * as t_motivo_devolucion from "../../controllers/tablas/motivo_devolucion.controller.js";
import * as t_movimiento_inventario from "../../controllers/tablas/movimiento_inventario.controller.js";
import * as t_nota_credito from "../../controllers/tablas/nota_credito.controller.js";
import * as t_nota_credito_proveedor from "../../controllers/tablas/nota_credito_proveedor.controller.js";
import * as t_oferta from "../../controllers/tablas/oferta.controller.js";
import * as t_orden_compra from "../../controllers/tablas/orden_compra.controller.js";
import * as t_pago from "../../controllers/tablas/pago.controller.js";
import * as t_pago_proveedor from "../../controllers/tablas/pago_proveedor.controller.js";
import * as t_pedido from "../../controllers/tablas/pedido.controller.js";
import * as t_permiso from "../../controllers/tablas/permiso.controller.js";
import * as t_presentacion from "../../controllers/tablas/presentacion.controller.js";
import * as t_producto from "../../controllers/tablas/producto.controller.js";
import * as t_producto_proveedor from "../../controllers/tablas/producto_proveedor.controller.js";
import * as t_proveedor from "../../controllers/tablas/proveedor.controller.js";
import * as t_provincia from "../../controllers/tablas/provincia.controller.js";
import * as t_punto_emision from "../../controllers/tablas/punto_emision.controller.js";
import * as t_reembolso from "../../controllers/tablas/reembolso.controller.js";
import * as t_rol from "../../controllers/tablas/rol.controller.js";
import * as t_rol_permiso from "../../controllers/tablas/rol_permiso.controller.js";
import * as t_sector from "../../controllers/tablas/sector.controller.js";
import * as t_tarifa_iva from "../../controllers/tablas/tarifa_iva.controller.js";
import * as t_telefono from "../../controllers/tablas/telefono.controller.js";
import * as t_tipo_comprobante from "../../controllers/tablas/tipo_comprobante.controller.js";
import * as t_tipo_identificacion from "../../controllers/tablas/tipo_identificacion.controller.js";
import * as t_tipo_movimiento from "../../controllers/tablas/tipo_movimiento.controller.js";
import * as t_transportista from "../../controllers/tablas/transportista.controller.js";
import * as t_unidad_medida from "../../controllers/tablas/unidad_medida.controller.js";
import * as t_usuario from "../../controllers/tablas/usuario.controller.js";
import * as t_usuario_rol from "../../controllers/tablas/usuario_rol.controller.js";
import * as t_valor_atributo from "../../controllers/tablas/valor_atributo.controller.js";
import * as t_variante from "../../controllers/tablas/variante.controller.js";
import * as t_variante_valor from "../../controllers/tablas/variante_valor.controller.js";

const router = Router();
router.use(autenticar);
// Juntas, estas rutas son la base entera: con un token valido se podria barrer
// todo tan rapido como el servidor conteste. El permiso dice QUE se puede leer;
// el tope de ritmo, a QUE VELOCIDAD (ver middlewares/ritmo.js).
router.use(limitarRitmo());

// Indice de tablas: sirve para comprobar la cobertura sin leer el codigo
const TABLAS = [
    { tabla: "abono_cliente", claves: ["idAbonoCliente"], detalle: true },
    { tabla: "atributo", claves: ["idAtributo"], detalle: true },
    { tabla: "auditoria", claves: ["idAuditoria"], detalle: true },
    { tabla: "canal_venta", claves: ["idCanalVenta"], detalle: true },
    { tabla: "catalogo_cambio", claves: ["idCambio"], detalle: true },
    { tabla: "catalogo_reloj", claves: ["idReloj"], detalle: true },
    { tabla: "categoria", claves: ["idCategoria"], detalle: true },
    { tabla: "categoria_atributo", claves: ["idCategoria", "idAtributo"], detalle: false },
    { tabla: "ciudad", claves: ["idCiudad"], detalle: true },
    { tabla: "cliente", claves: ["idCliente"], detalle: true },
    { tabla: "combo", claves: ["idCombo"], detalle: true },
    { tabla: "combo_componente", claves: ["idCombo", "idProducto"], detalle: false },
    { tabla: "comprobante_compra", claves: ["idComprobanteCompra"], detalle: true },
    { tabla: "comprobante_venta", claves: ["idComprobanteVenta"], detalle: true },
    { tabla: "cotizacion", claves: ["idCotizacion"], detalle: true },
    { tabla: "cotizacion_linea", claves: ["idCotizacionLinea"], detalle: true },
    { tabla: "cuenta_por_cobrar", claves: ["idCuentaPorCobrar"], detalle: true },
    { tabla: "datos_facturacion", claves: ["idDatosFacturacion"], detalle: true },
    { tabla: "descuento_volumen", claves: ["idDescuentoVolumen"], detalle: true },
    { tabla: "detalle_movimiento", claves: ["idDetalleMovimiento"], detalle: true },
    { tabla: "detalle_nota_credito", claves: ["idDetalleNotaCredito"], detalle: true },
    { tabla: "detalle_orden_compra", claves: ["idDetalleOrdenCompra"], detalle: true },
    { tabla: "detalle_pedido", claves: ["idDetallePedido"], detalle: true },
    { tabla: "direccion", claves: ["idDireccion"], detalle: true },
    { tabla: "empleado", claves: ["idUsuario"], detalle: true },
    { tabla: "empresa", claves: ["idEmpresa"], detalle: true },
    { tabla: "envio", claves: ["idEnvio"], detalle: true },
    { tabla: "estado_pedido", claves: ["idEstadoPedido"], detalle: true },
    { tabla: "historial_estado_pedido", claves: ["idHistorialEstado"], detalle: true },
    { tabla: "historial_precio", claves: ["idHistorialPrecio"], detalle: true },
    { tabla: "log_evento", claves: ["idLogEvento"], detalle: true },
    { tabla: "lote", claves: ["idLote"], detalle: true },
    { tabla: "marca", claves: ["idMarca"], detalle: true },
    { tabla: "metodo_pago", claves: ["idMetodoPago"], detalle: true },
    { tabla: "motivo_avance", claves: ["idMotivoAvance"], detalle: true },
    { tabla: "motivo_devolucion", claves: ["idMotivoDevolucion"], detalle: true },
    { tabla: "movimiento_inventario", claves: ["idMovimiento"], detalle: true },
    { tabla: "nota_credito", claves: ["idNotaCredito"], detalle: true },
    { tabla: "nota_credito_proveedor", claves: ["idNotaCreditoProveedor"], detalle: true },
    { tabla: "oferta", claves: ["idOferta"], detalle: true },
    { tabla: "orden_compra", claves: ["idOrdenCompra"], detalle: true },
    { tabla: "pago", claves: ["idPago"], detalle: true },
    { tabla: "pago_proveedor", claves: ["idPagoProveedor"], detalle: true },
    { tabla: "pedido", claves: ["idPedido"], detalle: true },
    { tabla: "permiso", claves: ["idPermiso"], detalle: true },
    { tabla: "presentacion", claves: ["idPresentacion"], detalle: true },
    { tabla: "producto", claves: ["idProducto"], detalle: true },
    { tabla: "producto_proveedor", claves: ["idProducto", "idProveedor"], detalle: false },
    { tabla: "proveedor", claves: ["idProveedor"], detalle: true },
    { tabla: "provincia", claves: ["idProvincia"], detalle: true },
    { tabla: "punto_emision", claves: ["idPuntoEmision"], detalle: true },
    { tabla: "reembolso", claves: ["idReembolso"], detalle: true },
    { tabla: "rol", claves: ["idRol"], detalle: true },
    { tabla: "rol_permiso", claves: ["idRol", "idPermiso"], detalle: false },
    { tabla: "sector", claves: ["idSector"], detalle: true },
    { tabla: "tarifa_iva", claves: ["idTarifaIva"], detalle: true },
    { tabla: "telefono", claves: ["idTelefono"], detalle: true },
    { tabla: "tipo_comprobante", claves: ["idTipoComprobante"], detalle: true },
    { tabla: "tipo_identificacion", claves: ["idTipoIdentificacion"], detalle: true },
    { tabla: "tipo_movimiento", claves: ["idTipoMovimiento"], detalle: true },
    { tabla: "transportista", claves: ["idTransportista"], detalle: true },
    { tabla: "unidad_medida", claves: ["idUnidadMedida"], detalle: true },
    { tabla: "usuario", claves: ["idUsuario"], detalle: true },
    { tabla: "usuario_rol", claves: ["idUsuario", "idRol"], detalle: false },
    { tabla: "valor_atributo", claves: ["idValorAtributo"], detalle: true },
    { tabla: "variante", claves: ["idVariante"], detalle: true },
    { tabla: "variante_valor", claves: ["idVariante", "idAtributo"], detalle: false },
];
router.get("/", (_req, res) => res.status(200).json(RespuestaFactory.exito(TABLAS, { totalItems: TABLAS.length })));

router.get("/abono_cliente", reglasPaginacion, manejarValidacion, paginacion, t_abono_cliente.listar);
router.get("/abono_cliente/:id", reglasIdEntero, manejarValidacion, t_abono_cliente.obtener);
router.get("/atributo", reglasPaginacion, manejarValidacion, paginacion, t_atributo.listar);
router.get("/atributo/:id", reglasIdEntero, manejarValidacion, t_atributo.obtener);
router.get("/auditoria", exigirPermiso("AUDITORIA_CONSULTAR"), reglasPaginacion, manejarValidacion, paginacion, t_auditoria.listar);
router.get("/auditoria/:id", exigirPermiso("AUDITORIA_CONSULTAR"), reglasIdEntero, manejarValidacion, t_auditoria.obtener);
router.get("/canal_venta", reglasPaginacion, manejarValidacion, paginacion, t_canal_venta.listar);
router.get("/canal_venta/:id", reglasId, manejarValidacion, t_canal_venta.obtener);
router.get("/catalogo_cambio", reglasPaginacion, manejarValidacion, paginacion, t_catalogo_cambio.listar);
router.get("/catalogo_cambio/:id", reglasIdEntero, manejarValidacion, t_catalogo_cambio.obtener);
router.get("/catalogo_reloj", reglasPaginacion, manejarValidacion, paginacion, t_catalogo_reloj.listar);
router.get("/catalogo_reloj/:id", reglasIdEntero, manejarValidacion, t_catalogo_reloj.obtener);
router.get("/categoria", reglasPaginacion, manejarValidacion, paginacion, t_categoria.listar);
router.get("/categoria/:id", reglasIdEntero, manejarValidacion, t_categoria.obtener);
router.get("/categoria_atributo", reglasPaginacion, manejarValidacion, paginacion, t_categoria_atributo.listar);
// categoria_atributo: clave compuesta (idCategoria + idAtributo), sin /:id
router.get("/ciudad", reglasPaginacion, manejarValidacion, paginacion, t_ciudad.listar);
router.get("/ciudad/:id", reglasIdEntero, manejarValidacion, t_ciudad.obtener);
router.get("/cliente", reglasPaginacion, manejarValidacion, paginacion, t_cliente.listar);
router.get("/cliente/:id", reglasIdEntero, manejarValidacion, t_cliente.obtener);
router.get("/combo", reglasPaginacion, manejarValidacion, paginacion, t_combo.listar);
router.get("/combo/:id", reglasIdEntero, manejarValidacion, t_combo.obtener);
router.get("/combo_componente", reglasPaginacion, manejarValidacion, paginacion, t_combo_componente.listar);
// combo_componente: clave compuesta (idCombo + idProducto), sin /:id
router.get("/comprobante_compra", reglasPaginacion, manejarValidacion, paginacion, t_comprobante_compra.listar);
router.get("/comprobante_compra/:id", reglasIdEntero, manejarValidacion, t_comprobante_compra.obtener);
router.get("/comprobante_venta", reglasPaginacion, manejarValidacion, paginacion, t_comprobante_venta.listar);
router.get("/comprobante_venta/:id", reglasIdEntero, manejarValidacion, t_comprobante_venta.obtener);
router.get("/cotizacion", reglasPaginacion, manejarValidacion, paginacion, t_cotizacion.listar);
router.get("/cotizacion/:id", reglasIdEntero, manejarValidacion, t_cotizacion.obtener);
router.get("/cotizacion_linea", reglasPaginacion, manejarValidacion, paginacion, t_cotizacion_linea.listar);
router.get("/cotizacion_linea/:id", reglasIdEntero, manejarValidacion, t_cotizacion_linea.obtener);
router.get("/cuenta_por_cobrar", reglasPaginacion, manejarValidacion, paginacion, t_cuenta_por_cobrar.listar);
router.get("/cuenta_por_cobrar/:id", reglasIdEntero, manejarValidacion, t_cuenta_por_cobrar.obtener);
router.get("/datos_facturacion", reglasPaginacion, manejarValidacion, paginacion, t_datos_facturacion.listar);
router.get("/datos_facturacion/:id", reglasIdEntero, manejarValidacion, t_datos_facturacion.obtener);
router.get("/descuento_volumen", reglasPaginacion, manejarValidacion, paginacion, t_descuento_volumen.listar);
router.get("/descuento_volumen/:id", reglasIdEntero, manejarValidacion, t_descuento_volumen.obtener);
router.get("/detalle_movimiento", reglasPaginacion, manejarValidacion, paginacion, t_detalle_movimiento.listar);
router.get("/detalle_movimiento/:id", reglasIdEntero, manejarValidacion, t_detalle_movimiento.obtener);
router.get("/detalle_nota_credito", reglasPaginacion, manejarValidacion, paginacion, t_detalle_nota_credito.listar);
router.get("/detalle_nota_credito/:id", reglasIdEntero, manejarValidacion, t_detalle_nota_credito.obtener);
router.get("/detalle_orden_compra", reglasPaginacion, manejarValidacion, paginacion, t_detalle_orden_compra.listar);
router.get("/detalle_orden_compra/:id", reglasIdEntero, manejarValidacion, t_detalle_orden_compra.obtener);
router.get("/detalle_pedido", reglasPaginacion, manejarValidacion, paginacion, t_detalle_pedido.listar);
router.get("/detalle_pedido/:id", reglasIdEntero, manejarValidacion, t_detalle_pedido.obtener);
router.get("/direccion", reglasPaginacion, manejarValidacion, paginacion, t_direccion.listar);
router.get("/direccion/:id", reglasIdEntero, manejarValidacion, t_direccion.obtener);
router.get("/empleado", reglasPaginacion, manejarValidacion, paginacion, t_empleado.listar);
router.get("/empleado/:id", reglasIdEntero, manejarValidacion, t_empleado.obtener);
router.get("/empresa", reglasPaginacion, manejarValidacion, paginacion, t_empresa.listar);
router.get("/empresa/:id", reglasIdEntero, manejarValidacion, t_empresa.obtener);
router.get("/envio", reglasPaginacion, manejarValidacion, paginacion, t_envio.listar);
router.get("/envio/:id", reglasIdEntero, manejarValidacion, t_envio.obtener);
router.get("/estado_pedido", reglasPaginacion, manejarValidacion, paginacion, t_estado_pedido.listar);
router.get("/estado_pedido/:id", reglasId, manejarValidacion, t_estado_pedido.obtener);
router.get("/historial_estado_pedido", reglasPaginacion, manejarValidacion, paginacion, t_historial_estado_pedido.listar);
router.get("/historial_estado_pedido/:id", reglasIdEntero, manejarValidacion, t_historial_estado_pedido.obtener);
router.get("/historial_precio", reglasPaginacion, manejarValidacion, paginacion, t_historial_precio.listar);
router.get("/historial_precio/:id", reglasIdEntero, manejarValidacion, t_historial_precio.obtener);
router.get("/log_evento", exigirPermiso("AUDITORIA_CONSULTAR"), reglasPaginacion, manejarValidacion, paginacion, t_log_evento.listar);
router.get("/log_evento/:id", exigirPermiso("AUDITORIA_CONSULTAR"), reglasIdEntero, manejarValidacion, t_log_evento.obtener);
router.get("/lote", reglasPaginacion, manejarValidacion, paginacion, t_lote.listar);
router.get("/lote/:id", reglasIdEntero, manejarValidacion, t_lote.obtener);
router.get("/marca", reglasPaginacion, manejarValidacion, paginacion, t_marca.listar);
router.get("/marca/:id", reglasIdEntero, manejarValidacion, t_marca.obtener);
router.get("/metodo_pago", reglasPaginacion, manejarValidacion, paginacion, t_metodo_pago.listar);
router.get("/metodo_pago/:id", reglasIdEntero, manejarValidacion, t_metodo_pago.obtener);
router.get("/motivo_avance", reglasPaginacion, manejarValidacion, paginacion, t_motivo_avance.listar);
router.get("/motivo_avance/:id", reglasIdEntero, manejarValidacion, t_motivo_avance.obtener);
router.get("/motivo_devolucion", reglasPaginacion, manejarValidacion, paginacion, t_motivo_devolucion.listar);
router.get("/motivo_devolucion/:id", reglasIdEntero, manejarValidacion, t_motivo_devolucion.obtener);
router.get("/movimiento_inventario", reglasPaginacion, manejarValidacion, paginacion, t_movimiento_inventario.listar);
router.get("/movimiento_inventario/:id", reglasIdEntero, manejarValidacion, t_movimiento_inventario.obtener);
router.get("/nota_credito", reglasPaginacion, manejarValidacion, paginacion, t_nota_credito.listar);
router.get("/nota_credito/:id", reglasIdEntero, manejarValidacion, t_nota_credito.obtener);
router.get("/nota_credito_proveedor", reglasPaginacion, manejarValidacion, paginacion, t_nota_credito_proveedor.listar);
router.get("/nota_credito_proveedor/:id", reglasIdEntero, manejarValidacion, t_nota_credito_proveedor.obtener);
router.get("/oferta", reglasPaginacion, manejarValidacion, paginacion, t_oferta.listar);
router.get("/oferta/:id", reglasIdEntero, manejarValidacion, t_oferta.obtener);
router.get("/orden_compra", reglasPaginacion, manejarValidacion, paginacion, t_orden_compra.listar);
router.get("/orden_compra/:id", reglasIdEntero, manejarValidacion, t_orden_compra.obtener);
router.get("/pago", reglasPaginacion, manejarValidacion, paginacion, t_pago.listar);
router.get("/pago/:id", reglasIdEntero, manejarValidacion, t_pago.obtener);
router.get("/pago_proveedor", reglasPaginacion, manejarValidacion, paginacion, t_pago_proveedor.listar);
router.get("/pago_proveedor/:id", reglasIdEntero, manejarValidacion, t_pago_proveedor.obtener);
router.get("/pedido", reglasPaginacion, manejarValidacion, paginacion, t_pedido.listar);
router.get("/pedido/:id", reglasIdEntero, manejarValidacion, t_pedido.obtener);
router.get("/permiso", reglasPaginacion, manejarValidacion, paginacion, t_permiso.listar);
router.get("/permiso/:id", reglasIdEntero, manejarValidacion, t_permiso.obtener);
router.get("/presentacion", reglasPaginacion, manejarValidacion, paginacion, t_presentacion.listar);
router.get("/presentacion/:id", reglasIdEntero, manejarValidacion, t_presentacion.obtener);
router.get("/producto", reglasPaginacion, manejarValidacion, paginacion, t_producto.listar);
router.get("/producto/:id", reglasIdEntero, manejarValidacion, t_producto.obtener);
router.get("/producto_proveedor", reglasPaginacion, manejarValidacion, paginacion, t_producto_proveedor.listar);
// producto_proveedor: clave compuesta (idProducto + idProveedor), sin /:id
router.get("/proveedor", reglasPaginacion, manejarValidacion, paginacion, t_proveedor.listar);
router.get("/proveedor/:id", reglasIdEntero, manejarValidacion, t_proveedor.obtener);
router.get("/provincia", reglasPaginacion, manejarValidacion, paginacion, t_provincia.listar);
router.get("/provincia/:id", reglasIdEntero, manejarValidacion, t_provincia.obtener);
router.get("/punto_emision", reglasPaginacion, manejarValidacion, paginacion, t_punto_emision.listar);
router.get("/punto_emision/:id", reglasIdEntero, manejarValidacion, t_punto_emision.obtener);
router.get("/reembolso", reglasPaginacion, manejarValidacion, paginacion, t_reembolso.listar);
router.get("/reembolso/:id", reglasIdEntero, manejarValidacion, t_reembolso.obtener);
router.get("/rol", reglasPaginacion, manejarValidacion, paginacion, t_rol.listar);
router.get("/rol/:id", reglasIdEntero, manejarValidacion, t_rol.obtener);
router.get("/rol_permiso", reglasPaginacion, manejarValidacion, paginacion, t_rol_permiso.listar);
// rol_permiso: clave compuesta (idRol + idPermiso), sin /:id
router.get("/sector", reglasPaginacion, manejarValidacion, paginacion, t_sector.listar);
router.get("/sector/:id", reglasIdEntero, manejarValidacion, t_sector.obtener);
router.get("/tarifa_iva", reglasPaginacion, manejarValidacion, paginacion, t_tarifa_iva.listar);
router.get("/tarifa_iva/:id", reglasId, manejarValidacion, t_tarifa_iva.obtener);
router.get("/telefono", reglasPaginacion, manejarValidacion, paginacion, t_telefono.listar);
router.get("/telefono/:id", reglasIdEntero, manejarValidacion, t_telefono.obtener);
router.get("/tipo_comprobante", reglasPaginacion, manejarValidacion, paginacion, t_tipo_comprobante.listar);
router.get("/tipo_comprobante/:id", reglasId, manejarValidacion, t_tipo_comprobante.obtener);
router.get("/tipo_identificacion", reglasPaginacion, manejarValidacion, paginacion, t_tipo_identificacion.listar);
router.get("/tipo_identificacion/:id", reglasId, manejarValidacion, t_tipo_identificacion.obtener);
router.get("/tipo_movimiento", reglasPaginacion, manejarValidacion, paginacion, t_tipo_movimiento.listar);
router.get("/tipo_movimiento/:id", reglasId, manejarValidacion, t_tipo_movimiento.obtener);
router.get("/transportista", reglasPaginacion, manejarValidacion, paginacion, t_transportista.listar);
router.get("/transportista/:id", reglasIdEntero, manejarValidacion, t_transportista.obtener);
router.get("/unidad_medida", reglasPaginacion, manejarValidacion, paginacion, t_unidad_medida.listar);
router.get("/unidad_medida/:id", reglasId, manejarValidacion, t_unidad_medida.obtener);
router.get("/usuario", reglasPaginacion, manejarValidacion, paginacion, t_usuario.listar);
router.get("/usuario/:id", reglasIdEntero, manejarValidacion, t_usuario.obtener);
router.get("/usuario_rol", reglasPaginacion, manejarValidacion, paginacion, t_usuario_rol.listar);
// usuario_rol: clave compuesta (idUsuario + idRol), sin /:id
router.get("/valor_atributo", reglasPaginacion, manejarValidacion, paginacion, t_valor_atributo.listar);
router.get("/valor_atributo/:id", reglasIdEntero, manejarValidacion, t_valor_atributo.obtener);
router.get("/variante", reglasPaginacion, manejarValidacion, paginacion, t_variante.listar);
router.get("/variante/:id", reglasIdEntero, manejarValidacion, t_variante.obtener);
router.get("/variante_valor", reglasPaginacion, manejarValidacion, paginacion, t_variante_valor.listar);
// variante_valor: clave compuesta (idVariante + idAtributo), sin /:id

export default router;
