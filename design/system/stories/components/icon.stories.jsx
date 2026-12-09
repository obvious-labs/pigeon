import { Icon } from '../../components/Icon';

export default {
  title: 'Components/Icon',
  tags: ['autodocs'],
  component: Icon,
  argTypes: {
    name: { control: 'inline-radio', options: ['close', 'chevron-down', 'menu', 'find'] },
    size: { control: 'inline-radio', options: [14, 16] },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'The stroke glyphs: close, chevron-down, menu bars, find.',
          '',
          '**Rules.** Icons are decorative; the control holding one names the action with its own aria-label. Never draw a glyph inline in app code — add it here.',
          '',
          '**Accessibility.** aria-hidden; color follows the holding control.',
        ].join('\n'),
      },
    },
  },
};

const swatch = { display: 'inline-flex', alignItems: 'center', gap: '16px', padding: '16px' };

export const AllGlyphs = {
  name: 'All glyphs at both sizes',
  render: () => (
    <div style={{ ...swatch, background: 'var(--surface)', color: 'var(--ink)' }}>
      <Icon name="close" />
      <Icon name="chevron-down" size={14} />
      <Icon name="menu" />
      <Icon name="find" size={14} />
    </div>
  ),
};

export const OnInk = {
  name: 'On ink, as the dock draws them',
  render: () => (
    <div style={{ ...swatch, background: 'var(--ink)', color: 'var(--ground)' }}>
      <Icon name="close" />
      <Icon name="menu" />
    </div>
  ),
};
