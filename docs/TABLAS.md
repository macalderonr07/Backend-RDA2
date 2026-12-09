# Tablas y controladores

La base tiene **71 tablas**: 67 en el esquema `produccion` y 4 en `ecommerce`.

Este documento es el mapa **tabla → controlador**, que es lo que pide el
trabajo. Se genera del propio código: cada archivo de
`api-administracion/src/controllers/tablas/` dice de qué tabla es y por dónde
se escribe.

## Cómo está organizado

**Las 67 de `produccion` tienen su controlador**, uno por tabla, en
`api-administracion/src/controllers/tablas/`. Cada archivo tiene **su propio
código**: su nombre de tabla, sus columnas, su clave y sus dos manejadores
(`listar` y `obtener`) escritos ahí. Se lee solo, sin ir a buscar una fábrica
compartida.

Ninguno conoce Sequelize. Cada uno declara qué tabla y qué columnas publica, y
el acceso a datos lo hace `src/repositories/tabla.repository.js`, que es el
único que toca los modelos — como manda [ARQUITECTURA.md](ARQUITECTURA.md) 1.2:
*ni controladores ni rutas conocen los modelos*.

**Son de solo lectura, y es una decisión, no algo a medio hacer.** Escribir por
ahí saltearía las funciones de negocio de la base: un `POST` a `pago`
insertaría una fila sin `fn_registrar_pago`, es decir sin validar el saldo y
sin dejar bitácora. Las escrituras entran por el módulo de cada documento
(ventas, compras, inventario, catálogo), y la última columna de la tabla de
abajo dice por dónde para cada una.

**Seis tablas no publican `/:id`** porque su clave es compuesta
(`usuario_rol`, `rol_permiso`, `categoria_atributo`, `variante_valor`,
`combo_componente`, `producto_proveedor`): un solo valor en la ruta no
identifica una fila. Se consultan por su listado.

**Qué exige cada ruta:** estar autenticado, como el resto de la API. La bitácora
(`log_evento`, `auditoria`) exige además `AUDITORIA_CONSULTAR`. Y las 67
rutas comparten un tope de peticiones por minuto: juntas son la base entera, así
que el permiso dice *qué* se puede leer y el tope *a qué ritmo*
(`middlewares/ritmo.js`).

**Cómo se comprueba.** `npm run flujos` recorre `GET /tablas` —el índice que
publica una fila por tabla— y para cada una comprueba que el listado responde,
que trae paginación, que `page=0` da 422, que `POST` y `DELETE` **no
existen** y que un id mal formado da 404 o 422.

## Mapa

