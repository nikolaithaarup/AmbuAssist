// Optional preview build step. No runtime third-party network calls.
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, cpSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const dir=mkdtempSync(join(tmpdir(),"ambu-vgas-"));
const out=resolve("public/vgas-ocr");
try {
  const npm=process.platform==="win32"?"npm.cmd":"npm";
  const result=spawnSync(npm,["install","--prefix",dir,"--ignore-scripts","--no-audit","--no-fund","--package-lock=false","tesseract.js@6.0.1","tesseract.js-core@6.0.0","@tesseract.js-data/eng@1.0.0"],{stdio:"inherit",shell:process.platform==="win32"});
  if(result.status!==0)throw new Error("OCR dependency preparation failed");
  const modules=join(dir,"node_modules");
  rmSync(out,{recursive:true,force:true});
  mkdirSync(join(out,"core"),{recursive:true});mkdirSync(join(out,"lang"),{recursive:true});
  for(const file of ["tesseract.min.js","worker.min.js"])cpSync(join(modules,"tesseract.js","dist",file),join(out,file));
  const core=join(modules,"tesseract.js-core");
  for(const file of readdirSync(core).filter(f=>/\.wasm(?:\.js)?$/.test(f)))cpSync(join(core,file),join(out,"core",file));
  cpSync(join(modules,"@tesseract.js-data","eng","4.0.0_best_int","eng.traineddata.gz"),join(out,"lang","eng.traineddata.gz"));
  for(const name of ["tesseract.js","tesseract.js-core","@tesseract.js-data/eng"]){
    const pkg=join(modules,name);
    for(const file of readdirSync(pkg).filter(f=>/^license/i.test(f)))cpSync(join(pkg,file),join(out,name.replace(/[^a-z0-9]/gi,"-")+"-"+file));
  }
}finally{rmSync(dir,{recursive:true,force:true});}
