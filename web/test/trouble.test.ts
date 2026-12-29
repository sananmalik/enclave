// "Report a problem" ke sath jane wali baatein: ghalti ki jagah jaye, us mein aaya hua naam ya message ka tukra nahi.
import { expect, test } from 'vitest';
import { factList } from '../src/lib/bugs';
import { deviceFacts, lastError, noteError, noteLast, plainError } from '../src/lib/trouble';

const wrong = (E: ErrorConstructor, message: string, stack = '') => Object.assign(new E(message), { stack });
test('ghalti: qism aur jagah rehti hai, us ke andar ki likhai nahi', () => {
  expect(plainError(wrong(TypeError, "Cannot read properties of undefined (reading 'sara')", 'TypeError: x\n    at a (https://enclaveweb.app/app.js?v=abc:12:345)\n    at b (https://enclaveweb.app/index.js:1:1)')))
    .toBe('TypeError: Cannot read properties of undefined (reading …) (app.js:12:345)');
  expect(plainError(wrong(SyntaxError, 'Unexpected token \'M\', "Meet me at 5" is not valid JSON'))).toBe('SyntaxError');
  for (const secret of ['sara@mail.test', 'https://enclaveweb.app/#invite=k3', 'blob:https://x/1', 'سلام دوست', '"meri baat"', '`naam`', '“baat”', 'AbCd1234efgh5678IJKL', 'data:image/png;base64,AAAA']) {
    expect(plainError(wrong(Error, `It broke ${secret} here`))).toBe('Error: It broke … here');
  }
  expect(plainError('kuch bhi')).toBe('Error: kuch bhi');
  expect(plainError({ any: 1 })).toBe('Error');
  expect(plainError(wrong(Error, 'x '.repeat(900))).length).toBeLessThan(180);
});
test('aakhri ghalti: aadhe ghante tak, aur bezarar cheezein nahi', () => {
  expect(lastError()).toBe('');
  noteError(Object.assign(new Error('stopped'), { name: 'AbortError' }));
  noteError(new Error('ResizeObserver loop completed with undelivered notifications.'));
  noteError(null);
  expect(lastError()).toBe('');
  noteError(wrong(RangeError, 'Bad size'));
  expect(lastError()).toBe('RangeError: Bad size');
  expect(lastError(Date.now() + 31 * 60_000)).toBe('');
  noteLast('x'.repeat(900));
  expect(lastError().length).toBe(400);
});
test('device ki baatein: browser aur us ka number, aur form mein wohi jo jata hai', () => {
  Object.assign(globalThis, { innerWidth: 390, innerHeight: 844, __VERSION__: '7.1.0' });
  const of = (agent: string, installed = false) => deviceFacts(installed, agent).app;
  const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
  expect(of(chrome)).toBe('Chrome 159 on Windows');
  expect(of(`${chrome} Edg/158.0.0.0`)).toBe('Edge 158 on Windows');
  expect(of('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1', true)).toBe('Safari 18 on iOS, installed');
  expect(of('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe('Firefox 140 on Linux');
  expect(of('')).toBe('Unknown device');
  const facts = { ...deviceFacts(false, chrome), error: '' };
  expect(factList(facts)).toEqual([['Enclave version', '7.1.0'], ['Browser and device', 'Chrome 159 on Windows'], ['Window size', '390 × 844']]);
  expect(factList(null)).toEqual([]);
});
