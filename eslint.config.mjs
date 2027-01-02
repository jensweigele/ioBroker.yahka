// ioBroker eslint template configuration file for js and ts files
import config from "@iobroker/eslint-config";
import globals from "globals";

// src/shared runs in the settings page (browser) too: pure modules only
const NOT_IN_BROWSER = [
    {
        group: ["node:*", "fs", "path", "os", "child_process", "crypto", "util"],
        message: "src/shared must stay free of Node APIs.",
    },
    {
        group: ["@homebridge/*", "@iobroker/*", "debug"],
        message: "src/shared must stay free of HAP and ioBroker imports.",
    },
];

/** ESLint does not merge the options of a rule, so each folder gets the whole list */
const sharedFolder = (folder, ...patterns) => ({
    files: [`src/shared/${folder}/**/*.ts`],
    ignores: ["**/*.test.ts"], // tests run in Node only
    rules: { "no-restricted-imports": ["error", { patterns: [...NOT_IN_BROWSER, ...patterns] }] },
});

export default [
    ...config,

    {
        ignores: [
            "build/**",
            "admin/**",
            "src-admin/**", // has its own config, see 'npm run lint:react'
            "**/adapter-config.d.ts", // augments the adapter config type, like the template
            ".dev-server/**",
            ".claude/**", // agent worktrees and notes, not part of the project
        ],
    },

    {
        rules: {
            // the sources are documented with plain comments; jsdoc tags would only repeat the TypeScript signatures
            "jsdoc/require-jsdoc": "off",
            "jsdoc/require-param": "off",
            "jsdoc/require-returns": "off",
            "jsdoc/require-param-description": "off",
            "jsdoc/require-returns-description": "off",
            // prettier places the braces: a class header it wraps puts "{" on its own line, which this rule rejects
            "brace-style": "off",
        },
    },

    {
        files: ["test/**/*.js"],
        languageOptions: { globals: globals.mocha },
    },

    {
        files: ["src/**/*.test.ts", "test/**/*.ts"],
        rules: {
            // return types of test helpers are inferred: spelling out the mock shapes would only repeat them
            "@typescript-eslint/explicit-function-return-type": "off",
            "@typescript-eslint/explicit-module-boundary-types": "off",
            // tests keep `import x = require()`: sinon has to stub the module object itself, not a namespace copy
            "@typescript-eslint/no-require-imports": ["error", { allowAsImport: true }],
        },
    },

    sharedFolder("config", {
        group: ["../../*"],
        message: "src/shared/config must not import from outside of itself.",
    }),

    sharedFolder(
        "autoconfig",
        {
            group: ["type-detector", "type-detector/*", "react", "react-dom", "@mui/*", "@yahka/*"],
            message:
                "No detector (it lives in src-admin/src/lib/detect.ts), UI or alias imports in src/shared/autoconfig.",
        },
        {
            // ../helpers and ../types are the vendor rules' parents inside autoconfig/
            // ../config/folders is import-free: the one place that says what "the same folder" means
            regex: "^\\.\\./(?!config/types$|config/folders$|helpers$|types$)",
            message: "src/shared/autoconfig may only import ../config/types (type-only), ../config/folders and itself.",
        },
    ),
];
