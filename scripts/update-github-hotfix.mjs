import fs from "node:fs/promises";
const list = ["README.md","docs/RELEASE_V17.md","docs/TEST_REPORT_V17.md","src/ui/modal-event-result.ts","src/ui/modal-event.ts","src/ui/event-drawer.ts","src/ui/screen-game.ts","src/ui/modals.ts","src/events/definitions.ts","tests/systems/event-consistency.test.ts","tests/ui/event-result-modal.test.ts"];
const token=process.env.GITHUB_TOKEN, owner="YvaineQwQ", repo="trisolaris-civilization", api="https://api.github.com";
const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"trisolaris"};
async function call(path,opts){const r=await fetch(api+path,{...opts,headers:{...headers,...(opts&&opts.headers||{})}});const t=await r.text();let d;try{d=JSON.parse(t)}catch{d=t}if(!r.ok)throw new Error(r.status+" "+path+" "+JSON.stringify(d).slice(0,250));return d}
const ref=await call("/repos/"+owner+"/"+repo+"/git/ref/heads/main");
const commit=await call("/repos/"+owner+"/"+repo+"/git/commits/"+ref.object.sha);
const tree=await call("/repos/"+owner+"/"+repo+"/git/trees/"+commit.tree.sha+"?recursive=1");
const entries=[];
for(const path of list){const buf=await fs.readFile(path);const blob=await call("/repos/"+owner+"/"+repo+"/git/blobs",{method:"POST",body:JSON.stringify({content:buf.toString("base64"),encoding:"base64"})});entries.push({path,mode:"100644",type:"blob",sha:blob.sha});}
const newTree=await call("/repos/"+owner+"/"+repo+"/git/trees",{method:"POST",body:JSON.stringify({base_tree:tree.sha,tree:entries})});
const newCommit=await call("/repos/"+owner+"/"+repo+"/git/commits",{method:"POST",body:JSON.stringify({message:"TRISOLARIS v1.7.0 hotfix — 结算按钮 / 暂停恢复 / 事件数值一致性",tree:newTree.sha,parents:[ref.object.sha]})});
await call("/repos/"+owner+"/"+repo+"/git/refs/heads/main",{method:"PATCH",body:JSON.stringify({sha:newCommit.sha,force:true})});
try{await call("/repos/"+owner+"/"+repo+"/git/refs/tags/v1.7.0",{method:"PATCH",body:JSON.stringify({sha:newCommit.sha,force:true})});}catch(e){console.log("tag",String(e).slice(0,100))}
console.log("updated",newCommit.sha.slice(0,7));
