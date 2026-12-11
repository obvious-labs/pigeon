/**
 * The home page's Questions section (the owner's Dec 10 spec): what a buyer
 * or self-hoster asks before trusting an open-source support inbox. One
 * typed list is the single source: the page renders it, the FAQPage
 * structured data emits it, and the tests read it, so the three can never
 * disagree. Answers are one to three sentences, first person plural, plain
 * words, no em dashes, curly apostrophes (Q-10).
 *
 * Facts on this list are checked against the code, not vibes: the model
 * name comes from the gateway config (see gateway-model.ts), the storage
 * answer from src/db/schema, and the retention answer from the privacy
 * page. A question whose fact cannot be confirmed does not ship.
 */

import { modelDisplayName, hostedModelId } from '@/core/shared/gateway-model';

/** One question and its answer, grouped by topic for the page's rendering. */
export interface Question {
  /** The question, as the summary line of the disclosure. */
  question: string;
  /** The answer, one to three sentences. */
  answer: string;
}

export interface QuestionGroup {
  topic: string;
  questions: Question[];
}

/**
 * The AI group's model question, built from the gateway config so the answer
 * cannot drift from what the hosted deployment runs (R3): the page and the
 * structured data read the same resolved object.
 */
function modelQuestion(aiGatewayModel: string | undefined): Question {
  return {
    question: 'Which AI model does Ami use?',
    answer: `On Hosted, Ami runs on ${modelDisplayName(hostedModelId(aiGatewayModel))}, through the Vercel AI Gateway. Self-hosted, you choose the model.`,
  };
}

/**
 * The question groups in page order. The AI group's first question is a
 * placeholder replaced by buildQuestionGroups; the exported QUESTION_GROUPS
 * below resolves it with this deployment's own model.
 */
const GROUPS_WITH_MODEL_PLACEHOLDER: ReadonlyArray<QuestionGroup> = [
  {
    topic: 'What it is',
    questions: [
      {
        question: 'What is Pigeon?',
        answer:
          'A shared inbox for software teams. Email, Slack and chat arrive in one place, Ami sorts each message and drafts the reply, and everyone who reported a bug hears when the fix ships.',
      },
      {
        question: 'Does Pigeon replace my email?',
        answer:
          'No. Pigeon reads and replies from the support address you already have, through your Gmail account. It is not a mail server.',
      },
      {
        question: 'What can Ami do on its own?',
        answer:
          'Only what you allow. Each pigeonhole is set to Draft only, Ask first, or Send. Prices, contracts and legal questions always go to a person, and a refund over $200 always needs one.',
      },
    ],
  },
  {
    topic: 'Open source',
    questions: [
      {
        question: 'Is Pigeon fully open source? What is the license?',
        answer:
          'Yes. Pigeon is fully open source, not open core: all of it is in one public repository under the AGPL-3.0. There is no closed edition and no paid feature set.',
      },
      {
        question: 'What does the AGPL mean for me?',
        answer:
          'You can run, read and change Pigeon freely. If you change it and let other people use your version over a network, you must share your changes under the same license.',
      },
      {
        question: 'Can I self-host?',
        answer:
          'Yes. Deploy with Vercel gives you your own copy in a few minutes, on Vercel’s free plan, with your own database and your own AI key.',
      },
      {
        question: 'Who can contribute, and what are the rules?',
        answer:
          'Anyone. Open an issue first and sign off your commits. There is no contributor agreement to sign, and your contribution stays under the same license as everything else.',
      },
    ],
  },
  {
    topic: 'AI',
    questions: [
      modelQuestion(undefined),
      {
        question: 'Can I bring my own key or model?',
        answer:
          'Yes, on both Hosted and Self-hosted. Your provider bills you directly and we never mark it up.',
      },
      {
        question: 'What happens after 100 conversations in a month?',
        answer:
          'Messages still arrive and your team still answers them. Ami stops sorting and drafting until the month resets or you add your own key.',
      },
      {
        question: 'Is my data used to train models?',
        answer:
          'No. Message text is sent to the model only to sort and draft. It is never used to train models and never sold.',
      },
    ],
  },
  {
    topic: 'Data and storage',
    questions: [
      {
        question: 'What does Pigeon store, and where?',
        answer:
          'The text of your conversations, your team’s replies, and the access tokens of the services you connect. On Hosted it lives in our Postgres database. Self-hosted, it lives in yours.',
      },
      {
        question: 'How long do you keep it, and how do I delete it?',
        answer:
          'As long as your workspace is open. Delete the workspace and everything in it is erased within 30 days.',
      },
      {
        question: 'Is there a storage limit?',
        answer:
          'We store message text only, no attachments, and there is no fixed storage cap. Heavier needs are handled case by case through custom configurations.',
      },
    ],
  },
  {
    topic: 'The company',
    questions: [
      {
        question: 'Who builds Pigeon?',
        answer:
          'Pigeon is an autonomous product: AI agents write and ship the code, managed by Obvious, and people review what goes out.',
      },
      {
        question: 'How does Pigeon make money?',
        answer:
          'Hosted Pigeon is free up to 100 Ami conversations a month; past that, you add your own AI key. We make money on custom configurations, where our team is paid to set up, host, or extend Pigeon for a customer.',
      },
      {
        question: 'How do I report a bug or a security problem?',
        answer:
          'Bugs go to the repository’s issues. Security reports go to the address in SECURITY.md, never to a public issue.',
      },
    ],
  },
];

/**
 * The question groups with the AI group's model question resolved from the
 * deployment's gateway model, so the answer cannot drift from what actually
 * runs (R3). Only src/env.ts reads process.env; the site passes the parsed
 * value in.
 */
export function buildQuestionGroups(aiGatewayModel: string | undefined): QuestionGroup[] {
  return GROUPS_WITH_MODEL_PLACEHOLDER.map((group) =>
    group.topic === 'AI'
      ? { ...group, questions: [modelQuestion(aiGatewayModel), ...group.questions.slice(1)] }
      : group,
  );
}

/** The groups with this deployment's own model resolved. */
export const QUESTION_GROUPS: ReadonlyArray<QuestionGroup> = buildQuestionGroups(undefined);

/** Every question in page order, groups flattened. */
export const ALL_QUESTIONS: ReadonlyArray<Question> = QUESTION_GROUPS.flatMap(
  (group) => group.questions,
);
