import { Tile } from '../../components/Tile';
import gmail from '../../assets/connector-gmail.jpg';
import stripe from '../../assets/connector-stripe.jpg';

export default {
  title: 'Components/Tile',
  tags: ['autodocs'],
  component: Tile,
};

export const Default = {
  name: 'A connected connector',
  render: () => (
    <Tile
      name="Gmail"
      icon={<img className="pg-tile-icon" src={gmail} alt="" width="44" height="44" />}
    />
  ),
};

export const Onboarding = {
  name: 'Choosing connectors in onboarding',
  render: () => (
    <Tile
      name="Stripe"
      line="Charges and plans, for billing answers."
      icon={
        <img className="pg-tile-icon pg-tile-icon--36" src={stripe} alt="" width="36" height="36" />
      }
    />
  ),
};
