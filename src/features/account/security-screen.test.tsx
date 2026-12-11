/**
 * The sign-in and sessions screen (issue #330), states pinned word for
 * word (the safeguard's Q-5/Q-10 rule for exact words):
 *
 *  1. factor off — the "Turn on" card, no code field;
 *  2. the enrollment panel — the QR, the setup key for hand entry, the
 *     backup codes shown once, the confirming code field;
 *  3. factor on — the armed copy, the current-code field, "Turn off";
 *  4. the sessions rows — device hints, the "This device" badge, and an
 *     "End session" action per row that never draws on the current one.
 *
 * Rendered server-side (react-dom/server) like the other UI tests: it
 * pins structure and words, which is what drifted. The refused-start
 * regression clicks, so the file runs under happy-dom.
 */
// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

// The screen reaches for the router after each action; the tests read
// markup only.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

import { SecurityScreen, TotpEnrollmentPanel } from './SecurityScreen';

const noopAction = async () => ({ ok: true as const, data: null });

const baseActions = {
  startEnrollment: async () => ({
    ok: true as const,
    data: {
      totpUri: 'otpauth://totp/Pigeon:me@example.com?secret=ABC234567',
      qrDataUrl: 'data:image/png;base64,stub',
      backupCodes: ['bird-1234', 'seed-5678'],
    },
  }),
  confirmEnrollment: noopAction,
  disableTwoFactor: noopAction,
  revokeSession: noopAction,
};

const sessions = [
  {
    id: 'session-current',
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    ipAddress: '203.0.113.7',
    startedAt: '2026-12-11T07:20:00.000Z',
  },
  {
    id: 'session-other',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Gecko Firefox/127.0',
    ipAddress: '198.51.100.4',
    startedAt: '2026-12-10T21:02:00.000Z',
  },
  {
    id: 'session-unknown',
    userAgent: null,
    ipAddress: null,
    startedAt: '2026-12-09T09:00:00.000Z',
  },
];

function screen(
  twoFactorEnabled: boolean,
  props: Partial<Parameters<typeof SecurityScreen>[0]> = {},
) {
  return renderToStaticMarkup(
    <SecurityScreen
      timeZone="UTC"
      twoFactorEnabled={twoFactorEnabled}
      currentSessionId="session-current"
      sessions={sessions}
      startEnrollment={props.startEnrollment ?? baseActions.startEnrollment}
      confirmEnrollment={props.confirmEnrollment ?? baseActions.confirmEnrollment}
      disableTwoFactor={props.disableTwoFactor ?? baseActions.disableTwoFactor}
      revokeSession={props.revokeSession ?? baseActions.revokeSession}
    />,
  );
}

