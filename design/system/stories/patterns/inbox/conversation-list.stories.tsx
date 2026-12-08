import { ConversationList } from '../../../patterns/inbox/conversation-list/ConversationList';
import { ConversationRow } from '../../../patterns/inbox/conversation-row/ConversationRow';
import { EmptyState } from '../../../components/EmptyState';
import { Marker, type MarkerKind } from '../../../components/Marker';
import { Chip, type ChipTone } from '../../../components/Chip';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Inbox/Conversation list',
  component: ConversationList,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'The list column: title, filters, rows, show more.',
          '',
          '**Rules.** Filters in one row; rows truncate; Show more pages instead of scrolling forever.',
          '',
          '**Accessibility.** A labelled list; the count is in words; aria-current on the open row.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

// One marker color per pigeonhole everywhere it appears (STORYBOOK.md rule).
const MARKERS: Record<string, MarkerKind> = {
  'How-to': 'how-to',
  Billing: 'billing',
  'Feature request': 'feature-request',
  Bug: 'bug',
  Urgent: 'urgent',
  'Kind words': 'kind-words',
  'Needs a human': 'needs-a-human',
};

// Every row the prototype's #inbox queue draws, in its order.
const rows: Array<{
  hole: string;
  name: string;
  href: string;
  time: string;
  subject: string;
  snippet: string;
  chip: ChipTone;
  chipText: string;
  current?: boolean;
}> = [
  {
    hole: "How-to",
    name: "Oskar Oyelowo",
    href: "/inbox/how-to/cnv_1g7ll4cbk01ecgdl048z",
    time: "10:36 AM",
    subject: "How do I invite a teammate?",
    snippet: "Hi, how do I invite a teammate to our workspace?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  current: true,
  },
  {
    hole: "Billing",
    name: "Nell Abara",
    href: "/inbox/billing/cnv_2ryn6h73166u4giy2kpq",
    time: "10:31 AM",
    subject: "I was charged twice this month",
    snippet: "Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you",
    chip: "violet" as const,
    chipText: "Ami drafted",
  },
  {
    hole: "Feature request",
    name: "Cedric Quennell",
    href: "/inbox/feature-request/cnv_6aspgz7mr2pfz59cfqsi",
    time: "10:20 AM",
    subject: "Different rates for weekends",
    snippet: "We bill weekend work at a higher rate. Could the rate depend on the day?",
    chip: "solid" as const,
    chipText: "Needs you",
  },
  {
    hole: "How-to",
    name: "Bastien Gentile",
    href: "/inbox/how-to/cnv_11zn8m9cllih4wyuk5b6",
    time: "10:16 AM",
    subject: "Remove a client",
    snippet: "Thanks. One more thing: does this work for contractors too?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Naomi Quiroga",
    href: "/inbox/how-to/cnv_49g4wvm1fa6gegv0v7cn",
    time: "10:14 AM",
    subject: "Add a second admin",
    snippet: "Can another person manage billing for us?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Kind words",
    name: "Edda Bellweather",
    href: "/inbox/kind-words/cnv_1pxbn5bihqegjttntqui",
    time: "10:10 AM",
    subject: "Thanks to the whole team",
    snippet: "Thanks to the whole team for the new invoice layout, our clients love it.",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Needs a human",
    name: "Viktor Elmgren",
    href: "/inbox/needs-a-human/cnv_4otmmhvncycokvdppb7o",
    time: "10:05 AM",
    subject: "Changing our renewal terms",
    snippet: "Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether",
    chip: "solid" as const,
    chipText: "Needs you",
  },
  {
    hole: "Feature request",
    name: "Ines Grimaldi",
    href: "/inbox/feature-request/cnv_2p1zhxhhsmo2izyo3n8t",
    time: "10:05 AM",
    subject: "Link time entries to calendar events",
    snippet: "Can time entries be created from my calendar events?",
    chip: "solid" as const,
    chipText: "Needs you",
  },
  {
    hole: "How-to",
    name: "Chidi Kovalenko",
    href: "/inbox/how-to/cnv_ch0dpv8jmmwzdsjrm1q7",
    time: "10:02 AM",
    subject: "Reset my password",
    snippet: "I forgot my password, how do I reset it?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Billing",
    name: "Anders Koll",
    href: "/inbox/billing/cnv_4th03t9c4lpr1il0gkxe",
    time: "10:02 AM",
    subject: "Need an invoice with our VAT number",
    snippet: "Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show",
    chip: "violet" as const,
    chipText: "Ami drafted",
  },
  {
    hole: "Billing",
    name: "Hana Morikawa",
    href: "/inbox/billing/cnv_s933pl8amq3z08epwxig",
    time: "9:47 AM",
    subject: "Switching from monthly to annual",
    snippet: "We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?",
    chip: "solid" as const,
    chipText: "Needs you",
  },
  {
    hole: "Feature request",
    name: "Ines Okafor",
    href: "/inbox/feature-request/cnv_2ox7bnox7ux1e03jxdin",
    time: "9:40 AM",
    subject: "A budget alert on projects",
    snippet: "I'd love an alert when a project reaches 80 percent of its budget.",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Bug",
    name: "Lior Sefton",
    href: "/inbox/bug/cnv_4txchlwp4k61qe5ta86v",
    time: "9:40 AM",
    subject: "Logo paste ignored by the new editor",
    snippet: "Cannot paste a logo into an invoice note, the new editor ignores it.",
    chip: "violet" as const,
    chipText: "Ami drafted",
  },
  {
    hole: "How-to",
    name: "Asha Ibarra",
    href: "/inbox/how-to/cnv_3gb897whvqyukb77raxw",
    time: "9:36 AM",
    subject: "Pause the timer",
    snippet: "Is there a pause button on the timer?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Selma Valdez",
    href: "/inbox/how-to/cnv_1y2n6mrxu5rn4f8v80b6",
    time: "9:31 AM",
    subject: "Track time from my phone",
    snippet: "Thanks. One more thing: does this work for contractors too?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Urgent",
    name: "Chidi Nakagawa",
    href: "/inbox/urgent/cnv_1sh2dt9znq1l7fdrgndm",
    time: "9:33 AM",
    subject: "Timesheets vanished after the sync",
    snippet: "All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.",
    chip: "solid" as const,
    chipText: "Needs you",
  },
  {
    hole: "How-to",
    name: "Fabio Strand",
    href: "/inbox/how-to/cnv_3u5mmng0vb6rj6fdtv6w",
    time: "9:30 AM",
    subject: "Share a report with a client",
    snippet: "How do I share a report with a client?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Naomi Rowntree",
    href: "/inbox/how-to/cnv_3a6crkz3xmny3vpcyrih",
    time: "9:28 AM",
    subject: "Where are my exports?",
    snippet: "I pressed Export but I cannot find the file. Where do my exports go?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Needs a human",
    name: "Paola Benedetti",
    href: "/inbox/needs-a-human/cnv_32m1y4jnsv6ozit5d33b",
    time: "9:22 AM",
    subject: "Second time asking about data deletion",
    snippet: "This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.",
    chip: "solid" as const,
    chipText: "Needs you",
  },
  {
    hole: "Kind words",
    name: "Luz Yardley",
    href: "/inbox/kind-words/cnv_3lttqssonlu1dls1excf",
    time: "9:20 AM",
    subject: "Great support",
    snippet: "Just wanted to say your support has been wonderful.",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Billing",
    name: "Yusuf Rahal",
    href: "/inbox/billing/cnv_5se3hp3fuyl8afpb5m4b",
    time: "9:15 AM",
    subject: "Receipt went to the wrong email",
    snippet: "Our receipts still go to someone who left the company. Can you send them to our finance address instead?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Bug",
    name: "Zane Yamamoto",
    href: "/inbox/bug/cnv_69s0x6ebdp8y9ao7fnef",
    time: "9:05 AM",
    subject: "Image paste broken in the new editor",
    snippet: "Image paste is broken in the new invoice editor.",
    chip: "violet" as const,
    chipText: "Ami drafted",
  },
  {
    hole: "Feature request",
    name: "Alba Thackeray",
    href: "/inbox/feature-request/cnv_3in8mkq7i3rd0xw32hud",
    time: "8:55 AM",
    subject: "Zapier connection",
    snippet: "Do you have a Zapier connection?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Ilse Okafor",
    href: "/inbox/how-to/cnv_5ecirz8upiadtkmbaulp",
    time: "8:52 AM",
    subject: "Merge two projects",
    snippet: "We made two projects for the same client, can they be merged?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Anselm Radcliffe",
    href: "/inbox/how-to/cnv_3bs4pa0zfa2b9bq08xc5",
    time: "8:48 AM",
    subject: "Set an hourly rate per project",
    snippet: "Thanks. One more thing: does this work for contractors too?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Saoirse Okafor",
    href: "/inbox/how-to/cnv_2n1y83ehw6xstqvnww3u",
    time: "8:48 AM",
    subject: "Set a weekly hours reminder",
    snippet: "Thanks. One more thing: does this work for contractors too?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Vera Gentile",
    href: "/inbox/how-to/cnv_1x0vewis2rx1f1ryyrdj",
    time: "8:46 AM",
    subject: "Import entries from a spreadsheet",
    snippet: "Can I import time entries from a spreadsheet?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Kind words",
    name: "Agnes Okonkwo",
    href: "/inbox/kind-words/cnv_4fkthc6u8qtegvnu4pwg",
    time: "8:40 AM",
    subject: "Best timesheets I've used",
    snippet: "This is the best timesheet tool I've used in ten years of freelancing.",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Abel Tennant",
    href: "/inbox/how-to/cnv_hwpdhce7sx0igda9tvnl",
    time: "8:35 AM",
    subject: "Archive a finished project",
    snippet: "How do I archive a project that is finished?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Bug",
    name: "Perrin Novak",
    href: "/inbox/bug/cnv_gx05p7rjz3o6nqtgpzf1",
    time: "8:15 AM",
    subject: "Screenshot paste does nothing in invoices",
    snippet: "Pasting a screenshot into an invoice does nothing since the new editor.",
    chip: "violet" as const,
    chipText: "Ami drafted",
  },
  {
    hole: "Feature request",
    name: "Ravi Kasprzak",
    href: "/inbox/feature-request/cnv_352jfk1j5828ezxckjrw",
    time: "8:10 AM",
    subject: "Per-client reports",
    snippet: "Can you add a report that groups hours by client?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Urgent",
    name: "Clio Winslow",
    href: "/inbox/urgent/cnv_2ev2yimgugwwyxa94v7o",
    time: "8:12 AM",
    subject: "Whole team locked out",
    snippet: "Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.",
    chip: "solid" as const,
    chipText: "Needs you",
  },
  {
    hole: "Bug",
    name: "Zora Faulkner",
    href: "/inbox/bug/cnv_4d0z24vnho5bmgaechp3",
    time: "8:05 AM",
    subject: "Invoice PDF cuts off the last line",
    snippet: "The last line item is cut off in the PDF of our latest invoice.",
    chip: "solid" as const,
    chipText: "Needs you",
  },
  {
    hole: "Kind words",
    name: "Elodie Sandoval",
    href: "/inbox/kind-words/cnv_5zw7bv8yarr7hxsl7n15",
    time: "8:00 AM",
    subject: "Thank you for the quick answer",
    snippet: "Thank you for the quick answer yesterday, it fixed everything.",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Calla Rowntree",
    href: "/inbox/how-to/cnv_3g46loygos86nc9jeibc",
    time: "7:57 AM",
    subject: "Edit a time entry",
    snippet: "I logged hours on the wrong day, can I edit the entry?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Jarek Strand",
    href: "/inbox/how-to/cnv_kb7imjzkwy56wb5zxed7",
    time: "7:51 AM",
    subject: "Send an invoice to a client",
    snippet: "How do I send an invoice to one of my clients?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Feature request",
    name: "Cedric Yamamoto",
    href: "/inbox/feature-request/cnv_3ai2cwm7drcqkdb2rrc9",
    time: "7:30 AM",
    subject: "Recurring invoices",
    snippet: "Is there a way to set up an invoice that repeats every month?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Bug",
    name: "Eero Salazar",
    href: "/inbox/bug/cnv_t9l9p3626tg3uc8ubpmd",
    time: "7:20 AM",
    subject: "Can't paste images into invoices",
    snippet: "Can't paste images into invoices",
    chip: "violet" as const,
    chipText: "Ami drafted",
  },
  {
    hole: "Kind words",
    name: "Hallie Grimaldi",
    href: "/inbox/kind-words/cnv_13nydcp370s98wf82vo1",
    time: "7:15 AM",
    subject: "You saved my launch",
    snippet: "You saved my launch. The invoice fix came exactly when we needed it, thank you!",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Yara Rowntree",
    href: "/inbox/how-to/cnv_58wfkivug4c0vi8ez9wa",
    time: "7:03 AM",
    subject: "Download all my invoices",
    snippet: "How can I download every invoice from this year?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Feature request",
    name: "Bastien Fenwick",
    href: "/inbox/feature-request/cnv_w5jzopqr4xldh724pgju",
    time: "6:50 AM",
    subject: "Invoice reminders by text message",
    snippet: "Could invoices send a reminder by text message as well as email?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Emre Dunmore",
    href: "/inbox/how-to/cnv_qxec3onxtuf19whacrfz",
    time: "6:33 AM",
    subject: "Rename a project",
    snippet: "Thanks. One more thing: does this work for contractors too?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Pablo Kettering",
    href: "/inbox/how-to/cnv_63u666b0f5d5sjus8t1d",
    time: "6:19 AM",
    subject: "Change the invoice currency",
    snippet: "Can invoices be in euros instead of dollars?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Otti Tennant",
    href: "/inbox/how-to/cnv_658rq8kyz3zl61fgre8y",
    time: "6:13 AM",
    subject: "Add a tax rate to invoices",
    snippet: "Where can I add tax to my invoices?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Feature request",
    name: "Linnea Ibarra",
    href: "/inbox/feature-request/cnv_13q07u5kchqanclz31df",
    time: "6:05 AM",
    subject: "Do you integrate with Jira?",
    snippet: "Do you integrate with Jira? We track all our work there.",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "How-to",
    name: "Bryn Yardley",
    href: "/inbox/how-to/cnv_rxi3u06mrvgkb6z82evw",
    time: "5:58 AM",
    subject: "Change my email",
    snippet: "How do I change the email address on my account?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Billing",
    name: "Camille Duret",
    href: "/inbox/billing/cnv_456k6ix83a2pm4pqfpkz",
    time: "Yesterday",
    subject: "Do you offer a nonprofit discount?",
    snippet: "We are a small nonprofit and wondered whether there is a discount for organizations like ours.",
    chip: "solid" as const,
    chipText: "Needs you",
  },
  {
    hole: "Feature request",
    name: "Cosima Grimaldi",
    href: "/inbox/feature-request/cnv_5fuezaov5zrwegvnjm88",
    time: "Yesterday",
    subject: "Team timesheet approvals",
    snippet: "Could a manager approve timesheets before they go on an invoice?",
    chip: "green" as const,
    chipText: "Sent by Ami",
  },
  {
    hole: "Bug",
    name: "Sunniva Abernathy",
    href: "/inbox/bug/cnv_1vqbciwn22tg9h1tkr4q",
    time: "Yesterday",
    subject: "Timer keeps running after I stop it",
    snippet: "I pressed stop on the timer and it kept counting for another hour.",
    chip: "solid" as const,
    chipText: "Needs you",
  },
  {
    hole: "Needs a human",
    name: "Emeka Nwosu",
    href: "/inbox/needs-a-human/cnv_24of0969tl8001j0p1h2",
    time: "Yesterday",
    subject: "Can you fill in our security questionnaire?",
    snippet: "Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?",
    chip: "solid" as const,
    chipText: "Needs you",
  },
];

