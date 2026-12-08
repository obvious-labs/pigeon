/**
 * Renders a React Email template to the html and text pair the adapter
 * sends. The single place src/emails meets the adapter: callers hand it a
 * template element, never call Resend or the renderer themselves.
 */
import { render } from '@react-email/render';
import type { ReactElement } from 'react';

export interface RenderedEmail {
  html: string;
  text: string;
}

export async function renderEmail(template: ReactElement): Promise<RenderedEmail> {
  const html = await render(template, { plainText: false });
  const text = await render(template, { plainText: true });
  return { html, text };
}
