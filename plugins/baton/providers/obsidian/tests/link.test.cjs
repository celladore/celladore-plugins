const test=require('node:test');
const assert=require('node:assert/strict');
const {
  parseTaskId,taskUrl,planLink,inspect,START,END
}=require('../dist/test/link.cjs');
const {disabledReader,readAfterPreview}=require('../dist/test/reader.cjs');
const id='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const url='https://app.baton.celladoresystems.com/tasks/'+id;

test('canonical UUID and exact trusted origin route only',()=>{
  assert.equal(parseTaskId(id),id);
  assert.equal(parseTaskId(url),id);
  assert.equal(taskUrl(id),url);
  for(const wrong of ['11111111','00000000-0000-0000-0000-000000000000',
    url+'?share=secret',url+'#fragment',url+'/',url.replace('https','http'),
    url.replace('app.baton','evil'),url.replace('app.baton','APP.BATON'),
    url.replace('https://','https://other@'),id+'\nother','[label]('+url+')']){
    assert.equal(parseTaskId(wrong),null,wrong);
  }
});
test('append preserves original note and LF/CRLF without a rewrite',()=>{
  for(const note of ['', '# private selected note', '# note\n', 'first\r\nsecond\r\n']){
    const plan=planLink(note,id);
    assert.equal(plan.kind,'append');
    const updated=note+plan.append;
    assert.ok(updated.startsWith(note));
    assert.equal(inspect(updated).taskId,id);
    assert.equal(planLink(updated,id).kind,'unchanged');
    assert.equal(planLink(updated,other).kind,'conflict');
    assert.match(plan.append,/Local only; not verified/);
    assert.doesNotMatch(plan.append,/private selected note|first|second/);
  }
});
test('edited duplicate missing or foreign-version markers never rewritten',()=>{
  const good=planLink('note',id).append;
  for(const note of [START,END,good+good,good.replace('Local only','Changed'),
    'inline '+good.trimStart(),good.replace('v1:start','v2:start'),
    good.replace(id,other),good+START,good.replace(END,END+'\rmalformed')]){
    assert.equal(planLink(note,id).kind,'conflict');
  }
  assert.equal(planLink('\x60\x60\x60ts\ncontent',id).kind,'conflict');
  assert.equal(planLink('---\nfrontmatter: pending',id).kind,'conflict');
  assert.equal(planLink('~~~\ntext',id).kind,'conflict');
  assert.equal(planLink('x'.repeat(1_000_001),id).kind,'conflict');
  assert.equal(planLink('\x60\x60\x60\ncode\n\x60\x60\x60\n',id).kind,'append');
});
test('disabled production reader never requests anything and future mode refused',async()=>{
  const signal=new AbortController().signal;
  assert.equal((await readAfterPreview(disabledReader,id,id,signal)).kind,'unavailable');
  let calls=0;
  const reviewed={mode:'reviewed',readTask:async()=>{calls++;throw Error('must not be called');}};
  assert.equal((await readAfterPreview(reviewed,id,id,signal)).kind,'unavailable');
  assert.equal(calls,0);
});
test('explicit synthetic read approval sends exactly one task id and no note metadata',async()=>{
  const requests=[];
  const fixture={mode:'fixture',readTask:async(request)=>{
    requests.push(request);
    return {kind:'snapshot',source:'synthetic-fixture',
      snapshot:{taskId:id,status:'inprogress',checkedAt:'2026-12-30T00:00:00Z',
        evidenceLinks:[{id:'synthetic-evidence',uri:'https://example.invalid/synthetic'}]}};
  }};
  const signal=new AbortController().signal;
  assert.equal((await readAfterPreview(fixture,id,null,signal)).kind,'unavailable');
  assert.equal((await readAfterPreview(fixture,id,other,signal)).kind,'unavailable');
  assert.deepEqual(requests,[]);
  const result=await readAfterPreview(fixture,id,id,signal);
  assert.equal(result.kind,'snapshot');
  assert.equal(result.source,'synthetic-fixture');
  assert.deepEqual(requests,[{taskId:id}]);
  assert.equal(Object.isFrozen(requests[0]),true);
  const abort=new AbortController();abort.abort();
  assert.equal((await readAfterPreview(fixture,id,id,abort.signal)).kind,'unavailable');
  assert.equal(requests.length,1);
  assert.equal((await readAfterPreview(fixture,other,other,signal)).kind,'unavailable');
});
