import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Moonraker } from '../src/api/moonraker';

let api, info, serverOk, doc;
beforeEach(() => {
  vi.useFakeTimers();
  doc = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  info = { login_required: false, trusted: false };
  serverOk = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (u) =>
      u.endsWith('/access/info')
        ? { ok: true, status: 200, json: async () => ({ result: info }) }
        : { ok: serverOk, status: serverOk ? 200 : 401, json: async () => ({}) },
    ),
  );
  api = new Moonraker();
  api.connect = vi.fn();
});
afterEach(() => {
  api.stopTrustWait();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('connects once the address is trusted', async () => {
  api.waitForTrust();
  await vi.advanceTimersByTimeAsync(11000);
  expect(api.connect).not.toHaveBeenCalled();
  info.trusted = true;
  serverOk = true;
  await vi.advanceTimersByTimeAsync(5000);
  expect(api.connect).toHaveBeenCalledTimes(1);
});

test('force_logins keeps the login screen', async () => {
  info = { login_required: true, trusted: true };
  serverOk = true;
  api.waitForTrust();
  await vi.advanceTimersByTimeAsync(20000);
  expect(api.connect).not.toHaveBeenCalled();
});

test('a hidden page waits and asks when it is shown again', async () => {
  doc.hidden = true;
  info.trusted = true;
  serverOk = true;
  api.waitForTrust();
  await vi.advanceTimersByTimeAsync(20000);
  expect(fetch).not.toHaveBeenCalled();
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(0);
  expect(api.connect).toHaveBeenCalledTimes(1);
});

test('a refused connect starts the wait, the next connect ends it', async () => {
  delete api.connect;
  await api.connect();
  expect(api.trustWait).toBeTruthy();
  api.stopTrustWait();
  fetch.mockClear();
  await vi.advanceTimersByTimeAsync(20000);
  expect(fetch).not.toHaveBeenCalled();
});
