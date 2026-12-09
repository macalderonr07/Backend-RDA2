/*==============================================================*/
/* Migracion: administracion puede LEER el buzon del catalogo   */
/*                                                              */
/* produccion.catalogo_cambio y produccion.catalogo_reloj son   */
/* el buzon de salida del catalogo (migracion 18): que productos */
/* hay que reconstruir en la cache de Redis y cuando fue el     */
/* ultimo barrido. Los escriben disparadores de la base y los   */
/* consume el worker de la API de la tienda, asi que se les      */
/* concedio permiso solo al rol del e-commerce:                  */
/*                                                              */
/*   catalogo_cambio -> ELITE_ECOMMERCE (SELECT, DELETE)         */
/*   catalogo_reloj  -> a nadie                                  */
/*                                                              */
/* Por eso la API de administracion no podia listarlas: su rol   */
/* ELITE_PRODUCCION no las veia, aunque son de su esquema.       */
/*                                                              */
/* Esta migracion le concede SELECT, y nada mas:                 */
/*  - es de LECTURA: administracion no escribe el buzon; quien   */
/*    lo vacia sigue siendo el worker de la tienda;              */
/*  - lo que hay dentro no es sensible: ids de producto, de       */
/*    donde vino el cambio y una marca de tiempo. Ningun dato    */
/*    de clientes, ningun monto;                                 */
/*  - sirve para diagnosticar: si la tienda muestra un precio    */
/*    viejo, el buzon dice si el cambio quedo sin procesar.      */
/*                                                              */
/* Se puede correr mas de una vez (GRANT es idempotente).       */
/*==============================================================*/
SET DEFINE OFF
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
ALTER SESSION SET CURRENT_SCHEMA = produccion;

GRANT SELECT ON produccion.catalogo_cambio TO elite_produccion;
GRANT SELECT ON produccion.catalogo_reloj  TO elite_produccion;

EXIT
