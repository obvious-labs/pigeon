import { useState } from 'react';
import { Textarea } from '../../components/Textarea';

export default {
  title: 'Components/Textarea',
  tags: ['autodocs'],
  component: Textarea,
  argTypes: {
    rows: { control: { type: 'number', min: 2, max: 12 } },
    maxLength: { control: { type: 'number', min: 0, max: 500 } },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'The multiline field. With maxLength it carries its own "N of M" character counter (the prototypes\' house-rules counter).',
          '',
          '**Rules.** Never hand-roll a counter beside a textarea — pass maxLength. Errors go through aria-invalid and the 2.5px border, as the Field pattern draws them.',
          '',
          '**Accessibility.** The counter line is announced with the field via aria-describedby.',
        ].join('\n'),
      },
    },
  },
};

export const WithCounter = {
  name: 'With the character counter',
  args: { rows: 3, maxLength: 200, placeholder: 'What lands here, and what Ami should do with it' },
};

export const WithoutCounter = {
  name: 'Without a counter',
  args: { rows: 4, placeholder: 'Write a reply' },
};

export const Typed = {
  name: 'Typed past half the limit',
  render: () => {
    const [value, setValue] = useState('Hi Nell, you are right, and I am sorry about the double charge.');
    return <Textarea rows={3} maxLength={200} value={value} onChange={(event) => setValue(event.target.value)} />;
  },
};
