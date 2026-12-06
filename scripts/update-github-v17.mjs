import fs from "node:fs/promises";
const token = process.env.GITHUB_TOKEN;
const owner="YvaineQwQ", repo="trisolaris-civilization";
const api="https://api.github.com";
const files=["README.md","docs/RELEASE_V17.md","docs/TEST_REPORT_V17.md","index.html","public/fonts/fonts.css","public/fonts/harmonyos-sans.css","scripts/deploy-gh-pages.mjs","scripts/upload-to-github.mjs"];
const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"trisolaris"};
async function call(path,opts){const r=await fetch(api+path,{...opts,headers:{...headers,...(opts&&opts.headers||{})}});const t=await r.text();let d;try{d=JSON.parse(t)}catch{d=t}if(!r.ok)throw new Error(r.status+" "+path+" "+JSON.stringify(d).slice(0,300));return d}
const ref=await call("/repos/"+owner+"/"+repo+"/git/ref/heads/main");
const commit=await call("/repos/"+owner+"/"+repo+"/git/commits/"+ref.object.sha);
const tree=await call("/repos/"+owner+"/"+repo+"/git/trees/"+commit.tree.sha+"?recursive=1");
const entries=[];
for(const path of files){
  const buf=await fs.readFile(path);
  const blob=await call("/repos/"+owner+"/"+repo+"/git/blobs",{method:"POST",body:JSON.stringify({content:buf.toString("base64"),encoding:"base64"})});
  entries.push({path,mode:"100644",type:"blob",sha:blob.sha});
}
const newTree=await call("/repos/"+owner+"/"+repo+"/git/trees",{method:"POST",body:JSON.stringify({base_tree:tree.sha,tree:entries})});
const newCommit=await call("/repos/"+owner+"/"+repo+"/git/commits",{method:"POST",body:JSON.stringify({message:"TRISOLARIS v1.7.0 — 在线地址与相对字体路径",tree:newTree.sha,parents:[ref.object.sha]})});
await call("/repos/"+owner+"/"+repo+"/git/refs/heads/main",{method:"PATCH",body:JSON.stringify({sha:newCommit.sha,force:true})});
try{await call("/repos/"+owner+"/"+repo+"/git/refs/tags/v1.7.0",{method:"PATCH",body:JSON.stringify({sha:newCommit.sha,force:true})});}catch(e){console.log("tag",String(e).slice(0,120))}
console.log("updated",newCommit.sha.slice(0,7));
