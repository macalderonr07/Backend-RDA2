# Tablas y controladores

La base tiene **71 tablas**: 61 del esquema inicial y 10 que agregaron las
migraciones (marcas, sectores, cotizaciones, combos, descuentos por volumen,
producto-proveedor y el buzón del catálogo).

Este documento es el mapa **tabla → controlador**, que es lo que pide el
trabajo. Se genera del propio código: cada archivo de
`api-administracion/src/controllers/tablas/` dice de qué tabla es y por dónde
se escribe.

## Cómo está organizado

Cada tabla tiene **su** controlador en `src/controllers/tablas/`, montado en
`GET /api/v1/tablas/<tabla>`. Son delgados: describen su tabla y delegan en el
controlador genérico, que ya sabe listar con paginación y orden y devolver un
registro. La descripción de columnas sale del modelo, no se escribe a mano.

Son de **solo lectura**, y es una decisión de seguridad: escribir por ahí
saltearía las funciones de negocio de la base (un `POST` a `pago` insertaría
una fila sin `fn_registrar_pago`, es decir sin validar el saldo ni dejar
bitácora). Las escrituras siguen entrando por el módulo de cada documento, y la
columna "Se escribe desde" dice por cuál.

`GET /api/v1/tablas` devuelve el índice, y `npm run flujos` lo recorre
comprobando, para cada tabla, que el listado responde, que la paginación valida
y que `POST` y `DELETE` **no existen**.

## Mapa

