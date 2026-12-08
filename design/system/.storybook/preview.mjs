import '../tokens.css'
import '../fonts.css'

export default {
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
}
