import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentType, ReactNode } from 'react';

import { Link } from '../../components/Link';
import { SideItem } from '../../components/SideItem';
import { SlotLinkProvider, type SlotLinkProps } from '../../components/slot-link';
import '../../tokens.css';
import '../../link.css';
import '../../side-item.css';

/**
 * The link slot (OD10-07): without a provider, design-system links render
 * plain anchors (stories and previews). An app provides its link component
 * through SlotLinkProvider — the stories fake one that records navigation.
 */
function FakeLink({ children, ...rest }: SlotLinkProps & { children?: ReactNode }) {
  return (
    <a {...rest} data-fake-router="true">
      {children}
    </a>
  );
}

const meta: Meta<{ link: ComponentType<SlotLinkProps> }> = {
  title: 'Components/Link slot',
  args: { link: undefined },
  render: ({ link }) => (
    <SlotLinkProvider link={link}>
      <div style={{ display: 'grid', gap: 12, padding: 16 }}>
        <Link href="/inbox/all">All conversations</Link>
        <SideItem href="/inbox/all" current>
          All conversations
        </SideItem>
      </div>
    </SlotLinkProvider>
  ),
};

export default meta;

export const PlainAnchors: StoryObj = {
  args: { link: undefined },
  name: 'Without a provider (plain anchors)',
};

export const ProvidedLink: StoryObj<{ link: ComponentType<SlotLinkProps> }> = {
  args: { link: FakeLink },
  name: 'With a provided link component',
};
