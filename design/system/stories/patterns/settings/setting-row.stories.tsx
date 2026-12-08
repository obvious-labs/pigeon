import { SettingRow } from '../../../patterns/settings/setting-row/SettingRow';
import { Button } from '../../../components/Button';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Settings/Setting row',
  component: SettingRow,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'One labelled setting with its control, on Ami and settings pages.',
          '',
          '**Rules.** The label names the setting; the control sits right or below; a sublabel explains in one line.',
          '',
          '**Accessibility.** The row text labels the control.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const Autonomy = {
  name: 'Autonomy pills for one pigeonhole',
  render: () => (
    <div style={{ width: 400 }}>
      <SettingRow label="Bug" groupLabel="Autonomy for Bug">
        <Button tone="secondary" size="sm" pressed={false}>
          Draft
        </Button>
        <Button tone="secondary" size="sm" pressed>
          Ask first
        </Button>
        <Button tone="secondary" size="sm" pressed={false}>
          Send
        </Button>
      </SettingRow>
    </div>
  ),
  parameters: {
    design: { prototype: 'tune.html#ami', size: '400x65', viewport: 1440 },
  },
};
