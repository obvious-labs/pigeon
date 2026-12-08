import { Segmented } from '../../components/Segmented';

export default {
  title: 'Components/Segmented',
  tags: ['autodocs'],
  component: Segmented,
};

export const Default = {
  name: 'Choosing how to connect',
  render: () => (
    <Segmented label="How to connect Stripe" options={['Paste a key', 'Connect with Stripe']} selected={0} />
  ),
};
