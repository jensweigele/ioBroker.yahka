import config, { reactConfig } from '@iobroker/eslint-config';

export default [
    {
        ignores: [
            '**/node_modules/**',
            '.dev-server/**',
            'admin/**',
            'build/**',
            'src-admin/build/**',
            'tmp/**',
        ],
    },
    ...config,
    ...reactConfig.map(entry => ({ ...entry, files: ['src-admin/**/*.tsx'] })),
];