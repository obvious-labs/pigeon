import { ErrorState } from '../../components/ErrorState';
import { GlobalErrorState } from '../../components/GlobalErrorState';
import { Button } from '../../components/Button';

const meta = {
  title: 'Components/ErrorState',
  tags: ['autodocs'],
  component: ErrorState,
  argTypes: {
    titleAs: { control: 'inline-radio', options: ['b', 'h1'] },
    role: { control: 'inline-radio', options: ['alert', 'status'] },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'The failure voice for a boundary or a page that did not come up.',
          '',
          '**Rules.** The wording pattern fills the slots: what happened, whether anything was lost, and the one thing to do. The copy is the caller\'s.',
          '',
          '**When to use something else.** For a failure beside a control, use the failure Notice. For a page-top failure with one action, use the failure Page banner.',
          '',
          '**Accessibility.** role="alert" by default, so a failure announces without moving focus. Its action is a real button in the tab order.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const AppError = {
  name: 'The whole app failed, with its action',
  render: () => (
    <ErrorState
      titleAs="h1"
      title="Something went wrong on our side"
      actions={<Button type="submit">Refresh</Button>}
    >
      Refresh to try again. Nothing you did was lost.
    </ErrorState>
  ),
  parameters: {
    design: { prototype: 'answer.html#app-error', size: '1064x217', viewport: 1440 },
  },
};

export const Boundary = {
  name: 'A pane failed, the page goes on',
  render: () => (
    <ErrorState title="This part didn't load" actions={<Button size="sm" tone="secondary">Try again</Button>}>
      The rest of the page still works. Nothing you wrote was lost.
    </ErrorState>
  ),
};

export const RootBoundary = {
  name: 'The root boundary, drawn without the app',
  render: () => (
    <GlobalErrorState
      title="Something went wrong on our side"
      line="Nothing you did was lost. Sign in to pick up where you left off."
      action={
        <a href="/sign-in">Go to sign in</a>
      }
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          'The CSS-only copy for the root boundary: GlobalErrorState with global-error.css, raw values, no tokens, no shell, no JS. Next\'s global-error renders this when everything it lives with has failed.',
      },
    },
  },
};