| Tabla | Controlador | CRUD completo en | Se escribe desde |
|---|---|---|---|
| `produccion.abono_cliente` | `tablas/abono_cliente.controller.js` | — | ventas (POST /ventas/abonos, fn_registrar_abono) |
| `produccion.atributo` | `tablas/atributo.controller.js` | `/api/v1/atributos` | el recurso genérico |
| `produccion.auditoria` | `tablas/auditoria.controller.js` 🔒 | — | SOLO INSERCION: la escriben los disparadores de auditoria. No se edita ni se borra |
| `produccion.canal_venta` | `tablas/canal_venta.controller.js` | `/api/v1/canales-venta` | el recurso genérico |
| `produccion.categoria` | `tablas/categoria.controller.js` | `/api/v1/categorias` | el recurso genérico |
| `produccion.categoria_atributo` | `tablas/categoria_atributo.controller.js` (sin `/:id`) | — | catalogo, al decir que atributos usa una categoria |
| `produccion.ciudad` | `tablas/ciudad.controller.js` | `/api/v1/ciudades` | el recurso genérico |
| `produccion.cliente` | `tablas/cliente.controller.js` | `/api/v1/clientes` | el recurso genérico |
| `produccion.combo` | `tablas/combo.controller.js` | — | catalogo (combos de la tienda) |
| `produccion.combo_componente` | `tablas/combo_componente.controller.js` (sin `/:id`) | — | catalogo, al armar los componentes de un combo |
| `produccion.comprobante_compra` | `tablas/comprobante_compra.controller.js` | — | compras (POST /compras/comprobantes, fn_registrar_comprobante_compra) |
| `produccion.comprobante_venta` | `tablas/comprobante_venta.controller.js` | — | facturacion (POST /ventas/pedidos/:id/factura, fn_emitir_comprobante) |
| `produccion.cuenta_por_cobrar` | `tablas/cuenta_por_cobrar.controller.js` | — | ventas: la crea la facturacion a credito; su saldo lo mueven los abonos |
| `produccion.datos_facturacion` | `tablas/datos_facturacion.controller.js` | `/api/v1/datos-facturacion` | el recurso genérico |
| `produccion.descuento_volumen` | `tablas/descuento_volumen.controller.js` | `/api/v1/descuentos-volumen` | el recurso genérico |
| `produccion.detalle_movimiento` | `tablas/detalle_movimiento.controller.js` | — | SOLO INSERCION: las lineas del movimiento, por la misma razon |
| `produccion.detalle_nota_credito` | `tablas/detalle_nota_credito.controller.js` | — | facturacion, al emitir la nota de credito |
| `produccion.detalle_orden_compra` | `tablas/detalle_orden_compra.controller.js` | — | compras: las lineas se reemplazan con PUT /compras/ordenes/:id/lineas (fn_editar_orden_compra, solo en BORRADOR) |
| `produccion.detalle_pedido` | `tablas/detalle_pedido.controller.js` | — | ventas: las lineas se reemplazan con PUT /ventas/pedidos/:id/lineas (fn_editar_pedido, solo PEN y sin pagos) |
| `produccion.direccion` | `tablas/direccion.controller.js` | `/api/v1/direcciones` | el recurso genérico |
| `produccion.empleado` | `tablas/empleado.controller.js` | `/api/v1/empleados` | el recurso genérico |
| `produccion.empresa` | `tablas/empresa.controller.js` | — | datos de la empresa emisora (se cargan al instalar la base) |
| `produccion.envio` | `tablas/envio.controller.js` | — | ventas, al elegir entrega a domicilio en el pedido o la cotizacion |
| `produccion.estado_pedido` | `tablas/estado_pedido.controller.js` | — | catalogo fijo de la base (PEN, PAG, FAC, DES, ENT, CAN) |
| `produccion.historial_estado_pedido` | `tablas/historial_estado_pedido.controller.js` | — | SOLO INSERCION: lo escribe la maquina de estados (tr_historial_estado_validar). Por aca no se corrige un estado |
| `produccion.historial_precio` | `tablas/historial_precio.controller.js` | — | SOLO INSERCION: fn_registrar_precio deja el historial. Un precio no se edita, se registra otro |
| `produccion.log_evento` | `tablas/log_evento.controller.js` 🔒 | — | SOLO INSERCION: la escribe pr_log desde la base. No se edita ni se borra: es la bitacora |
| `produccion.lote` | `tablas/lote.controller.js` | — | inventario: los crea la recepcion de compra (fn_recepcionar_compra) con su costo real |
| `produccion.marca` | `tablas/marca.controller.js` | `/api/v1/marcas` | el recurso genérico |
| `produccion.metodo_pago` | `tablas/metodo_pago.controller.js` | `/api/v1/metodos-pago` | el recurso genérico |
| `produccion.motivo_avance` | `tablas/motivo_avance.controller.js` | `/api/v1/motivos-avance` | el recurso genérico |
| `produccion.motivo_devolucion` | `tablas/motivo_devolucion.controller.js` | `/api/v1/motivos-devolucion` | el recurso genérico |
| `produccion.movimiento_inventario` | `tablas/movimiento_inventario.controller.js` | — | SOLO INSERCION: cada movimiento es un hecho del karde (recepcion, venta, ajuste). No se edita |
| `produccion.nota_credito` | `tablas/nota_credito.controller.js` | — | facturacion (notas de credito al cliente) |
| `produccion.nota_credito_proveedor` | `tablas/nota_credito_proveedor.controller.js` | — | compras (notas de credito del proveedor) |
| `produccion.oferta` | `tablas/oferta.controller.js` | — | catalogo (ofertas por producto o presentacion) |
| `produccion.orden_compra` | `tablas/orden_compra.controller.js` | — | compras (POST /compras/ordenes, PUT /compras/ordenes/:id/lineas) |
| `produccion.pago` | `tablas/pago.controller.js` | — | ventas (POST /ventas/pedidos/:id/pagos, fn_registrar_pago): valida el saldo y deja bitacora |
| `produccion.pago_proveedor` | `tablas/pago_proveedor.controller.js` | — | compras (POST /compras/comprobantes/:id/pagos, fn_registrar_pago_proveedor) |
| `produccion.pedido` | `tablas/pedido.controller.js` | — | ventas (POST /ventas/pedidos, fn_crear_pedido) |
| `produccion.permiso` | `tablas/permiso.controller.js` | — | catalogo fijo de la base (los codigos no se crean desde la API) |
| `produccion.presentacion` | `tablas/presentacion.controller.js` | — | catalogo (las formas de venta de una variante) |
| `produccion.producto` | `tablas/producto.controller.js` | `/api/v1/productos` | el recurso genérico |
| `produccion.producto_proveedor` | `tablas/producto_proveedor.controller.js` (sin `/:id`) | — | catalogo, al indicar que proveedores traen un producto |
| `produccion.proveedor` | `tablas/proveedor.controller.js` | `/api/v1/proveedores` | el recurso genérico |
| `produccion.provincia` | `tablas/provincia.controller.js` | `/api/v1/provincias` | el recurso genérico |
| `produccion.punto_emision` | `tablas/punto_emision.controller.js` | `/api/v1/puntos-emision` | el recurso genérico |
| `produccion.reembolso` | `tablas/reembolso.controller.js` | — | facturacion, al devolver un pago |
| `produccion.rol` | `tablas/rol.controller.js` | — | seguridad (roles y permisos: POST /seguridad/roles) |
| `produccion.rol_permiso` | `tablas/rol_permiso.controller.js` (sin `/:id`) | — | seguridad, al editar los permisos de un rol |
| `produccion.sector` | `tablas/sector.controller.js` | `/api/v1/sectores` | el recurso genérico |
| `produccion.tarifa_iva` | `tablas/tarifa_iva.controller.js` | `/api/v1/tarifas-iva` | el recurso genérico |
| `produccion.telefono` | `tablas/telefono.controller.js` | `/api/v1/telefonos` | el recurso genérico |
| `produccion.tipo_comprobante` | `tablas/tipo_comprobante.controller.js` | — | catalogo fijo del SRI |
| `produccion.tipo_identificacion` | `tablas/tipo_identificacion.controller.js` | `/api/v1/tipos-identificacion` | el recurso genérico |
| `produccion.tipo_movimiento` | `tablas/tipo_movimiento.controller.js` | — | catalogo fijo de la base (COM, VEN, AJP, AJN, INI...) |
| `produccion.transportista` | `tablas/transportista.controller.js` | `/api/v1/transportistas` | el recurso genérico |
| `produccion.unidad_medida` | `tablas/unidad_medida.controller.js` | `/api/v1/unidades-medida` | el recurso genérico |
| `produccion.usuario` | `tablas/usuario.controller.js` | `/api/v1/usuarios` | el recurso genérico |
| `produccion.usuario_rol` | `tablas/usuario_rol.controller.js` (sin `/:id`) | — | seguridad, al asignar roles a un usuario |
| `produccion.valor_atributo` | `tablas/valor_atributo.controller.js` | `/api/v1/valores-atributo` | el recurso genérico |
| `produccion.variante` | `tablas/variante.controller.js` | — | catalogo (POST /catalogo/productos y sus variantes) |
| `produccion.variante_valor` | `tablas/variante_valor.controller.js` (sin `/:id`) | — | catalogo, al definir color y talla de una variante |

