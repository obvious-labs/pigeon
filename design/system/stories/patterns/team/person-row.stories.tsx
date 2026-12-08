import { PersonRow } from '../../../patterns/team/person-row/PersonRow';
import { Avatar } from '../../../components/Avatar';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Team/Person row',
  component: PersonRow,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'One teammate on the team page.',
          '',
          '**Rules.** Initials avatar, name, role; their state in words.',
          '',
          '**Accessibility.** Read as "name, role, state".',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const Default = {
  name: 'A teammate row',
  render: () => (
    <div style={{ width: 560, background: 'var(--surface)' }}>
      <PersonRow
        avatar={
          <Avatar fill="#C9CFD9" ink="#15171C">
            WC
          </Avatar>
        }
        name="Wren Castellanos"
        role="Head of customers"
        email="wren.castellanos@birdseed.example"
      />
    </div>
  ),
  parameters: {
    design: { prototype: 'team.html#team', size: '560x76', viewport: 1440 },
  },
};
