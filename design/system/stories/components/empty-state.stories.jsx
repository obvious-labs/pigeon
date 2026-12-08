import { EmptyState } from '../../components/EmptyState';
// The not-found action is an anchor styled as a button, as the prototype draws
// it; importing Button here loads the .pg-btn styles the anchor needs.
import '../../components/Button';

export default {
  title: 'Components/EmptyState',
  tags: ['autodocs'],
  component: EmptyState,
  argTypes: {
    titleAs: { control: 'inline-radio', options: ['b', 'h1'] },
  },
};

export const QueueEmpty = {
  name: 'The queue is empty',
  render: () => (
    <EmptyState role="status" title="Nothing needs you here">
      Ami answered all 5 in Kind words. New ones show up here when a person is needed.
    </EmptyState>
  ),
};

export const NotFound = {
  name: 'A page that is not here',
  render: () => (
    <EmptyState
      titleAs="h1"
      title="That page isn't here"
      actions={
        <a className="pg-btn" href="/inbox/all">
          Back to the inbox
        </a>
      }
    >
      The link may be old, or the page was moved.
    </EmptyState>
  ),
};
