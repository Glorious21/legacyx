// node look.cjs <shot> <out.png> [columns]   contact sheet: one frame just after each logged event
const fs=require("fs"),{execFileSync}=require("child_process");const [,,shot,out,cols=4]=process.argv,d=`footage/${shot}/`,l=JSON.parse(fs.readFileSync(d+"log.json"));
const seen=new Set(),pick=[];for(const e of l.events){if(seen.has(e.name))continue;seen.add(e.name);const f=l.frames.filter(([t])=>t<=e.t+.35).pop()||l.frames[0];pick.push([e,f]);}pick.push([{name:"end",t:l.frames.at(-1)[0]},l.frames.at(-1)]);
const t0=l.frames[0][0];pick.forEach(([e,f],i)=>console.log(i,e.name,(e.t-t0).toFixed(2)+"s",f[1],e.box?Object.values(e.box).map(Math.round).join(","):""));
fs.writeFileSync("look.txt",pick.map(([,f])=>`file '${d}${f[1]}'\nduration 1`).join("\n"));
execFileSync(require("ffmpeg-static"),["-y","-loglevel","error","-f","concat","-safe","0","-i","look.txt","-vf",`fps=1,scale=${l.width>700?620:300}:-1,tile=${cols}x${Math.ceil(pick.length/cols)}:padding=6:color=red`,"-frames:v","1",out]);fs.rmSync("look.txt");