| Tabla | Controlador | Rutas | Por dónde SÍ se escribe |
|---|---|---|---|
| `abono_cliente` | [`tablas/abono_cliente.controller.js`](../api-administracion/src/controllers/tablas/abono_cliente.controller.js) | `GET /tablas/abono_cliente`, `/:id` | Se escribe desde ventas (POST /ventas/abonos, fn_registrar_abono). |
| `atributo` | [`tablas/atributo.controller.js`](../api-administracion/src/controllers/tablas/atributo.controller.js) | `GET /tablas/atributo`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `auditoria` | [`tablas/auditoria.controller.js`](../api-administracion/src/controllers/tablas/auditoria.controller.js) | `GET /tablas/auditoria`, `/:id` | Se escribe desde SOLO INSERCION: la escriben los disparadores de auditoria. No se edita ni se borra. |
| `canal_venta` | [`tablas/canal_venta.controller.js`](../api-administracion/src/controllers/tablas/canal_venta.controller.js) | `GET /tablas/canal_venta`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `catalogo_cambio` | [`tablas/catalogo_cambio.controller.js`](../api-administracion/src/controllers/tablas/catalogo_cambio.controller.js) | `GET /tablas/catalogo_cambio`, `/:id` | Se escribe desde disparadores de la base y el job del catálogo; la vacía el worker de la API de la tienda. |
| `catalogo_reloj` | [`tablas/catalogo_reloj.controller.js`](../api-administracion/src/controllers/tablas/catalogo_reloj.controller.js) | `GET /tablas/catalogo_reloj`, `/:id` | Se escribe desde el worker del catálogo de la API de la tienda: una sola fila con la marca del último barrido. |
| `categoria` | [`tablas/categoria.controller.js`](../api-administracion/src/controllers/tablas/categoria.controller.js) | `GET /tablas/categoria`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `categoria_atributo` | [`tablas/categoria_atributo.controller.js`](../api-administracion/src/controllers/tablas/categoria_atributo.controller.js) | `GET /tablas/categoria_atributo` | Se escribe desde catalogo, al decir que atributos usa una categoria. |
| `ciudad` | [`tablas/ciudad.controller.js`](../api-administracion/src/controllers/tablas/ciudad.controller.js) | `GET /tablas/ciudad`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `cliente` | [`tablas/cliente.controller.js`](../api-administracion/src/controllers/tablas/cliente.controller.js) | `GET /tablas/cliente`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `combo` | [`tablas/combo.controller.js`](../api-administracion/src/controllers/tablas/combo.controller.js) | `GET /tablas/combo`, `/:id` | Se escribe desde catalogo (combos de la tienda). |
| `combo_componente` | [`tablas/combo_componente.controller.js`](../api-administracion/src/controllers/tablas/combo_componente.controller.js) | `GET /tablas/combo_componente` | Se escribe desde catalogo, al armar los componentes de un combo. |
| `comprobante_compra` | [`tablas/comprobante_compra.controller.js`](../api-administracion/src/controllers/tablas/comprobante_compra.controller.js) | `GET /tablas/comprobante_compra`, `/:id` | Se escribe desde compras (POST /compras/comprobantes, fn_registrar_comprobante_compra). |
| `comprobante_venta` | [`tablas/comprobante_venta.controller.js`](../api-administracion/src/controllers/tablas/comprobante_venta.controller.js) | `GET /tablas/comprobante_venta`, `/:id` | Se escribe desde facturacion (POST /ventas/pedidos/:id/factura, fn_emitir_comprobante). |
| `cotizacion` | [`tablas/cotizacion.controller.js`](../api-administracion/src/controllers/tablas/cotizacion.controller.js) | `GET /tablas/cotizacion`, `/:id` | Se escribe desde la tienda (fn_crear_cotizacion_desde_carrito, al enviar el carrito) y desde cotizaciones al confirmarla (fn_confirmar_cotizacion). |
| `cotizacion_linea` | [`tablas/cotizacion_linea.controller.js`](../api-administracion/src/controllers/tablas/cotizacion_linea.controller.js) | `GET /tablas/cotizacion_linea`, `/:id` | Se escribe con su cabecera y desde cotizaciones, al ajustar cantidades o productos (/ventas/cotizaciones/:id/lineas). |
| `cuenta_por_cobrar` | [`tablas/cuenta_por_cobrar.controller.js`](../api-administracion/src/controllers/tablas/cuenta_por_cobrar.controller.js) | `GET /tablas/cuenta_por_cobrar`, `/:id` | Se escribe desde ventas: la crea la facturacion a credito; su saldo lo mueven los abonos. |
| `datos_facturacion` | [`tablas/datos_facturacion.controller.js`](../api-administracion/src/controllers/tablas/datos_facturacion.controller.js) | `GET /tablas/datos_facturacion`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `descuento_volumen` | [`tablas/descuento_volumen.controller.js`](../api-administracion/src/controllers/tablas/descuento_volumen.controller.js) | `GET /tablas/descuento_volumen`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `detalle_movimiento` | [`tablas/detalle_movimiento.controller.js`](../api-administracion/src/controllers/tablas/detalle_movimiento.controller.js) | `GET /tablas/detalle_movimiento`, `/:id` | Se escribe desde SOLO INSERCION: las lineas del movimiento, por la misma razon. |
| `detalle_nota_credito` | [`tablas/detalle_nota_credito.controller.js`](../api-administracion/src/controllers/tablas/detalle_nota_credito.controller.js) | `GET /tablas/detalle_nota_credito`, `/:id` | Se escribe desde facturacion, al emitir la nota de credito. |
| `detalle_orden_compra` | [`tablas/detalle_orden_compra.controller.js`](../api-administracion/src/controllers/tablas/detalle_orden_compra.controller.js) | `GET /tablas/detalle_orden_compra`, `/:id` | Se escribe desde compras: las lineas nacen con la orden y se reemplazan |
| `detalle_pedido` | [`tablas/detalle_pedido.controller.js`](../api-administracion/src/controllers/tablas/detalle_pedido.controller.js) | `GET /tablas/detalle_pedido`, `/:id` | Se escribe desde ventas: las lineas se reemplazan con PUT /ventas/pedidos/:id/lineas (fn_editar_pedido, solo PEN y sin pagos). |
| `direccion` | [`tablas/direccion.controller.js`](../api-administracion/src/controllers/tablas/direccion.controller.js) | `GET /tablas/direccion`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `empleado` | [`tablas/empleado.controller.js`](../api-administracion/src/controllers/tablas/empleado.controller.js) | `GET /tablas/empleado`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `empresa` | [`tablas/empresa.controller.js`](../api-administracion/src/controllers/tablas/empresa.controller.js) | `GET /tablas/empresa`, `/:id` | Se escribe desde datos de la empresa emisora (se cargan al instalar la base). |
| `envio` | [`tablas/envio.controller.js`](../api-administracion/src/controllers/tablas/envio.controller.js) | `GET /tablas/envio`, `/:id` | Se escribe desde ventas, al elegir entrega a domicilio en el pedido o la cotizacion. |
| `estado_pedido` | [`tablas/estado_pedido.controller.js`](../api-administracion/src/controllers/tablas/estado_pedido.controller.js) | `GET /tablas/estado_pedido`, `/:id` | Se escribe desde catalogo fijo de la base (PEN, PAG, FAC, DES, ENT, CAN). |
| `historial_estado_pedido` | [`tablas/historial_estado_pedido.controller.js`](../api-administracion/src/controllers/tablas/historial_estado_pedido.controller.js) | `GET /tablas/historial_estado_pedido`, `/:id` | Se escribe desde SOLO INSERCION: lo escribe la maquina de estados (tr_historial_estado_validar). Por aca no se corrige un estado. |
| `historial_precio` | [`tablas/historial_precio.controller.js`](../api-administracion/src/controllers/tablas/historial_precio.controller.js) | `GET /tablas/historial_precio`, `/:id` | Se escribe desde SOLO INSERCION: fn_registrar_precio deja el historial. Un precio no se edita, se registra otro. |
| `log_evento` | [`tablas/log_evento.controller.js`](../api-administracion/src/controllers/tablas/log_evento.controller.js) | `GET /tablas/log_evento`, `/:id` | Se escribe desde SOLO INSERCION: la escribe pr_log desde la base. No se edita ni se borra: es la bitacora. |
| `lote` | [`tablas/lote.controller.js`](../api-administracion/src/controllers/tablas/lote.controller.js) | `GET /tablas/lote`, `/:id` | Se escribe desde inventario: los crea la recepcion de compra (fn_recepcionar_compra) con su costo real. |
| `marca` | [`tablas/marca.controller.js`](../api-administracion/src/controllers/tablas/marca.controller.js) | `GET /tablas/marca`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `metodo_pago` | [`tablas/metodo_pago.controller.js`](../api-administracion/src/controllers/tablas/metodo_pago.controller.js) | `GET /tablas/metodo_pago`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `motivo_avance` | [`tablas/motivo_avance.controller.js`](../api-administracion/src/controllers/tablas/motivo_avance.controller.js) | `GET /tablas/motivo_avance`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `motivo_devolucion` | [`tablas/motivo_devolucion.controller.js`](../api-administracion/src/controllers/tablas/motivo_devolucion.controller.js) | `GET /tablas/motivo_devolucion`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `movimiento_inventario` | [`tablas/movimiento_inventario.controller.js`](../api-administracion/src/controllers/tablas/movimiento_inventario.controller.js) | `GET /tablas/movimiento_inventario`, `/:id` | Se escribe desde SOLO INSERCION: cada movimiento es un hecho del karde (recepcion, venta, ajuste). No se edita. |
| `nota_credito` | [`tablas/nota_credito.controller.js`](../api-administracion/src/controllers/tablas/nota_credito.controller.js) | `GET /tablas/nota_credito`, `/:id` | Se escribe desde facturacion (notas de credito al cliente). |
| `nota_credito_proveedor` | [`tablas/nota_credito_proveedor.controller.js`](../api-administracion/src/controllers/tablas/nota_credito_proveedor.controller.js) | `GET /tablas/nota_credito_proveedor`, `/:id` | Se escribe desde compras (notas de credito del proveedor). |
| `oferta` | [`tablas/oferta.controller.js`](../api-administracion/src/controllers/tablas/oferta.controller.js) | `GET /tablas/oferta`, `/:id` | Se escribe desde catalogo (ofertas por producto o presentacion). |
| `orden_compra` | [`tablas/orden_compra.controller.js`](../api-administracion/src/controllers/tablas/orden_compra.controller.js) | `GET /tablas/orden_compra`, `/:id` | Se escribe desde compras (POST /compras/ordenes, PUT /compras/ordenes/:id/lineas). |
| `pago` | [`tablas/pago.controller.js`](../api-administracion/src/controllers/tablas/pago.controller.js) | `GET /tablas/pago`, `/:id` | Se escribe desde ventas (POST /ventas/pedidos/:id/pagos, fn_registrar_pago): valida el saldo y deja bitacora. |
| `pago_proveedor` | [`tablas/pago_proveedor.controller.js`](../api-administracion/src/controllers/tablas/pago_proveedor.controller.js) | `GET /tablas/pago_proveedor`, `/:id` | Se escribe desde compras (POST /compras/comprobantes/:id/pagos, fn_registrar_pago_proveedor). |
| `pedido` | [`tablas/pedido.controller.js`](../api-administracion/src/controllers/tablas/pedido.controller.js) | `GET /tablas/pedido`, `/:id` | Se escribe desde ventas (POST /ventas/pedidos, fn_crear_pedido). |
| `permiso` | [`tablas/permiso.controller.js`](../api-administracion/src/controllers/tablas/permiso.controller.js) | `GET /tablas/permiso`, `/:id` | Se escribe desde catalogo fijo de la base (los codigos no se crean desde la API). |
| `presentacion` | [`tablas/presentacion.controller.js`](../api-administracion/src/controllers/tablas/presentacion.controller.js) | `GET /tablas/presentacion`, `/:id` | Se escribe desde catalogo (las formas de venta de una variante). |
| `producto` | [`tablas/producto.controller.js`](../api-administracion/src/controllers/tablas/producto.controller.js) | `GET /tablas/producto`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `producto_proveedor` | [`tablas/producto_proveedor.controller.js`](../api-administracion/src/controllers/tablas/producto_proveedor.controller.js) | `GET /tablas/producto_proveedor` | Se escribe desde catalogo, al indicar que proveedores traen un producto. |
| `proveedor` | [`tablas/proveedor.controller.js`](../api-administracion/src/controllers/tablas/proveedor.controller.js) | `GET /tablas/proveedor`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `provincia` | [`tablas/provincia.controller.js`](../api-administracion/src/controllers/tablas/provincia.controller.js) | `GET /tablas/provincia`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `punto_emision` | [`tablas/punto_emision.controller.js`](../api-administracion/src/controllers/tablas/punto_emision.controller.js) | `GET /tablas/punto_emision`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `reembolso` | [`tablas/reembolso.controller.js`](../api-administracion/src/controllers/tablas/reembolso.controller.js) | `GET /tablas/reembolso`, `/:id` | Se escribe desde facturacion, al devolver un pago. |
| `rol` | [`tablas/rol.controller.js`](../api-administracion/src/controllers/tablas/rol.controller.js) | `GET /tablas/rol`, `/:id` | Se escribe desde seguridad (roles y permisos: POST /seguridad/roles). |
| `rol_permiso` | [`tablas/rol_permiso.controller.js`](../api-administracion/src/controllers/tablas/rol_permiso.controller.js) | `GET /tablas/rol_permiso` | Se escribe desde seguridad, al editar los permisos de un rol. |
| `sector` | [`tablas/sector.controller.js`](../api-administracion/src/controllers/tablas/sector.controller.js) | `GET /tablas/sector`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `tarifa_iva` | [`tablas/tarifa_iva.controller.js`](../api-administracion/src/controllers/tablas/tarifa_iva.controller.js) | `GET /tablas/tarifa_iva`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `telefono` | [`tablas/telefono.controller.js`](../api-administracion/src/controllers/tablas/telefono.controller.js) | `GET /tablas/telefono`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `tipo_comprobante` | [`tablas/tipo_comprobante.controller.js`](../api-administracion/src/controllers/tablas/tipo_comprobante.controller.js) | `GET /tablas/tipo_comprobante`, `/:id` | Se escribe desde catalogo fijo del SRI. |
| `tipo_identificacion` | [`tablas/tipo_identificacion.controller.js`](../api-administracion/src/controllers/tablas/tipo_identificacion.controller.js) | `GET /tablas/tipo_identificacion`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `tipo_movimiento` | [`tablas/tipo_movimiento.controller.js`](../api-administracion/src/controllers/tablas/tipo_movimiento.controller.js) | `GET /tablas/tipo_movimiento`, `/:id` | Se escribe desde catalogo fijo de la base (COM, VEN, AJP, AJN, INI...). |
| `transportista` | [`tablas/transportista.controller.js`](../api-administracion/src/controllers/tablas/transportista.controller.js) | `GET /tablas/transportista`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `unidad_medida` | [`tablas/unidad_medida.controller.js`](../api-administracion/src/controllers/tablas/unidad_medida.controller.js) | `GET /tablas/unidad_medida`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `usuario` | [`tablas/usuario.controller.js`](../api-administracion/src/controllers/tablas/usuario.controller.js) | `GET /tablas/usuario`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `usuario_rol` | [`tablas/usuario_rol.controller.js`](../api-administracion/src/controllers/tablas/usuario_rol.controller.js) | `GET /tablas/usuario_rol` | Se escribe desde seguridad, al asignar roles a un usuario. |
| `valor_atributo` | [`tablas/valor_atributo.controller.js`](../api-administracion/src/controllers/tablas/valor_atributo.controller.js) | `GET /tablas/valor_atributo`, `/:id` | Se escribe desde el módulo que le corresponde (ver docs/TABLAS.md). |
| `variante` | [`tablas/variante.controller.js`](../api-administracion/src/controllers/tablas/variante.controller.js) | `GET /tablas/variante`, `/:id` | Se escribe desde catalogo (POST /catalogo/productos y sus variantes). |
| `variante_valor` | [`tablas/variante_valor.controller.js`](../api-administracion/src/controllers/tablas/variante_valor.controller.js) | `GET /tablas/variante_valor` | Se escribe desde catalogo, al definir color y talla de una variante. |

## Las 4 de `ecommerce`, y por qué no están aquí

| Tabla | Quién la gestiona |
|---|---|
| `ecommerce.cuenta_web` | api-tienda · `cuentas.controller.js` |
| `ecommerce.carrito` | api-tienda · `carritos.controller.js` |
| `ecommerce.item_carrito` | api-tienda · `carritos.controller.js` |
| `ecommerce.log_evento_web` | la base (`pr_log_web`), solo inserción |

No es que falten: **la API de administración no puede leerlas**. Los roles de la
base están separados a propósito (`ELITE_PRODUCCION` y `ELITE_ECOMMERCE`) y
su usuario `app_admin` tiene **cero** privilegios sobre `ecommerce`:

```sql
SELECT COUNT(*) FROM dba_tab_privs
 WHERE grantee IN (SELECT granted_role FROM dba_role_privs WHERE grantee = 'APP_ADMIN')
   AND owner = 'ECOMMERCE';   -- 0
```

Publicarlas desde administración pediría concederle acceso de lectura a los
carritos y las cuentas de los clientes de la tienda — datos personales — y eso
rompería el mínimo privilegio que el propio proyecto documenta como medida de
seguridad. Sus controladores viven en la API que sí es dueña de ese esquema.