describe('the sign-in and sessions screen (issue #330)', () => {
  it('presents the factor-off card with its honest copy and a Turn on button', () => {
    const html = screen(false);
    expect(html).toContain('Sign-in and sessions');
    expect(html).toContain('Two-step verification');
    expect(html).toContain('Off. Turn it on and signing in asks for a code from');
    expect(html).toContain('Turn on');
    expect(html).not.toContain('Current authenticator code');
  });

  it('presents the armed card with its re-auth field and a Turn off button', () => {
    const html = screen(true);
    expect(html).toContain('On. Signing in asks for a code from your authenticator app');
    expect(html).toContain('Current authenticator code');
    expect(html).toContain('Turn off');
    expect(html).not.toContain('Turn on');
  });

  it('presents the enrollment panel: the QR, the setup key, the backup codes shown once', () => {
    const html = renderToStaticMarkup(
      <TotpEnrollmentPanel
        enrollment={{
          totpUri: 'otpauth://totp/Pigeon:me@example.com?secret=ABC234567',
          qrDataUrl: 'data:image/png;base64,stub',
          backupCodes: ['bird-1234', 'seed-5678'],
        }}
        code=""
        codeId="security-totp-code"
        codeError={null}
        working={false}
        onCodeChange={() => {}}
        onCancel={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(html).toContain('Scan this code with your authenticator app');
    expect(html).toContain('QR code for your authenticator app');
    expect(html).toContain('ABC234567');
    expect(html).toContain('They are shown only this once.');
    expect(html).toContain('bird-1234');
    expect(html).toContain('Code from your authenticator app');
    expect(html).toContain('Finish');
  });

  it('shows the device hint each session names', () => {
    const html = screen(false);
    expect(html).toContain('Chrome on Mac');
    expect(html).toContain('Firefox on Windows');
    expect(html).toContain('Unknown browser on Unknown system');
  });

  it('marks the current session and offers End session only on the others', () => {
    const html = screen(false);
    expect(html).toContain('This device');
    // Two "End session" buttons: the current row has none.
    expect(html.match(/End session/g) ?? []).toHaveLength(2);
    // The unknown address stays honest.
    expect(html).toContain('Unknown address');
    expect(html).toContain('198.51.100.4');
  });

  it('draws the session clocks in the viewer zone the page names (TZ-1)', () => {
    // The same instant, two zones: the screen draws what its `timeZone`
    // names, so the server render and the log's clocks agree.
    const utc = renderToStaticMarkup(
      <SecurityScreen
        timeZone="UTC"
        twoFactorEnabled={false}
        currentSessionId="none"
        sessions={sessions}
        startEnrollment={baseActions.startEnrollment}
        confirmEnrollment={noopAction}
        disableTwoFactor={noopAction}
        revokeSession={noopAction}
      />,
    );
    expect(utc).toContain('started 2026-12-11 07:20 UTC');
    const shifted = renderToStaticMarkup(
      <SecurityScreen
        timeZone="America/New_York"
        twoFactorEnabled={false}
        currentSessionId="none"
        sessions={sessions}
        startEnrollment={baseActions.startEnrollment}
        confirmEnrollment={noopAction}
        disableTwoFactor={noopAction}
        revokeSession={noopAction}
      />,
    );
    expect(shifted).toContain('started 2026-12-11 02:20 America/New_York');
  });

  it('carries the security log link only when the page hands one over', () => {
    const owner = renderToStaticMarkup(
      <SecurityScreen
        timeZone="UTC"
        twoFactorEnabled={false}
        currentSessionId="none"
        sessions={[]}
        securityLogHref="/settings/security-log"
        startEnrollment={baseActions.startEnrollment}
        confirmEnrollment={noopAction}
        disableTwoFactor={noopAction}
        revokeSession={noopAction}
      />,
    );
    expect(owner).toContain('View the security log');
    const member = renderToStaticMarkup(
      <SecurityScreen
        timeZone="UTC"
        twoFactorEnabled={false}
        currentSessionId="none"
        sessions={[]}
        startEnrollment={baseActions.startEnrollment}
        confirmEnrollment={noopAction}
        disableTwoFactor={noopAction}
        revokeSession={noopAction}
      />,
    );
    expect(member).not.toContain('View the security log');
  });

  it('says what ending a session does, and never oversells it', () => {
    const html = screen(false);
    expect(html).toContain('Places you are signed in.');
    expect(html).toContain('signs that browser out the next time it does anything');
  });

  it('shows a refused start as an alert line in the off state (the F1 drift)', async () => {
    // The regression: the off state had no error surface at all, so a
    // failed enrollment start looked like a dead button. The refusal must
    // render, announced.
    const { createRoot } = await import('react-dom/client');
    const { act } = await import('react-dom/test-utils');
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
      act(() => {
        root.render(
          <SecurityScreen
            timeZone="UTC"
            twoFactorEnabled={false}
            currentSessionId="session-current"
            sessions={[]}
            startEnrollment={async () => ({
              ok: false,
              error: 'Pigeon could not start two-step verification. Try again.',
            })}
            confirmEnrollment={noopAction}
            disableTwoFactor={noopAction}
            revokeSession={noopAction}
          />,
        );
      });
      const turnOn = [...host.querySelectorAll('button')].find(
        (button) => button.textContent === 'Turn on',
      );
      expect(turnOn).toBeDefined();
      await act(async () => {
        turnOn!.click();
      });
      const alert = host.querySelector('[role="alert"]');
      expect(alert?.textContent).toBe('Pigeon could not start two-step verification. Try again.');
    } finally {
      await act(async () => {
        root.unmount();
      });
      host.remove();
    }
  });
});
