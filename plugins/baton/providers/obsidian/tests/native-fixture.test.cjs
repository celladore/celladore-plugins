const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const os=require('node:os');const {prepare}=require('../tools/prepare-native-fixture.cjs');
test('native fixture creates unique disposable synthetic vault with exact built files, no auto-enable or credentials',()=>{
 const first=prepare(),second=prepare();try{assert.notEqual(first,second);for(const root of [first,second]){
  assert.equal(path.dirname(fs.realpathSync(root)),fs.realpathSync(os.tmpdir()));assert.ok(path.basename(root).startsWith('baton-obsidian-disposable-'));
  assert.deepEqual(fs.readdirSync(root).sort(),['.obsidian','Baton-acceptance.md','Synthetic-note.md','Synthetic-second-note.md']);
  assert.deepEqual(fs.readdirSync(path.join(root,'.obsidian')),['plugins']);const plugin=path.join(root,'.obsidian','plugins','celladore-baton');assert.deepEqual(fs.readdirSync(plugin).sort(),['main.js','manifest.json','styles.css']);
  for(const name of ['main.js','manifest.json','styles.css'])assert.deepEqual(fs.readFileSync(path.join(plugin,name)),fs.readFileSync(path.join(__dirname,'../dist/package',name)));
  assert.match(fs.readFileSync(path.join(root,'Synthetic-note.md'),'utf8'),/Synthetic context only/);
 }}finally{for(const root of [first,second]){if(path.dirname(fs.realpathSync(root))===fs.realpathSync(os.tmpdir())&&path.basename(root).startsWith('baton-obsidian-disposable-'))fs.rmSync(root,{recursive:true});}}
});

test('packaged README relative links resolve to bundled scope and native acceptance documentation',()=>{
 const release=path.resolve(__dirname,'../dist/package');const docs=['NATIVE-ACCEPTANCE.md','SCOPE.md'];const readme=fs.readFileSync(path.join(release,'README.md'),'utf8');
 for(const name of docs){assert.ok(readme.includes(']('+name+')'));assert.deepEqual(fs.readFileSync(path.join(release,name)),fs.readFileSync(path.join(__dirname,'..',name)));}
});
