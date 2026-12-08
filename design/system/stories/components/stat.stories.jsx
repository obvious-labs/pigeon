import { Stat } from '../../components/Stat';

export default {
  title: 'Components/Stat',
  tags: ['autodocs'],
  component: Stat,
  argTypes: {
    tone: { control: 'inline-radio', options: ['default', 'on-ink'] },
  },
};

export const OnInk = {
  name: 'On ink',
  render: () => (
    <div style={{ width: 270 }}>
      <Stat tone="on-ink" value="38" label="answered alone today" />
    </div>
  ),
};

export const Default = {
  name: 'Default',
  render: () => (
    <div style={{ width: 375 }}>
      <Stat value="5" label="seats in use" />
    </div>
  ),
};
