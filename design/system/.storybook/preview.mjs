import { definePreview } from '@storybook/react-vite/node'

export default definePreview({
  parameters: {
    options: {
      storySort: {
        order: ['Foundations', 'Components', 'Patterns', 'Layouts', 'Screens', 'Reference'],
      },
    },
    viewport: {
      viewports: {
        ds390: { name: 'ds390', styles: { width: '390px', height: '844px' } },
      },
    },
  },
})
