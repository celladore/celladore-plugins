const {buildSync} = require('esbuild');
const {copyFileSync,mkdirSync,readdirSync} = require('node:fs');
const {join} = require('node:path');
const root = __dirname;
const out = join(root,'dist');
const release=join(out,'package');
mkdirSync(release,{recursive:true});
const config = {bundle:true,platform:'neutral',format:'cjs',target:'es2020',
  external:['obsidian','node:http','node:https'],sourcemap:false,minify:false,legalComments:'none'};
buildSync({...config,entryPoints:[join(root,'src/main.ts')],outfile:join(release,'main.js')});
// Test-only pure logic artifact. Not part of the installable release files.
buildSync({...config,entryPoints:[join(root,'src/link.ts'),join(root,'src/reader.ts'),join(root,'src/mappings.ts'),join(root,'src/workbench.ts'),join(root,'src/contract.ts'),join(root,'src/connected.ts'),join(root,'src/connected-http.ts'),join(root,'src/native-auth.ts'),join(root,'src/native-desktop.ts'),join(root,'src/connected-view.ts'),join(root,'src/connected-writeback.ts'),join(root,'src/connected-create-note.ts'),join(root,'src/receipt-archive.ts'),join(root,'src/vault-archive.ts')],
  outdir:join(out,'test'),outExtension:{'.js':'.cjs'}});
for (const file of ['manifest.json','LICENSE','README.md','styles.css','NATIVE-ACCEPTANCE.md','SCOPE.md']) copyFileSync(join(root,file),join(release,file));
const expected=['LICENSE','NATIVE-ACCEPTANCE.md','README.md','SCOPE.md','main.js','manifest.json','styles.css'];
if(JSON.stringify(readdirSync(release).sort())!==JSON.stringify(expected))throw new Error('Unexpected release artifact inventory');
