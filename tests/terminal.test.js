// Voyager Terminal discovery: where the Terminal page looks for /terminal/, and the session addresses
import { describe, it, expect } from 'vitest';
import { terminalCandidates, terminalUrl } from '../src/terminal.js';

const loc = { protocol: 'http:', origin: 'http://192.168.0.208:1977' };

describe('terminal', () => {
  it('looks on the selected printer first, then its usual web ports', () => {
    expect(terminalCandidates('', loc)).toEqual([
      'http://192.168.0.208:1977',
      'http://192.168.0.208',
      'http://192.168.0.208:81',
    ]);
    expect(terminalCandidates('192.168.0.243:7125', loc)).toEqual([
      'http://192.168.0.243:7125',
      'http://192.168.0.243',
      'http://192.168.0.243:81',
      'http://192.168.0.243:1977',
    ]);
  });
  it('opens a shell or KIAUH', () => {
    expect(terminalUrl('http://p', 'shell')).toBe('http://p/terminal/');
    expect(terminalUrl('http://p', 'kiauh')).toBe('http://p/terminal/?arg=kiauh');
  });
});