const showFilters = [
  { label: 'All', pressed: true },
  { label: 'Needs you' },
  { label: 'Ami handled' },
  { label: 'Snoozed' },
  { label: 'Done' },
];

function Queue() {
  return (
    <ConversationList
      title="Inbox"
      count="61 open"
      filters={showFilters}
      onShowMore={() => {}}
      rows={
        <>
          {rows.map((row) => (
            <ConversationRow
              key={row.href}
              href={row.href}
              label={`${row.name} in ${row.hole}. ${row.subject}. ${row.chipText}. ${row.time}.`}
              name={row.name}
              marker={<Marker kind={MARKERS[row.hole]} />}
              time={row.time}
              subject={row.subject}
              snippet={row.snippet}
              chip={<Chip tone={row.chip}>{row.chipText}</Chip>}
              current={row.current}
            />
          ))}
        </>
      }
    />
  );
}

export const Filled = {
  name: 'Filled',
  render: () => (
    <div style={{ width: 321 }}>
      <Queue />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox', size: '321x1000', viewport: 1440 },
  },
};

export const Empty = {
  name: 'Empty',
  render: () => (
    <div style={{ width: 321 }}>
      <ConversationList
        title="Kind words"
        count="5 open"
        filters={[
          { label: 'All' },
          { label: 'Needs you', pressed: true },
          { label: 'Ami handled' },
          { label: 'Snoozed' },
          { label: 'Done' },
        ]}
        empty={
          <EmptyState role="status" title="Nothing needs you here">
            Ami answered all 5 in Kind words. New ones show up here when a person
            is needed.
          </EmptyState>
        }
        rows={null}
      />
    </div>
  ),
  parameters: {
    design: {
      prototype: 'answer.html#inbox-empty-queue',
      size: '321x1000',
      viewport: 1440,
    },
  },
};

export const Phone = {
  name: 'Phone list',
  render: () => (
    <div style={{ width: 390 }}>
      <Queue />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox-phone', size: '390x6418', viewport: 390 },
    viewport: { defaultViewport: 'ds390' },
  },
};