🔒 = leerla exige el permiso `AUDITORIA_CONSULTAR`.
Las tablas de clave compuesta (`categoria_atributo`, `combo_componente`, `producto_proveedor`, `rol_permiso`, `usuario_rol`, `variante_valor`) solo publican el
listado: no hay un `:id` que identifique una fila.

## Las 8 que no tienen controlador de tabla, y por qué

| Tabla | Quién la gestiona | Por qué no se publica acá |
|---|---|---|
| `ecommerce.cuenta_web` | api-tienda · `cuentas.controller.js` | Datos de clientes de la tienda. No se publica en la API de administración: la tienda es pública y exponerlos filtraría datos personales. |
| `ecommerce.carrito` | api-tienda · `carritos.controller.js` | Carrito del comprador, con su token. Mismo motivo. |
| `ecommerce.item_carrito` | api-tienda · `carritos.controller.js` | Líneas del carrito: se gestionan desde su carrito. |
| `ecommerce.log_evento_web` | la base (`pr_log_web`) | Solo inserción, como la bitácora de administración. |
| `produccion.cotizacion` | `cotizaciones.controller.js` | Sin modelo de Sequelize todavía (migración 25): su módulo la consulta con SQL directo. Tendrá su controlador de tabla cuando se regeneren los modelos (`npm run modelos`, que necesita la base). |
| `produccion.cotizacion_linea` | `cotizaciones.controller.js` | Igual que su cabecera. |
| `produccion.catalogo_cambio` | la base (migración 18) | Buzón de salida del catálogo: lo escriben disparadores y lo consume el job de la caché. Fontanería interna. |
| `produccion.catalogo_reloj` | la base (migración 18) | Reloj del buzón del catálogo. Fontanería interna. |
