// eslint.config.js — análisis estático de la API de administración (npm run lint)
//
// Se quedan las reglas que atrapan errores; las de formato, no: esa discusión
// no vale automatizarla aquí. `eqeqeq` va en "smart" para permitir `!= null`,
// que es el único caso donde la comparación laxa es la herramienta correcta.
import js from "@eslint/js";
import globals from "globals";

export default [
    { ignores: ["node_modules/**", "src/models/tablas.generado.js"] },

    js.configs.recommended,

    {
        files: ["src/**/*.js"],
        languageOptions: {
            ecmaVersion: 2024,
            sourceType: "module",
            globals: { ...globals.node },
        },
        rules: {
            eqeqeq: ["error", "smart"],
            "no-var": "error",
            "prefer-const": "error",
            // El guion bajo es la marca de "a proposito sin usar": Express
            // EXIGE cuatro parametros para reconocer un middleware de errores
            // (err, req, res, next) aunque no se use el ultimo, y un callback
            // de la base recibe argumentos que no siempre interesan.
            "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
            // Un console.log en la API ensucia el log del servidor; los errores
            // sí van ahí (errorHandler los escribe con el id de correlación).
            "no-console": ["error", { allow: ["error", "warn"] }],
        },
    },

    {
        // Los guiones (humo, flujos, contrato, semilla) SON de consola: su
        // salida es el informe que lee quien los corre.
        files: ["scripts/**/*.mjs", "db/**/*.mjs"],
        languageOptions: {
            ecmaVersion: 2024,
            sourceType: "module",
            globals: { ...globals.node },
        },
        rules: {
            eqeqeq: ["error", "smart"],
            "no-var": "error",
            "prefer-const": "error",
            // El guion bajo es la marca de "a proposito sin usar": Express
            // EXIGE cuatro parametros para reconocer un middleware de errores
            // (err, req, res, next) aunque no se use el ultimo, y un callback
            // de la base recibe argumentos que no siempre interesan.
            "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
        },
    },
    {
        // Estos SI escriben en consola a proposito, y va al final porque en la
        // configuracion plana gana el ultimo bloque que coincide:
        //  - server.js: la linea de arranque es lo primero que se mira cuando
        //    algo no levanta;
        //  - el sincronizador de la cache: su salida es el informe de lo que
        //    reconstruyo.
        files: ["src/server.js", "src/cache/**/*.js"],
        languageOptions: { ecmaVersion: 2024, sourceType: "module", globals: { ...globals.node } },
        rules: { "no-console": "off" },
    },
];
