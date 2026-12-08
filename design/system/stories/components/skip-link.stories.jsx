import { SkipLink } from '../../components/SkipLink';

export default {
  title: 'Components/SkipLink',
  tags: ['autodocs'],
  component: SkipLink,
};

export const Focused = {
  name: 'On keyboard focus',
  render: () => (
    <div style={{ minHeight: 160, position: 'relative' }}>
      <SkipLink />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const skip = canvasElement.querySelector('.pg-skip');
    if (!skip) throw new Error('SkipLink did not render a .pg-skip anchor');
    skip.focus();
    // The prototype reveals the link by removing its off-screen transform.
    if (getComputedStyle(skip).transform === 'none' === false) {
      throw new Error('SkipLink did not become visible on focus');
    }
  },
};

export const FocusedAtRest = {
  name: 'At rest',
  render: () => (
    <div style={{ minHeight: 160, position: 'relative' }}>
      <SkipLink />
    </div>
  ),
};
