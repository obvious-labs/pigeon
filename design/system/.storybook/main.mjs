import { defineMain } from '@storybook/react-vite/node';

export default defineMain({
  framework: { name: '@storybook/react-vite', options: {} },
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  // Filesystem glob, by design: pattern and layout workers add story files
  // without touching this config.
  stories: ['../stories/**/*.stories.@(js|jsx|ts|tsx|mjs)'],
  staticDirs: [{ from: '../reference/patterns', to: '/design-reference' }],
  // esbuild applies tsconfig's jsx: react-jsx only to .ts/.tsx, so story
  // files (.stories.jsx) would compile to classic React.createElement and
  // throw "React is not defined" at render. Force the automatic runtime.
  async viteFinal(config) {
    config.esbuild = { ...config.esbuild, jsx: 'automatic' };
    return config;
  },
});
