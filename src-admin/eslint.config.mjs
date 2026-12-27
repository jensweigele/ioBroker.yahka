import config, { reactConfig } from "@iobroker/eslint-config";

// Flat config for the settings page. The rules and the prettier settings are the
// ones of the root project (@iobroker/eslint-config with its React block, resolved from the root node_modules).
// The lint script allows exactly the warnings of the React hook rules below and no others.
export default [
    ...config,
    ...reactConfig,

    {
        ignores: ["build/"],
    },

    {
        languageOptions: {
            parserOptions: {
                projectService: {
                    allowDefaultProject: ["*.js", "*.mjs"],
                },
                tsconfigRootDir: import.meta.dirname,
            },
        },
    },

    {
        // the shared config modules (../src/shared/config) are linted by the root project
        files: ["src/**/*.{ts,tsx}", "test/**/*.{ts,tsx}"],
        rules: {
            // the components are short and typed through their props; a jsdoc block on every export would only repeat them
            "jsdoc/require-jsdoc": "off",
            "jsdoc/require-param": "off",
        },
    },

    {
        // mocks and test helpers: inferred return types, async without await
        files: ["src/**/*.test.{ts,tsx}", "test/**/*.{ts,tsx}"],
        rules: {
            "@typescript-eslint/explicit-function-return-type": "off",
            "@typescript-eslint/require-await": "off",
        },
    },

    {
        // the automatic JSX runtime ("jsx": "react-jsx") needs no React in scope
        rules: {
            "react/react-in-jsx-scope": "off",
        },
    },

    {
        // drag and drop and menu positioning read refs while rendering; changing that changes when the UI updates
        files: [
            "src/ui/EntityTree.tsx",
            "src/ui/menus/GroupedMenu.tsx",
            "src/ui/nav/DragOverlay.tsx",
            "src/ui/services/ServicesEditor.tsx",
        ],
        rules: {
            "react-hooks/refs": "warn",
        },
    },

    {
        // these effects reset local state when a prop changes; replacing them changes the render order
        files: [
            "src/ui/devices/CameraEditor.tsx",
            "src/ui/newdevice/NewDeviceDialog.tsx",
            "src/ui/services/ServicePanel.tsx",
        ],
        rules: {
            "react-hooks/set-state-in-effect": "warn",
        },
    },
];
