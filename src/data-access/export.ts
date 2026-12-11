/**
 * The workspace export's data access (issue #332): the one read that gathers
 * a workspace's conversations (every message in each), its people with their
 * roles, and its settings, as a plain object the edges serialize. Every
 * query is scoped to the organization; nothing else arrives in the file.
 */
import { asc, eq } from 'drizzle-orm';

import {
  conversation,
  customer,
  houseRule,
  member,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';
import type { AnyDb } from './types';

/** One person of the workspace, as the export carries them. */
interface ExportedPerson {
  name: string;
  email: string;
  role: string;
  jobTitle: string | null;
  joinedAt: string;
}

/** One message of one conversation, as the export carries it. */
interface ExportedMessage {
  direction: string;
  channel: string;
  body: string;
  sentByType: string | null;
  createdAt: string;
}

/** One conversation with every message in it, oldest first. */
interface ExportedConversation {
  id: string;
  subject: string;
  status: string;
  pigeonhole: string;
  customer: { name: string; company: string | null; email: string | null };
  messages: ExportedMessage[];
  createdAt: string;
  lastMessageAt: string;
}

/** The workspace's settings, as the export carries them. */
interface ExportedSettings {
  name: string;
  slug: string;
  supportAddress: string | null;
  amiReading: string;
  pigeonholes: { name: string; description: string; autonomy: string }[];
  houseRules: { text: string; createdAt: string }[];
  createdAt: string;
}

export interface WorkspaceExport {
  /** The moment the export was built, ISO 8601 in UTC. */
  exportedAt: string;
  workspace: ExportedSettings;
  people: ExportedPerson[];
  conversations: ExportedConversation[];
}

/** The requesting owner's name and email, for the emailed link path. */
export async function getExportRequester(
  db: AnyDb,
  userId: string,
): Promise<{ name: string; email: string } | undefined> {
  const rows = await db
    .select({ name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return rows[0];
}

/** The export the workspace can hand its owner: everything, org-scoped. */
export async function buildWorkspaceExport(
  db: AnyDb,
  organizationId: string,
): Promise<WorkspaceExport> {
  const orgRows = await db
    .select({
      name: organization.name,
      slug: organization.slug,
      supportAddress: organization.supportAddress,
      amiReading: organization.amiReading,
      createdAt: organization.createdAt,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  const org = orgRows[0];
  if (!org) {
    throw new Error(`no organization ${organizationId}`);
  }

  const peopleRows = await db
    .select({
      name: user.name,
      email: user.email,
      role: member.role,
      jobTitle: member.jobTitle,
      createdAt: member.createdAt,
    })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(member.organizationId, organizationId))
    .orderBy(asc(member.createdAt));

  const holes = await db
    .select({
      name: pigeonhole.name,
      description: pigeonhole.description,
      autonomy: pigeonhole.autonomy,
    })
    .from(pigeonhole)
    .where(eq(pigeonhole.organizationId, organizationId))
    .orderBy(asc(pigeonhole.sortOrder));

  const rules = await db
    .select({ text: houseRule.text, createdAt: houseRule.createdAt })
    .from(houseRule)
    .where(eq(houseRule.organizationId, organizationId))
    .orderBy(asc(houseRule.createdAt));

  const conversationRows = await db
    .select({
      id: conversation.id,
      subject: conversation.subject,
      status: conversation.status,
      pigeonhole: pigeonhole.name,
      customerName: customer.name,
      customerCompany: customer.company,
      customerEmail: customer.email,
      createdAt: conversation.createdAt,
      lastMessageAt: conversation.lastMessageAt,
    })
    .from(conversation)
    .innerJoin(pigeonhole, eq(conversation.pigeonholeId, pigeonhole.id))
    .innerJoin(customer, eq(conversation.customerId, customer.id))
    .where(eq(conversation.organizationId, organizationId))
    .orderBy(asc(conversation.createdAt));

  // One org-scoped message read, grouped here: the messages table carries
  // the organization id, so the export needs no per-conversation query.
  const messageRows = await db
    .select({
      conversationId: message.conversationId,
      direction: message.direction,
      channel: message.channel,
      body: message.body,
      sentByType: message.sentByType,
      createdAt: message.createdAt,
    })
    .from(message)
    .where(eq(message.organizationId, organizationId))
    .orderBy(asc(message.conversationId), asc(message.createdAt));
  const messagesByConversation = new Map<string, ExportedMessage[]>();
  for (const row of messageRows) {
    let group = messagesByConversation.get(row.conversationId);
    if (!group) {
      group = [];
      messagesByConversation.set(row.conversationId, group);
    }
    group.push({
      direction: row.direction,
      channel: row.channel,
      body: row.body,
      sentByType: row.sentByType,
      createdAt: row.createdAt.toISOString(),
    });
  }

  const conversations: ExportedConversation[] = conversationRows.map((row) => ({
    id: row.id,
    subject: row.subject,
    status: row.status,
    pigeonhole: row.pigeonhole,
    customer: {
      name: row.customerName,
      company: row.customerCompany,
      email: row.customerEmail,
    },
    messages: messagesByConversation.get(row.id) ?? [],
    createdAt: row.createdAt.toISOString(),
    lastMessageAt: row.lastMessageAt.toISOString(),
  }));

  return {
    exportedAt: new Date().toISOString(),
    workspace: {
      name: org.name,
      slug: org.slug,
      supportAddress: org.supportAddress,
      amiReading: org.amiReading,
      pigeonholes: holes,
      houseRules: rules.map((r) => ({
        text: r.text,
        createdAt: r.createdAt.toISOString(),
      })),
      createdAt: org.createdAt.toISOString(),
    },
    people: peopleRows.map((p) => ({
      name: p.name,
      email: p.email,
      role: p.role,
      jobTitle: p.jobTitle,
      joinedAt: p.createdAt.toISOString(),
    })),
    conversations,
  };
}
