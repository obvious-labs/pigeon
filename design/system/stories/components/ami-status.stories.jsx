import { AmiStatus } from '../../components/AmiStatus';

export default {
  title: 'Components/AmiStatus',
  tags: ['autodocs'],
  component: AmiStatus,
  argTypes: {
    state: { control: 'inline-radio', options: ['working', 'paused'] },
  },
};

const sidebarBackground = {
  background: 'var(--ink)',
  width: '264px',
  padding: 'var(--space-2)',
  display: 'flex',
  flexDirection: 'column',
};

export const Working = {
  name: 'Working, in the sidebar',
  args: {
    state: 'working',
    title: 'Ami is working',
    detail: '38 answered alone today. 6 drafts wait for you.',
  },
  render: (args) => (
    <div style={sidebarBackground}>
      <AmiStatus {...args} />
    </div>
  ),
};

export const Paused = {
  name: 'Paused, with the resume action',
  args: {
    state: 'paused',
    title: 'Ami is paused',
    detail: 'Messages are still sorted, and nothing is drafted or sent.',
    resumeLabel: 'Resume Ami',
  },
  render: (args) => (
    <div style={sidebarBackground}>
      <AmiStatus {...args} />
    </div>
  ),
};
