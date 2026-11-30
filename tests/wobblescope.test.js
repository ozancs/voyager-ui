import { describe, it, expect } from 'vitest';
import { wobbleCandidates } from '../src/wobblescope.js';

const loc = (href) => {
  const u = new URL(href);
  return { protocol: u.protocol, origin: u.origin };
};

describe('wobbleCandidates', () => {
  it('looks under /wobblescope/ on the web ports, then on its own port', () => {
    expect(wobbleCandidates('', loc('http://vc4.local/'))).toEqual([
      'http://vc4.local/wobblescope/',
      'http://vc4.local:81/wobblescope/',
      'http://vc4.local:1977/wobblescope/',
      'http://vc4.local:7140/',
    ]);
  });
  it('uses the selected printer, not the page, when one is selected', () => {
    const c = wobbleCandidates('192.168.0.208', loc('http://vc4.local:1977/'));
    expect(c[0]).toBe('http://192.168.0.208/wobblescope/');
    expect(c.at(-1)).toBe('http://192.168.0.208:7140/');
  });
});
