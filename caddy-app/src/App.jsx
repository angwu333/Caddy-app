// src/App.jsx
// The golf caddy UI. All AI calls go through /api/analyze (your backend),
// never directly to Anthropic. The API key never touches the browser.

import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from './AuthContext';

const B='#070d07',S='#0d170d',C='#152015',D='#263826';
const A='#00e676',A2='#69ff94',TX='#f0fff4',M='#81c784';
const G='#407a43',W='#ffca28',ER='#ff5252',IN='#4fc3f7';

const DEFAULT_BAG=[
  {club:"Driver",dist:220},{club:"3 Wood",dist:200},{club:"5 Wood",dist:185},
  {club:"4 Iron",dist:170},{club:"5 Iron",dist:160},{club:"6 Iron",dist:150},
  {club:"7 Iron",dist:140},{club:"8 Iron",dist:130},{club:"9 Iron",dist:120},
  {club:"PW",dist:110},{club:"GW",dist:100},{club:"SW",dist:85},{club:"LW",dist:70},
];
const LIES=["Tee","Fairway","Light Rough","Heavy Rough","Bunker","Fringe"];
const WINDS=["Headwind","Left Cross","Tailwind","Right Cross"];
const WDIRS=["N","NE","E","SE","S","SW","W","NW"];

const mpsToMph=v=>Math.round(v*2.237);
const cToF=c=>c*9/5+32;
const wLabel=d=>WDIRS[Math.round(d/45)%8];
const hav=(la1,lo1,la2,lo2)=>{
  const R=6371000,p1=la1*Math.PI/180,p2=la2*Math.PI/180;
  const dp=(la2-la1)*Math.PI/180,dl=(lo2-lo1)*Math.PI/180;
  return 2*R*Math.asin(Math.sqrt(Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2));
};

function calcRec(dist,bag,wx,lie,elev,windRel){
  let adj=Number(dist)+Number(elev);
  const mph=wx?mpsToMph(wx.wspd):0;
  const wm={Headwind:0.5,Tailwind:-0.38,"Left Cross":0.1,"Right Cross":0.1};
  adj+=Math.round(mph*(wm[windRel]??0));
  const f=wx?cToF(wx.temp):70;
  const tAdj=Math.round(-((f-70)*0.1));
  adj+=tAdj;
  const wAdj=Math.round(mph*(wm[windRel]??0));
  const lAdj={Tee:0,Fairway:0,"Light Rough":5,"Heavy Rough":15,Bunker:25,Fringe:3};
  adj+=lAdj[lie]??0;
  const sorted=[...bag].filter(b=>b.dist>0).sort((a,b)=>b.dist-a.dist);
  if(!sorted.length)return null;
  const best=sorted.reduce((p,c)=>Math.abs(c.dist-adj)<Math.abs(p.dist-adj)?c:p);
  const bi=sorted.findIndex(b=>b.club===best.club);
  const alt=bi>0&&Math.abs(sorted[bi-1].dist-adj)<12?sorted[bi-1]
           :bi<sorted.length-1&&Math.abs(sorted[bi+1].dist-adj)<12?sorted[bi+1]:null;
  const tips=[];
  if(mph>15)tips.push(`${mph}mph wind — commit, swing within yourself`);
  if(windRel==="Left Cross")tips.push("Aim right of flag to compensate for wind");
  if(windRel==="Right Cross")tips.push("Aim left of flag to compensate for wind");
  if(windRel==="Tailwind")tips.push("Take one less club — expect more run");
  if(lie==="Heavy Rough")tips.push("Flier lie — reduced spin, more rollout");
  if(lie==="Bunker")tips.push("Open face, 5cm behind ball, full follow-through");
  if(Number(elev)>10)tips.push("Uphill — ball lands steep, minimal rollout");
  if(Number(elev)<-10)tips.push("Downhill — factor extra run on landing");
  if(f<45)tips.push("Cold — take one extra club");
  return{club:best.club,clubDist:best.dist,adjDist:Math.round(adj),wAdj,tAdj,alt,tips};
}

