import { Select } from '../../components/Select';

export default {
  title: 'Components/Select',
  tags: ['autodocs'],
  component: Select,
};

export const Default = {
  name: 'Choosing the pigeonhole owner',
  render: () => (
    <Select
      id="pigeonhole-settings-goes-to"
      aria-describedby="pigeonhole-settings-goes-to-guide"
      defaultValue="mbr_5rwcp08ltddxbdrrh6ce"
    >
      <option value="mbr_5rwcp08ltddxbdrrh6ce">Wren</option>
      <option value="mbr_3d02ylr7fep1tvjo2ijc">Marisol</option>
      <option value="mbr_6a2zi9mcggy7j5hr9ngj">Ingrid</option>
      <option value="mbr_9k26eo348mq643dm6kc9">Kwame</option>
      <option value="mbr_461aaehqjrzuvb4jj4ip">Teo</option>
      <option value="ami">Ami</option>
      <option value="everyone">Everyone</option>
      <option value="nobody">Nobody</option>
    </Select>
  ),
};
