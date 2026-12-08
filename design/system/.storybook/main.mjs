import { defineMain } from '@storybook/react-vite/node'

export default defineMain({
  framework: { name: '@storybook/react-vite', options: {} },
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  // Filesystem glob, by design: pattern and layout workers add story files
  // without touching this config.
  stories: ['../stories/**/*.stories.@(js|jsx|ts|tsx|mjs)'],
  staticDirs: [{ from: '../reference/patterns', to: '/design-reference' }],
})