const Lbl=({c})=><div style={{fontSize:10,color:G,textTransform:'uppercase',letterSpacing:'0.08em',marginBottom:8,fontWeight:500}}>{c}</div>;
const Chip=({children,active,onClick,sx={}})=><button onClick={onClick} style={{padding:'6px 12px',borderRadius:6,border:`1px solid ${active?A:D}`,background:active?A+'1a':'transparent',color:active?A2:M,cursor:'pointer',fontSize:12,fontWeight:active?500:400,transition:'all 0.12s',whiteSpace:'nowrap',...sx}}>{children}</button>;
const Crd=({children,sx={}})=><div style={{background:C,border:`1px solid ${D}`,borderRadius:14,padding:'16px',...sx}}>{children}</div>;
const MBx=({label,val,sub,col=TX})=><div style={{background:S,border:`1px solid ${D}`,borderRadius:10,padding:'14px 12px'}}><div style={{fontSize:10,color:G,textTransform:'uppercase',letterSpacing:'0.07em',marginBottom:6}}>{label}</div><div style={{fontSize:21,fontWeight:500,color:col,fontVariantNumeric:'tabular-nums'}}>{val}</div>{sub&&<div style={{fontSize:11,color:G,marginTop:3}}>{sub}</div>}</div>;

export default function App(){
  const { analyzeImage, signOut, user } = useAuth();

  const[tab,setTab]=useState("caddy");
  const[bag,setBag]=useState(DEFAULT_BAG);
  const[wx,setWx]=useState(null);
  const[wLoad,setWLoad]=useState(false);
  const[wErr,setWErr]=useState(null);
  const[dist,setDist]=useState(150);
  const[lie,setLie]=useState("Fairway");
  const[wind,setWind]=useState("Headwind");
  const[elev,setElev]=useState(0);
  const[rec,setRec]=useState(null);
  const[holes,setHoles]=useState([]);
  const[hLoad,setHLoad]=useState(false);
  const[hErr,setHErr]=useState(null);
  const[hMsg,setHMsg]=useState(null);
  const[ballPos,setBallPos]=useState(null);
  const[mode,setMode]=useState("green");
  const[stream,setStream]=useState(false);
  const[cap,setCap]=useState(null);
  const[ai,setAi]=useState(null);
  const[aiLoad,setAiLoad]=useState(false);
  const[pitch,setPitch]=useState(null);
  const[orientOk,setOrientOk]=useState(false);
  const[orientErr,setOrientErr]=useState(false);
  const[elevRes,setElevRes]=useState(null);
  const vidRef=useRef(null);
  const cvsRef=useRef(null);
  const strRef=useRef(null);
  const pitchRef=useRef(null);
  const handlerRef=useRef(null);

  const fetchWx=useCallback(async()=>{
    setWLoad(true);setWErr(null);
    try{
      const pos=await new Promise((res,rej)=>navigator.geolocation.getCurrentPosition(res,rej,{timeout:12000}));
      const{latitude:la,longitude:lo}=pos.coords;
      const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,apparent_temperature,surface_pressure&wind_speed_unit=ms&timezone=auto`);
      const d=await r.json();const c=d.current;
      setWx({temp:c.temperature_2m,feels:c.apparent_temperature,hum:c.relative_humidity_2m,wspd:c.wind_speed_10m,wdir:c.wind_direction_10m,pres:c.surface_pressure});
    }catch(e){setWErr(e.code===1?"Location denied":"Weather unavailable");}
    setWLoad(false);
  },[]);

  useEffect(()=>{fetchWx();},[]);
  useEffect(()=>{return()=>strRef.current?.getTracks().forEach(t=>t.stop());},[]);

  const attachOrient=useCallback(()=>{
    if(handlerRef.current)window.removeEventListener('deviceorientation',handlerRef.current);
    handlerRef.current=e=>{
      if(e.beta==null)return;
      const p=parseFloat((90-e.beta).toFixed(1));
      setPitch(p);pitchRef.current=p;
    };
    window.addEventListener('deviceorientation',handlerRef.current);
    setOrientOk(true);
  },[]);

  useEffect(()=>{
    if(mode!=='elevation')return;
    const isIOS=typeof DeviceOrientationEvent?.requestPermission==='function';
    if(!isIOS)attachOrient();
    return()=>{if(handlerRef.current)window.removeEventListener('deviceorientation',handlerRef.current);};
  },[mode,attachOrient]);

  const requestOrientPerm=async()=>{
    try{
      const p=await DeviceOrientationEvent.requestPermission();
      if(p==='granted')attachOrient();else setOrientErr(true);
    }catch{setOrientErr(true);}
  };

  const startCam=async()=>{
    try{
      const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment",width:1280,height:720}});
      strRef.current=s;
      if(vidRef.current){vidRef.current.srcObject=s;vidRef.current.play();}
      setStream(true);setCap(null);setAi(null);setElevRes(null);
    }catch{alert("Camera permission required");}
  };
  const stopCam=()=>{strRef.current?.getTracks().forEach(t=>t.stop());setStream(false);};

  const capture=()=>{
    const v=vidRef.current,cv=cvsRef.current;if(!v||!cv)return;
    cv.width=v.videoWidth;cv.height=v.videoHeight;
    cv.getContext("2d").drawImage(v,0,0);
    const img=cv.toDataURL("image/jpeg",0.85);
    const snapPitch=pitchRef.current;
    setCap(img);stopCam();
    mode==='elevation'?doElevAnalysis(img,snapPitch):doAnalysis(img);
  };

  // All AI calls go through analyzeImage() which hits /api/analyze on your server
  const doAnalysis=async(img)=>{
    setAiLoad(true);
    try{
      const b64=img.split(",")[1];
      const prompts={
        green:"You are an expert golf caddy. Analyze this putting green.\n1. Break direction and amount (inches)\n2. Optimal aim point\n3. Speed: firm/medium/die at hole\n4. Key slope notes\nBe concise, bullet points.",
        yardage:"You are an expert golf caddy. Flagstick = 2.1m/7ft — use as scale.\n1. Distance to flag (meters and yards)\n2. Elevation change\n3. Club and shot recommendation\n4. Hazards\nBe concise, bullet points."
      };
      const result=await analyzeImage(b64,prompts[mode]);
      setAi(result);
    }catch(e){setAi(e.message||"Analysis failed");}
    setAiLoad(false);
  };

  const doElevAnalysis=async(img,snapPitch)=>{
    setAiLoad(true);
    try{
      const b64=img.split(",")[1];
      const txt=await analyzeImage(b64,
        "Estimate distance to the base of the flagstick. Standard flagstick = 2.1m/7ft.\nReturn ONLY valid JSON: {\"distance_yards\": <integer>, \"confidence\": \"low|medium|high\"}\nIf no flagstick, estimate from visible context.",
        120
      );
      const json=JSON.parse(txt.trim());
      const dy=json.distance_yards;
      const pr=snapPitch??0;
      const elevY=Math.round(dy*Math.tan(pr*Math.PI/180));
      const clamped=Math.max(-30,Math.min(30,elevY));
      setElevRes({distY:dy,pitchDeg:pr,elevY,conf:json.confidence});
      setElev(clamped);
      setAi(`Distance ~${dy} yds  ·  Pitch ${pr>0?"+":""}${typeof pr==='number'?pr.toFixed(1):pr}°  ·  Elevation ${elevY>0?"+":""}${elevY} yds  ·  Confidence: ${json.confidence}\n\nElevation auto-filled in Caddy tab.`);
    }catch{setAi("Could not read distance from image. Aim the crosshair at the base of the flagstick and retry.");}
    setAiLoad(false);
  };

  const findGreens=async()=>{
    setHLoad(true);setHErr(null);setHoles([]);setHMsg(null);
    try{
      const pos=await new Promise((res,rej)=>navigator.geolocation.getCurrentPosition(res,rej,{timeout:12000}));
      const{latitude:la,longitude:lo}=pos.coords;
      const q=`[out:json][timeout:15];(way["golf"="green"](around:900,${la},${lo}););out geom tags;`;
      const r=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:`data=${encodeURIComponent(q)}`});
      const d=await r.json();
      const found=(d.elements||[]).filter(e=>e.geometry?.length).map(e=>{
        const lats=e.geometry.map(p=>p.lat),lons=e.geometry.map(p=>p.lon);
        const cLat=lats.reduce((a,b)=>a+b,0)/lats.length,cLon=lons.reduce((a,b)=>a+b,0)/lons.length;
        return{id:e.id,num:e.tags?.ref||null,par:e.tags?.par||null,distY:Math.round(hav(la,lo,cLat,cLon)*1.094)};
      }).sort((a,b)=>a.distY-b.distY).slice(0,8);
      if(!found.length)setHErr("No greens found nearby. Use two-point GPS or enter distance manually.");
      setHoles(found);
    }catch(e){setHErr(e.code===1?"Location denied":"Could not load course data");}
    setHLoad(false);
  };

  const markBall=()=>navigator.geolocation.getCurrentPosition(
    p=>{setBallPos({lat:p.coords.latitude,lon:p.coords.longitude});setHMsg("Ball marked — walk to the pin and tap Mark Pin.");},
    ()=>setHMsg("Location access required")
  );

  const markPin=()=>{
    if(!ballPos){setHMsg("Mark ball position first");return;}
    navigator.geolocation.getCurrentPosition(
      p=>{
        const dy=Math.round(hav(ballPos.lat,ballPos.lon,p.coords.latitude,p.coords.longitude)*1.094);
        setDist(dy);setRec(null);setBallPos(null);setHoles([]);setHMsg(`Distance set: ${dy} yards`);
      },
      ()=>setHMsg("Location access required")
    );
  };

  const isIOS=typeof DeviceOrientationEvent?.requestPermission==='function';
  const TABS=[{id:"caddy",l:"Caddy"},{id:"weather",l:"Weather"},{id:"camera",l:"Camera"},{id:"bag",l:"Bag"}];

  return(
    <div style={{background:B,minHeight:"100vh",color:TX,fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",maxWidth:520,margin:"0 auto"}}>

      <div style={{padding:"16px 16px 12px",borderBottom:`1px solid ${D}`,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div>
          <div style={{fontSize:20,fontWeight:600,color:A2,letterSpacing:"-0.02em"}}>Caddy</div>
          <div style={{fontSize:10,color:G,letterSpacing:"0.07em",textTransform:"uppercase"}}>AI Golf Assistant</div>
        </div>
        <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:4}}>
          {wLoad?<div style={{fontSize:12,color:G}}>Locating...</div>
          :wx?<><div style={{fontSize:14,fontWeight:500,fontVariantNumeric:"tabular-nums"}}>{wx.temp.toFixed(1)}°C · {mpsToMph(wx.wspd)}mph</div>
              <div style={{fontSize:11,color:G}}>{wLabel(wx.wdir)} · {wx.hum}% RH</div></>
          :<div style={{fontSize:12,color:ER,maxWidth:130,textAlign:"right"}}>{wErr??"No weather"}</div>}
          <button onClick={signOut} style={{background:"transparent",border:`1px solid ${D}`,borderRadius:5,color:G,fontSize:10,cursor:"pointer",padding:"2px 7px"}}>Sign out</button>
        </div>
      </div>

      <div style={{display:"flex",background:S,borderBottom:`1px solid ${D}`}}>
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} style={{
            flex:1,padding:"12px 0",background:"transparent",border:"none",
            borderBottom:`2px solid ${tab===t.id?A:"transparent"}`,
            color:tab===t.id?A2:G,cursor:"pointer",fontSize:13,fontWeight:tab===t.id?500:400,transition:"all 0.15s"
          }}>{t.l}</button>
        ))}
      </div>

      <div style={{padding:16}}>

        {tab==="caddy"&&(
          <div style={{display:"flex",flexDirection:"column",gap:14}}>
            <Crd>
              <Lbl c="Distance to pin"/>
              <div style={{display:"flex",gap:8,marginBottom:10}}>
                <button onClick={findGreens} disabled={hLoad} style={{flex:1,padding:"10px",borderRadius:8,background:A+'13',border:`1px solid ${A+'44'}`,color:A2,cursor:"pointer",fontSize:13,fontWeight:500,opacity:hLoad?0.6:1}}>
                  {hLoad?"Searching...":"Find Nearest Green"}
                </button>
                <button onClick={ballPos?markPin:markBall} style={{flex:1,padding:"10px",borderRadius:8,
                  background:ballPos?W+'13':'transparent',border:`1px solid ${ballPos?W+'55':D}`,color:ballPos?W:M,cursor:"pointer",fontSize:13}}>
                  {ballPos?"Mark Pin":"Mark Ball"}
                </button>
              </div>
              {hMsg&&<div style={{fontSize:12,color:ballPos?W:A2,marginBottom:8,padding:"6px 10px",background:ballPos?W+'10':A+'10',borderRadius:6}}>{hMsg}</div>}
              {hErr&&<div style={{fontSize:12,color:ER,marginBottom:8}}>{hErr}</div>}
              {holes.length>0&&(
                <div style={{display:"flex",flexDirection:"column",gap:6,marginBottom:12}}>
                  <div style={{fontSize:10,color:G,marginBottom:2,textTransform:"uppercase",letterSpacing:"0.07em"}}>Tap to auto-fill distance</div>
                  {holes.map(h=>(
                    <button key={h.id} onClick={()=>{setDist(h.distY);setRec(null);setHoles([]);setHMsg(`Distance set: ${h.distY} yards`);}}
                      style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 12px",borderRadius:8,background:S,border:`1px solid ${D}`,color:TX,cursor:"pointer",width:"100%",textAlign:"left"}}>
                      <span style={{fontSize:13}}><span style={{color:A2,fontWeight:500}}>{h.num?`Hole ${h.num}`:"Green"}</span>{h.par&&<span style={{fontSize:11,color:G,marginLeft:8}}>Par {h.par}</span>}</span>
                      <span style={{fontSize:16,fontWeight:600,fontVariantNumeric:"tabular-nums"}}>{h.distY}<span style={{fontSize:11,color:G,marginLeft:2}}>y</span></span>
                    </button>
                  ))}
                </div>
              )}
              <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:10}}>
                <input type="range" min={5} max={320} value={dist} step={1} onChange={e=>{setDist(e.target.value);setRec(null);}} style={{flex:1}}/>
                <div style={{fontSize:26,fontWeight:600,color:A2,minWidth:72,textAlign:"right",fontVariantNumeric:"tabular-nums"}}>{dist}<span style={{fontSize:13,color:M,marginLeft:3}}>yds</span></div>
              </div>
              <input type="number" value={dist} min={5} max={320} onChange={e=>{setDist(e.target.value);setRec(null);}}
                style={{width:"100%",padding:"9px 12px",borderRadius:8,border:`1px solid ${D}`,background:S,color:TX,fontSize:15,fontVariantNumeric:"tabular-nums"}}/>
            </Crd>

            <Crd>
              <Lbl c="Lie"/>
              <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
                {LIES.map(l=><Chip key={l} active={lie===l} onClick={()=>{setLie(l);setRec(null);}}>{l}</Chip>)}
              </div>
            </Crd>

            <Crd>
              <Lbl c="Wind direction (relative to target)"/>
              <div style={{display:"flex",flexWrap:"wrap",gap:7,marginBottom:10}}>
                {WINDS.map(w=><Chip key={w} active={wind===w} onClick={()=>{setWind(w);setRec(null);}}>{w}</Chip>)}
              </div>
              {wx&&<div style={{fontSize:12,color:G,paddingTop:8,borderTop:`1px solid ${D}`}}>Live: {mpsToMph(wx.wspd)}mph from {wLabel(wx.wdir)} ({Math.round(wx.wdir)}°)</div>}
            </Crd>

            <Crd>
              <Lbl c="Elevation change"/>
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
                <span style={{fontSize:11,color:G,minWidth:28}}>−30</span>
                <input type="range" min={-30} max={30} value={elev} step={1} onChange={e=>{setElev(e.target.value);setRec(null);}} style={{flex:1}}/>
                <span style={{fontSize:11,color:G,minWidth:28,textAlign:"right"}}>+30</span>
                <div style={{fontSize:15,fontWeight:500,fontVariantNumeric:"tabular-nums",minWidth:58,textAlign:"right",color:Number(elev)>0?W:Number(elev)<0?IN:G}}>
                  {Number(elev)>0?"+":""}{elev} yds
                </div>
              </div>
              <div style={{textAlign:"center",fontSize:11,color:G,marginBottom:8}}>{Number(elev)>0?"Uphill":Number(elev)<0?"Downhill":"Level"}</div>
              <button onClick={()=>{setTab("camera");setMode("elevation");}} style={{width:"100%",padding:"8px",borderRadius:8,background:"transparent",border:`1px solid ${D}`,color:M,cursor:"pointer",fontSize:12}}>
                Measure elevation with camera
              </button>
            </Crd>

            <button onClick={()=>setRec(calcRec(dist,bag,wx,lie,elev,wind))}
              style={{width:"100%",padding:"15px",borderRadius:12,background:A,border:"none",color:"#031a06",fontSize:15,fontWeight:600,cursor:"pointer"}}>
              Get Recommendation
            </button>

            {rec&&(
              <Crd sx={{borderColor:A+"55",background:A+"07"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:16}}>
                  <div>
                    <div style={{fontSize:40,fontWeight:700,color:A2,letterSpacing:"-0.02em",lineHeight:1}}>{rec.club}</div>
                    <div style={{fontSize:12,color:M,marginTop:5}}>{rec.clubDist}y carry · ~{Math.round(rec.clubDist*1.1)}y total</div>
                  </div>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:30,fontWeight:600,fontVariantNumeric:"tabular-nums"}}>{rec.adjDist}</div>
                    <div style={{fontSize:11,color:G}}>adjusted yds</div>
                  </div>
                </div>
                {(rec.wAdj!==0||rec.tAdj!==0||rec.alt)&&(
                  <div style={{display:"flex",gap:7,flexWrap:"wrap",marginBottom:12}}>
                    {rec.wAdj!==0&&<span style={{fontSize:12,padding:"3px 9px",borderRadius:6,background:W+"22",color:W}}>Wind {rec.wAdj>0?"+":""}{rec.wAdj}y</span>}
                    {rec.tAdj!==0&&<span style={{fontSize:12,padding:"3px 9px",borderRadius:6,background:IN+"22",color:IN}}>Temp {rec.tAdj>0?"+":""}{rec.tAdj}y</span>}
                    {rec.alt&&<span style={{fontSize:12,padding:"3px 9px",borderRadius:6,background:D,color:M}}>Alt: {rec.alt.club}</span>}
                  </div>
                )}
                {rec.tips.length>0&&(
                  <div style={{borderTop:`1px solid ${D}`,paddingTop:12,display:"flex",flexDirection:"column",gap:8}}>
                    {rec.tips.map((tip,i)=>(
                      <div key={i} style={{fontSize:13,color:M,display:"flex",gap:8,lineHeight:1.5}}>
                        <span style={{color:A,flexShrink:0}}>—</span>{tip}
                      </div>
                    ))}
                  </div>
                )}
              </Crd>
            )}
          </div>
        )}

        {tab==="weather"&&(
          <div style={{display:"flex",flexDirection:"column",gap:14}}>
            {wLoad&&<div style={{textAlign:"center",padding:40,color:M,fontSize:14}}>Fetching conditions...</div>}
            {wErr&&!wLoad&&<Crd><div style={{color:ER,marginBottom:12}}>{wErr}</div><button onClick={fetchWx} style={{padding:"9px 18px",borderRadius:8,background:A,border:"none",color:"#031a06",cursor:"pointer",fontSize:13,fontWeight:500}}>Retry</button></Crd>}
            {wx&&!wLoad&&<>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                <MBx label="Temperature"    val={`${wx.temp.toFixed(1)}°C`}   sub={`${cToF(wx.temp).toFixed(1)}°F`}/>
                <MBx label="Feels Like"     val={`${wx.feels.toFixed(1)}°C`}  sub={`${cToF(wx.feels).toFixed(1)}°F`}/>
                <MBx label="Wind Speed"     val={`${mpsToMph(wx.wspd)} mph`}  sub={`${wx.wspd.toFixed(1)} m/s`} col={mpsToMph(wx.wspd)>15?W:TX}/>
                <MBx label="Wind Direction" val={wLabel(wx.wdir)}              sub={`${Math.round(wx.wdir)}°`}/>
                <MBx label="Humidity"       val={`${wx.hum}%`}                sub="relative humidity"/>
                <MBx label="Pressure"       val={`${wx.pres.toFixed(0)} hPa`} sub="barometric"/>
              </div>
              <button onClick={fetchWx} style={{padding:"11px",borderRadius:10,background:"transparent",border:`1px solid ${D}`,color:M,cursor:"pointer",fontSize:13}}>Refresh Conditions</button>
            </>}
          </div>
        )}

        {tab==="camera"&&(
          <div style={{display:"flex",flexDirection:"column",gap:14}}>
            <Crd>
              <Lbl c="Mode"/>
              <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
                <Chip active={mode==="green"} onClick={()=>{setMode("green");setCap(null);setAi(null);setElevRes(null);}} sx={{flex:1,textAlign:"center"}}>Green Read</Chip>
                <Chip active={mode==="yardage"} onClick={()=>{setMode("yardage");setCap(null);setAi(null);setElevRes(null);}} sx={{flex:1,textAlign:"center"}}>Yardage</Chip>
                <Chip active={mode==="elevation"} onClick={()=>{setMode("elevation");setCap(null);setAi(null);setElevRes(null);}} sx={{flex:"1 1 100%",textAlign:"center"}}>Elevation Meter</Chip>
              </div>
              <div style={{marginTop:10,fontSize:12,color:G}}>
                {mode==="green"?"Aim at putting surface — AI reads break, slope, and speed"
                :mode==="yardage"?"Aim at flag — AI estimates distance and recommends shot"
                :"Aim crosshair at base of flag — tilt + distance in one snap"}
              </div>
            </Crd>

            {mode==="elevation"&&isIOS&&!orientOk&&(
              <Crd sx={{borderColor:W+"55",background:W+"0a"}}>
                <div style={{fontSize:13,color:W,marginBottom:10}}>Tilt sensor permission required.</div>
                {orientErr
                  ?<div style={{fontSize:12,color:ER}}>Permission denied. Enter elevation manually in Caddy tab.</div>
                  :<button onClick={requestOrientPerm} style={{width:"100%",padding:"10px",borderRadius:8,background:W,border:"none",color:"#1a0f00",cursor:"pointer",fontSize:13,fontWeight:500}}>Allow Tilt Sensor</button>
                }
              </Crd>
            )}

            <div style={{position:"relative",background:"#000",borderRadius:14,overflow:"hidden",border:`1px solid ${D}`,minHeight:220,display:"flex",alignItems:"center",justifyContent:"center"}}>
              <video ref={vidRef} playsInline muted style={{width:"100%",display:stream?"block":"none"}}/>
              <canvas ref={cvsRef} style={{display:"none"}}/>
              {cap&&<img src={cap} alt="captured" style={{width:"100%"}}/>}
              {!stream&&!cap&&<div style={{padding:30,textAlign:"center",color:G}}><div style={{fontSize:13}}>Camera inactive</div><div style={{fontSize:11,marginTop:4}}>Tap below to start</div></div>}
              {mode==="elevation"&&stream&&(
                <svg style={{position:"absolute",top:0,left:0,width:"100%",height:"100%",pointerEvents:"none"}} viewBox="0 0 100 100" preserveAspectRatio="none">
                  <line x1="50" y1="0" x2="50" y2="43" stroke={A} strokeWidth="0.5" opacity="0.9"/>
                  <line x1="50" y1="57" x2="50" y2="100" stroke={A} strokeWidth="0.5" opacity="0.9"/>
                  <line x1="0" y1="50" x2="43" y2="50" stroke={A} strokeWidth="0.5" opacity="0.9"/>
                  <line x1="57" y1="50" x2="100" y2="50" stroke={A} strokeWidth="0.5" opacity="0.9"/>
                  <circle cx="50" cy="50" r="6" fill="none" stroke={A} strokeWidth="0.8"/>
                  <circle cx="50" cy="50" r="1.2" fill={A}/>
                  <path d="M10 18 L10 10 L18 10" fill="none" stroke={A} strokeWidth="0.9" opacity="0.7"/>
                  <path d="M82 18 L82 10 L90 10" fill="none" stroke={A} strokeWidth="0.9" opacity="0.7"/>
                  <path d="M10 82 L10 90 L18 90" fill="none" stroke={A} strokeWidth="0.9" opacity="0.7"/>
                  <path d="M82 82 L82 90 L90 90" fill="none" stroke={A} strokeWidth="0.9" opacity="0.7"/>
                </svg>
              )}
              {mode==="elevation"&&stream&&pitch!==null&&(
                <div style={{position:"absolute",bottom:12,left:"50%",transform:"translateX(-50%)",background:"rgba(0,0,0,0.78)",padding:"5px 16px",borderRadius:20,color:A2,fontSize:13,fontWeight:500,fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap"}}>
                  {pitch>0?"+":""}{pitch.toFixed(1)}° &nbsp; {pitch>1.5?"uphill":pitch<-1.5?"downhill":"level"}
                </div>
              )}
            </div>

            <div style={{display:"flex",gap:10}}>
              {!stream&&!cap&&<button onClick={startCam} style={{flex:1,padding:"13px",borderRadius:10,background:A,border:"none",color:"#031a06",fontSize:14,fontWeight:600,cursor:"pointer"}}>Open Camera</button>}
              {stream&&<>
                <button onClick={capture} style={{flex:2,padding:"13px",borderRadius:10,background:A,border:"none",color:"#031a06",fontSize:14,fontWeight:600,cursor:"pointer"}}>
                  {mode==="elevation"?"Capture + Measure":"Capture + Analyze"}
                </button>
                <button onClick={stopCam} style={{flex:1,padding:"13px",borderRadius:10,background:"transparent",border:`1px solid ${D}`,color:M,fontSize:13,cursor:"pointer"}}>Cancel</button>
              </>}
              {cap&&!aiLoad&&<>
                <button onClick={startCam} style={{flex:1,padding:"13px",borderRadius:10,background:"transparent",border:`1px solid ${A}`,color:A,fontSize:13,cursor:"pointer"}}>Retake</button>
                <button onClick={()=>mode==="elevation"?doElevAnalysis(cap,pitchRef.current):doAnalysis(cap)}
                  style={{flex:2,padding:"13px",borderRadius:10,background:S,border:`1px solid ${D}`,color:M,fontSize:13,cursor:"pointer"}}>Re-analyze</button>
              </>}
            </div>

            {aiLoad&&<Crd><div style={{textAlign:"center",color:M,padding:"10px 0",fontSize:14}}>Analyzing...</div></Crd>}
            {ai&&!aiLoad&&(
              <Crd sx={{borderColor:A+"44"}}>
                <Lbl c={mode==="green"?"Green Read":mode==="elevation"?"Elevation Result":"Distance + Shot"}/>
                <div style={{fontSize:13,color:TX,lineHeight:1.75,whiteSpace:"pre-wrap"}}>{ai}</div>
                {elevRes&&(
                  <>
                    <div style={{display:"flex",gap:8,marginTop:14}}>
                      {[{l:"Distance",v:`${elevRes.distY}y`},{l:"Pitch",v:`${elevRes.pitchDeg>0?"+":""}${typeof elevRes.pitchDeg==='number'?elevRes.pitchDeg.toFixed(1):elevRes.pitchDeg}°`},{l:"Elevation",v:`${elevRes.elevY>0?"+":""}${elevRes.elevY}y`,col:elevRes.elevY>0?W:elevRes.elevY<0?IN:M}].map(it=>(
                        <div key={it.l} style={{flex:1,background:S,borderRadius:8,padding:"8px",textAlign:"center"}}>
                          <div style={{fontSize:10,color:G,marginBottom:4}}>{it.l}</div>
                          <div style={{fontSize:16,fontWeight:600,color:it.col??A2,fontVariantNumeric:"tabular-nums"}}>{it.v}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{marginTop:10,fontSize:12,color:A,textAlign:"center",padding:"6px",background:A+"0d",borderRadius:6}}>Elevation auto-filled — go to Caddy tab</div>
                  </>
                )}
              </Crd>
            )}
          </div>
        )}

        {tab==="bag"&&(
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <div style={{fontSize:13,color:M,marginBottom:4,lineHeight:1.6}}>Enter your typical carry distances. Every recommendation is calculated from these.</div>
            {bag.map((item,i)=>(
              <Crd key={item.club} sx={{padding:"12px 14px"}}>
                <div style={{display:"flex",alignItems:"center",gap:12}}>
                  <div style={{fontSize:14,fontWeight:500,color:A2,minWidth:76}}>{item.club}</div>
                  <input type="range" min={30} max={330} step={5} value={item.dist}
                    onChange={e=>{const nb=[...bag];nb[i]={...item,dist:+e.target.value};setBag(nb);setRec(null);}} style={{flex:1}}/>
                  <div style={{display:"flex",alignItems:"center",gap:4}}>
                    <input type="number" value={item.dist} min={30} max={330}
                      onChange={e=>{const nb=[...bag];nb[i]={...item,dist:+e.target.value||0};setBag(nb);setRec(null);}}
                      style={{width:54,padding:"5px 6px",borderRadius:6,border:`1px solid ${D}`,background:S,color:TX,fontSize:13,textAlign:"center",fontVariantNumeric:"tabular-nums"}}/>
                    <span style={{fontSize:11,color:G}}>y</span>
                  </div>
                </div>
              </Crd>
            ))}
            <button onClick={()=>{setBag(DEFAULT_BAG);setRec(null);}} style={{marginTop:8,padding:"11px",borderRadius:10,background:"transparent",border:`1px solid ${D}`,color:M,cursor:"pointer",fontSize:13}}>Reset to Defaults</button>
          </div>
        )}

      </div>
    </div>
  );
}
