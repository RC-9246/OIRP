// Run via bash mac/test.sh --library-webkit, only inside a temporary UITEST profile.
const call = globalThis.nativeCall;
function check(value, description) { if (!value) throw Error(description); }
async function refused(op, input, reason = '') {
  try { await call(op, input); }
  catch (e) { check(String(e).includes(reason), op + ' unexpected error ' + e); return; }
  throw Error(op + ' unexpectedly accepted');
}
const id = 'p-0123456789abcdef0123456789abcdef';
const first = JSON.stringify({ title: 'Native round trip 文字', fixture: 1 });
const last = JSON.stringify({ title: 'Reopen after revision', fixture: 2 });
const previous = await call('loadLibrary', { id });
if (previous === '') {
  await refused('loadLibrary', {});
  await refused('saveLibrary', { id: '../paper', data: first });
  await refused('saveLibrary', { id: 'index', data: '{"x":"' + 'x'.repeat(4 * 1024 * 1024) + '"}' });
  await refused('saveLibrary', { id, data: false });
  check(await call('savePaper', { data: first }) === true, 'legacy save');
  const results = await Promise.all([
    call('saveLibrary', { id, data: first }),
    call('loadLibrary', { id }),
    call('saveLibrary', { id, data: last }),
    call('loadLibrary', { id })
  ]);
  check(results[0] === true && results[1] === first && results[2] === true && results[3] === last, 'queue order');
  await refused('saveLibrary', { id, data: '{' });
  check(await call('loadPaper') === first, 'legacy file changed');
  await call('savePaper', { data: '' });
  await refused('exportPaper', { name: 'bad.csv', data: first });
  await refused('exportPaper', { name: 'folder/name.json', data: first });
  await refused('exportPaper', { name: 'bad.txt', base64: true, data: 'e30=' });
  await refused('exportPaper', { name: 'bad.json', data: '{' });
  await call('setStrict', { value: true });
  try {
    await refused('loadLibrary', { id }, 'timed test');
    await refused('saveLibrary', { id, data: '' }, 'timed test');
    await refused('exportPaper', { name: 'paper.json', data: last }, 'timed test');
  } finally { await call('setStrict', { value: false }); }
  check(await call('loadLibrary', { id }) === last, 'failed operation changed record');
  await call('finishTest', { data: 'PASS library bridge, queue ordering, compatibility, strict and export guards' });
} else {
  check(previous === last, 'restart did not preserve revision');
  check(await call('saveLibrary', { id, data: '' }) === true, 'delete');
  check(await call('loadLibrary', { id }) === '', 'deletion did not persist');
  const total = 160 * 1024 * 1024;
  const data = '{"x":"' + 'a'.repeat(total - 8) + '"}';
  check(data.length === total, 'boundary fixture');
  check(await call('saveLibrary', { id, data }) === true, 'limit save');
  check(await call('loadLibrary', { id }) === data, 'limit load');
  await refused('saveLibrary', { id, data: data + ' ' }, 'too large');
  await call('saveLibrary', { id, data: '' });
  await call('finishTest', { data: 'PASS library restart, deletion and 160 MiB WKWebView boundary' });
}
