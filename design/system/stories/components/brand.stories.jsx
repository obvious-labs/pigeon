import { Brand } from '../../components/Brand';

export default {
  title: 'Components/Brand',
  tags: ['autodocs'],
  component: Brand,
  argTypes: {
    surface: { control: 'inline-radio', options: ['on-ink', 'on-paper'] },
  },
};

const onInkBackground = {
  background: 'var(--ink)',
  padding: '16px',
  display: 'inline-flex',
};

const onPaperBackground = {
  background: 'var(--paper)',
  padding: '16px',
  display: 'inline-flex',
};

export const OnInk = {
  name: 'On ink, in the sidebar',
  args: { surface: 'on-ink', href: '/inbox/all' },
  render: (args) => (
    <div style={onInkBackground}>
      <Brand {...args} />
    </div>
  ),
};

export const OnPaper = {
  name: 'On paper, on the public site',
  args: { surface: 'on-paper', href: '#top' },
  render: (args) => (
    <div style={onPaperBackground}>
      <Brand {...args} />
    </div>
  ),
};
