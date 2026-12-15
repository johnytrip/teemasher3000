// Checks the shop's credit and gift codes (src/codes.js). Run: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeCode, readCode, readCodes, codeLink, MAX_CODES } from '../src/codes.js';
import { makeCode as pretendCode } from '../src/gift.js';

test('new codes read back, and look like TEE-XXXXX-XXXXX', () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const c = makeCode();
    assert.match(c, /^TEE-[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
    assert.equal(readCode(c), c);
    seen.add(c);
  }
  assert.equal(seen.size, 2000);
});

test('every character is as likely: bytes from 248 up are skipped', () => {
  const counts = new Map();
  for (let b = 0; b < 256; b++) {
    let calls = 0;
    const c = makeCode((n) => new Uint8Array(n).fill(calls++ === 0 ? b : 0));
    if (b >= 248) {
      assert.equal(c.slice(4, 9), 'AAAAA');           // skipped: the next bytes (0, A) instead
      continue;
    }
    counts.set(c[4], (counts.get(c[4]) ?? 0) + 1);
  }
  assert.equal(counts.size, 31);
  assert.ok([...counts.values()].every((n) => n === 8));   // 248 = 8 × 31
});

test('typing is forgiving about case, spaces, dashes and the TEE', () => {
  const c = makeCode();
  const body = c.replace(/^TEE-|-/g, '');
  assert.equal(readCode(body.toLowerCase()), c);
  assert.equal(readCode(` tee ${body.slice(0, 3)} ${body.slice(3)} `), c);
  assert.equal(readCode(`TEE${body}`), c);
  // A code whose own characters start with TEE still reads without the prefix.
  const tee = 'TEEAB' + 'CDEFG';
  const sum = [...tee.slice(0, 9)].reduce((s, ch, i) => s + (i + 1) * ('ABCDEFGHJKMNPQRSTUVWXYZ23456789'.indexOf(ch) + 1), 0);
  const whole = tee.slice(0, 9) + 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[sum % 31];
  assert.equal(readCode(whole), `TEE-${whole.slice(0, 5)}-${whole.slice(5)}`);
});

test('a typo is caught', () => {
  for (let i = 0; i < 300; i++) {
    const body = makeCode().replace(/^TEE-|-/g, '');
    for (let j = 0; j < 9; j++) {
      const swapped = body.slice(0, j) + body[j + 1] + body[j] + body.slice(j + 2);
      if (swapped !== body) assert.equal(readCode(swapped), null, `${body} → ${swapped}`);
    }
    const k = i % 10;
    const other = body.slice(0, k) + (body[k] === 'A' ? 'B' : 'A') + body.slice(k + 1);
    assert.equal(readCode(other), null);
  }
  for (const bad of ['', 'TEE-', 'TEE-0O1IL-23456', 'TEE-ABCDE', pretendCode(), null, 42, 'x'.repeat(50)]) assert.equal(readCode(bad), null, String(bad));
});

test('a link carries the codes, and reads back', () => {
  const [a, b] = [makeCode(), makeCode()];
  assert.equal(codeLink([a], 'https://x.test/app/?shop=test#review'), `https://x.test/app/?code=${a}`);
  const link = codeLink([a, b], 'https://x.test/app/', { test: true });
  assert.equal(link, `https://x.test/app/?code=${a},${b}&shop=test`);
  assert.deepEqual(readCodes(new URL(link).searchParams.get('code')), { codes: [a, b], bad: false });
  assert.deepEqual(readCodes(`${a}, ${a.toLowerCase()} nonsense`), { codes: [a], bad: true });
  // Typed with spaces, pasted with spaces or new lines between.
  assert.deepEqual(readCodes(` ${a.toLowerCase().replaceAll('-', ' ')} `), { codes: [a], bad: false });
  assert.deepEqual(readCodes(`${a} ${b}`), { codes: [a, b], bad: false });
  assert.deepEqual(readCodes(`My credits for a tee: ${a}, ${b}`), { codes: [a, b], bad: true });
  assert.deepEqual(readCodes(`${a}\n${b};${a}`), { codes: [a, b], bad: false });
  assert.equal(readCodes(Array.from({ length: 30 }, makeCode).join(',')).codes.length, MAX_CODES);
  assert.deepEqual(readCodes(undefined), { codes: [], bad: false });
});
