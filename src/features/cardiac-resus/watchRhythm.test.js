const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const alerts=require("../../../public/watch-alerts.js");
const source=fs.readFileSync(path.resolve(process.cwd(),"public/watch.js"),"utf8"),html=fs.readFileSync(path.resolve(process.cwd(),"public/watch.html"),"utf8");
function harness(){
 const nodes={},actions=[],store={},start=1767268800000;let now=start;
 for(const m of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g))nodes[m[1]]={hidden:/\bhidden\b/.test(m[0]),textContent:"",style:{},classList:{toggle(){}},setAttribute(){}};
 for(const m of html.matchAll(/data-action="([^"]+)"/g))actions.push({getAttribute:()=>m[1]});
 const document={hidden:false,getElementById:id=>{if(!nodes[id])throw Error("Missing "+id);return nodes[id];},querySelector:()=>({classList:{toggle(){}}}),querySelectorAll:()=>actions,addEventListener(){}};
 const window={watchAlerts:alerts,createWatchAudio:()=>({play(){},stop(){}}),scrollTo(){},qrcode:()=>({addData(){},make(){},createSvgTag(){return "<svg/>";}})};
 vm.runInNewContext(source,{window,document,Date:{now:()=>now},crypto:{getRandomValues:a=>a.fill(1)},localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v},setInterval:()=>1,setTimeout:()=>1,clearTimeout(){}});
 return {nodes,click:id=>nodes[id].onclick.call(nodes[id]),log:()=>JSON.parse(store["ambuassist.watch.demo.v2"]),jump:t=>{now=start+t*1000;}};
}
test("Intet stød requires choice, cancel logs nothing, undo removes selection and its anchor",()=>{const h=harness();h.click("start");h.jump(60);h.click("no-shock");expect(h.nodes["no-shock-choice"].hidden).toBe(false);expect(h.nodes["action-controls"].hidden).toBe(true);expect(h.log().events).toEqual([]);h.click("rhythm-cancel");expect(h.log().events).toEqual([]);h.click("no-shock");h.click("rhythm-asys");expect(h.log().events).toEqual([[60,"S"]]);expect(h.nodes["no-shock-choice"].hidden).toBe(true);expect(h.nodes["undo-label"].textContent).toBe("Intet stød · ASYS");h.click("undo");expect(h.log().events).toEqual([]);h.jump(120);h.click("no-shock");h.click("rhythm-pea");expect(h.log().events).toEqual([[120,"e"]]);h.jump(130);h.click("finish");h.click("finish-yes");expect(h.nodes.raw.value).toMatch(/^AAW3:.*:3ce$/);});
