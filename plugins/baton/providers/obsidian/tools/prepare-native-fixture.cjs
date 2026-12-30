// Explicit development fixture only. Never open Obsidian, touch its config,
// discover existing vaults, or install to a user-supplied path.
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const artifacts=path.resolve(__dirname,'../dist/package');
const inventory=['main.js','manifest.json','styles.css'];
function prepare(){
 for(const name of inventory){const stat=fs.lstatSync(path.join(artifacts,name));if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw Error('Invalid local build artifact');}
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'baton-obsidian-disposable-'));
 const target=path.join(root,'.obsidian','plugins','celladore-baton');fs.mkdirSync(target,{recursive:true});
 for(const name of inventory)fs.copyFileSync(path.join(artifacts,name),path.join(target,name),fs.constants.COPYFILE_EXCL);
 // Do not auto-enable even in the newly generated vault. Native operator must
 // explicitly open the fresh directory and enable the local candidate.
 fs.writeFileSync(path.join(root,'Synthetic-note.md'),'# Synthetic test note\n\nSynthetic context only: compare the agent handoff and local preview.\n',{flag:'wx'});
 fs.writeFileSync(path.join(root,'Synthetic-second-note.md'),'# Second synthetic note\n\nUse this to test active-note switching and conflict refusal.\n',{flag:'wx'});
 fs.writeFileSync(path.join(root,'Baton-acceptance.md'),'# Disposable native acceptance\n\nThis contains fake notes and a local plugin build only. No live account, real tasks, or user vault.\nSee the source NATIVE-ACCEPTANCE.md for explicit manual steps. Do not enable other plugins.\n',{flag:'wx'});
 return root;
}
if(require.main===module){if(process.argv.length!==2)throw Error('No target path or options accepted');console.log(prepare());}
module.exports={prepare};
