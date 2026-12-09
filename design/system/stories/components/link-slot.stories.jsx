import { Link } from '../../components/Link';
import { SideItem } from '../../components/SideItem';
import { SlotLinkProvider } from '../../components/slot-link';
import '../../tokens.css';
import '../../link.css';
import '../../side-item.css';

/**
 * The link slot (OD10-07): without a provider, design-system links render
 * plain anchors — stories and previews stand alone. An app provides its
 * link component through SlotLinkProvider (Pigeon's src/ui injects
 * next/link); the second story fakes one to show the wiring.
 */

/* A stand-in for the app's provided link: the same anchor, marked so the
   rendered difference is visible in the story. */
function FakeLink(props) {
  return <a {...props} data-fake-router="true" />;
}

const meta = {
  title: 'Components/Link slot',
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Design-system links render through the slot: a plain anchor without a provider, the app-provided link component with one.',
      },
    },
  },
};

export default meta;

function SlotSample() {
  return (
    <div style={{ display: 'grid', gap: 12, padding: 16 }}>
      <Link href="/inbox/all">All conversations</Link>
      <SideItem href="/inbox/all" current>
        All conversations
      </SideItem>
    </div>
  );
}

export const PlainAnchors = {
  name: 'Without a provider (plain anchors)',
  render: () => <SlotSample />,
};

export const ProvidedLink = {
  name: 'With a provided link component',
  render: () => (
    <SlotLinkProvider link={FakeLink}>
      <SlotSample />
    </SlotLinkProvider>
  ),
};
