import { describe, expect, it } from 'vitest';

import { deviceHint, deviceHintSentence } from './device-hint';

describe('the device hint (issue #330)', () => {
  it('names the browser and system from a real user agent', () => {
    expect(
      deviceHint(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      ),
    ).toEqual({ browser: 'Chrome', os: 'Mac' });
    expect(
      deviceHint(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
      ),
    ).toEqual({ browser: 'Edge', os: 'Windows' });
    expect(
      deviceHint(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      ),
    ).toEqual({ browser: 'Safari', os: 'iPhone' });
    expect(
      deviceHint('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Gecko Firefox/127.0'),
    ).toEqual({ browser: 'Firefox', os: 'Linux' });
  });

  it('checks the more specific agent first: Chrome announces Safari too', () => {
    expect(
      deviceHint(
        'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      ).browser,
    ).toBe('Chrome');
  });

  it('stays honest about an absent or unparseable agent', () => {
    expect(deviceHint(null)).toEqual({ browser: 'Unknown browser', os: 'Unknown system' });
    expect(deviceHint('')).toEqual({ browser: 'Unknown browser', os: 'Unknown system' });
    expect(deviceHint('some unknown crawler/1.0')).toEqual({
      browser: 'Unknown browser',
      os: 'Unknown system',
    });
  });

  it('reads as one sentence the row shows', () => {
    expect(deviceHintSentence({ browser: 'Chrome', os: 'Mac' })).toBe('Chrome on Mac');
  });
});
