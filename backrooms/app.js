const SUPABASE_URL = "https://azfwtsnjkqsodnggqtbq.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF6Znd0c25qa3Fzb2RuZ2dxdGJxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNzMzOTgsImV4cCI6MjExMTc0OTM5OH0.T2qPOnqOjNOYj7FZJhejERRyxhBCcPd-eaFulVf-T6g";
let THREE = null, supabase = null, librariesPromise = null;
async function ensureLibraries(){
  if(THREE && supabase) return true;
  if(!librariesPromise){
    const importWithFallback=async(primary,backup)=>{
      try{return await import(primary);}
      catch(firstError){
        console.warn("Primary CDN unavailable, trying fallback:",firstError);
        return await import(backup);
      }
    };
    librariesPromise=Promise.all([
      importWithFallback("https://esm.sh/three@0.164.1","https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js"),
      importWithFallback("https://esm.sh/@supabase/supabase-js@2?bundle","https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")
    ]).then(([three,supa])=>{
      THREE=three;
      supabase=supa.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
      return true;
    }).catch(error=>{
      librariesPromise=null;
      throw new Error("ゲーム用ライブラリを読み込めません。ネットワークや広告ブロック設定を確認してください。 ("+(error?.message||error)+")");
    });
  }
  return librariesPromise;
}
const $ = id => document.getElementById(id);
const pages = ["title","mode","characters","stages","multiplayer","lobby"];
const stageNames = {
 "level-0":"LEVEL 0 / THE LOBBY",
 "level-!":"LEVEL ! / RUN FOR YOUR LIFE",
 "level-1":"LEVEL 1 / HABITABLE ZONE",
 "level-2":"LEVEL 2 / PIPE DREAMS",
 "level-37":"LEVEL 37 / THE POOLROOMS"
};
const characterNames = {mika:"MIKA",ren:"REN",yui:"YUI"};
const STAGE_ORDER=["level-0","level-!","level-1","level-2","level-37"];
function getNextStageId(stage){const index=STAGE_ORDER.indexOf(stage);return index>=0&&index<STAGE_ORDER.length-1?STAGE_ORDER[index+1]:null;}
let user = null, username = "SURVIVOR", authMode = "login", selectedCharacter = "mika";
let selectedStage = "level-0", activeServer = null, isHost = false, realtimeChannel = null, gameMode = "solo";
let renderer, scene, camera, clock, game = null, gameActive = false, quality = localStorage.getItem("br_quality") || (((navigator.deviceMemory&&navigator.deviceMemory<=4)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4))?"low":"medium");
let yaw = 0, pitch = 0, mouseDrag = false, lastPointer = null, settings = {sensitivity:Number(localStorage.getItem("br_sensitivity")||1),audio:localStorage.getItem("br_audio")!=="off"};
let audioCtx = null, ambientGain = null, ambientOsc = null, lastFrame = performance.now(), fpsAverage = 60, lowFpsTime = 0, lobbyHeartbeatTimer = null, threatBeatTimer = 0;
const keys = Object.create(null), remotes = new Map();
const RUN_SONG_BPM=158;
const RUN_SONG_BEAT_MS=60000/RUN_SONG_BPM;
let runTrackWidget=null,runTrackApiPromise=null,runTrackWidgetBound=false,runTrackWidgetReady=false,runTrackWidgetFailed=false,runTrackWidgetReadyTimer=null;
let runWaveformSamples=null,runWaveformLoading=false;
function loadRunTrackWaveform(){
  if(runWaveformSamples||runWaveformLoading||!runTrackWidgetReady||!runTrackWidget)return;
  runWaveformLoading=true;
  try{
    runTrackWidget.getCurrentSound(sound=>{
      const url=sound?.waveform_url;
      if(!url){runWaveformLoading=false;return;}
      const img=new Image();img.crossOrigin="anonymous";
      img.onload=()=>{
        try{
          const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
          const width=Math.min(2048,Math.max(256,img.naturalWidth||img.width));
          const height=Math.min(256,Math.max(32,img.naturalHeight||img.height));
          canvas.width=width;canvas.height=height;ctx.drawImage(img,0,0,width,height);
          const pixels=ctx.getImageData(0,0,width,height).data,raw=new Float32Array(width);
          for(let x=0;x<width;x++){
            let occupied=0,energy=0;
            for(let y=0;y<height;y++){
              const k=(y*width+x)*4,a=pixels[k+3]/255;
              if(a>.12){occupied++;energy+=a;}
            }
            raw[x]=Math.max(occupied/height,energy/height);
          }
          const sorted=Array.from(raw).sort((a,b)=>a-b),scale=Math.max(.025,sorted[Math.floor(sorted.length*.94)]||0);
          runWaveformSamples=Array.from(raw,v=>Math.min(1,v/scale));
        }catch(error){runWaveformSamples=null;}
        runWaveformLoading=false;
      };
      img.onerror=()=>{runWaveformLoading=false;};
      img.src=url;
    });
  }catch(error){runWaveformLoading=false;}
}
function getRunWaveformLevel(progress){
  if(!runWaveformSamples?.length)return null;
  const samples=runWaveformSamples,n=samples.length,center=Math.max(0,Math.min(n-1,Math.floor(progress*(n-1))));
  const radius=Math.max(2,Math.floor(n*.009));
  let sum=0,peak=0,count=0;
  for(let i=Math.max(0,center-radius);i<=Math.min(n-1,center+radius);i++){sum+=samples[i];peak=Math.max(peak,samples[i]);count++;}
  return Math.min(1,Math.max(sum/Math.max(1,count)*1.7,peak*.72));
}

const toast = (message, ms=2800) => {
  const el=$("toast"); el.textContent=message; el.classList.remove("hidden");
  clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.add("hidden"),ms);
};
function showPage(name){
  pages.forEach(p=>$("page-"+p)?.classList.toggle("hidden",p!==name));
  $("shell").classList.remove("hidden");
}
function showAuth(){ $("auth-view").classList.remove("hidden"); $("shell").classList.add("hidden"); }
function showShell(){ $("auth-view").classList.add("hidden"); $("shell").classList.remove("hidden"); }
function setAuthMode(mode){
  authMode=mode;
  document.querySelectorAll("[data-auth-tab]").forEach(b=>b.classList.toggle("active",b.dataset.authTab===mode));
  $("auth-submit").innerHTML=(mode==="login"?"ログイン":"アカウントを作成")+" <span>→</span>";
  $("auth-password").autocomplete=mode==="login"?"current-password":"new-password";
  $("auth-error").textContent="";
}
document.querySelectorAll("[data-auth-tab]").forEach(b=>b.addEventListener("click",()=>setAuthMode(b.dataset.authTab)));
async function authRequest(action, name, password){
  const res=await fetch(SUPABASE_URL+"/functions/v1/backrooms-auth",{
    method:"POST",headers:{"Content-Type":"application/json","apikey":SUPABASE_KEY},
    body:JSON.stringify({action:action==="register"?"signup":"login",username:name,password})
  });
  const data=await res.json().catch(()=>({error:"認証サーバーから応答を取得できませんでした。"}));
  if(!res.ok)throw new Error(data.error||"認証に失敗しました。");
  if(!data.session?.access_token||!data.session?.refresh_token)throw new Error("ログインセッションを受け取れませんでした。");
  return data;
}
async function finishLogin(data){
  await ensureLibraries();
  const {data:sessionData,error}=await supabase.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  if(error)throw error;
  user=sessionData.session.user; username=user.user_metadata?.username||data.session.user?.user_metadata?.username||"SURVIVOR";
  localStorage.setItem("br_trusted_device","1");
  localStorage.setItem("br_trusted_name",username);
  await ensureProfile();
  $("user-pill").textContent=username;
  showShell(); showPage("title");
  toast("認証しました。この端末を信頼済みとして登録しました。");
}
async function ensureProfile(){
  if(!user)return;
  const name=(username||user.user_metadata?.username||"Survivor").trim().slice(0,20);
  const {error}=await supabase.from("backrooms_profiles").upsert({user_id:user.id,username:name,character_id:selectedCharacter},{onConflict:"user_id"});
  if(error)console.warn("profile sync:",error.message);
}
$("auth-form").addEventListener("submit",async e=>{
  e.preventDefault(); const name=$("auth-username").value.trim(),password=$("auth-password").value;
  if(!/^[\p{L}\p{N}_-]{3,20}$/u.test(name)){$("auth-error").textContent="ユーザー名は3〜20文字。日本語・英数字・_・- が使えます。";return;}
  if(password.length<8){$("auth-error").textContent="パスワードは8文字以上にしてください。";return;}
  const button=$("auth-submit"); button.disabled=true; button.textContent="接続中...";
  $("auth-error").textContent="";
  try{await ensureLibraries();const data=await authRequest(authMode,name,password);await finishLogin(data);}
  catch(err){$("auth-error").textContent=err.message||"接続できませんでした。";}
  finally{button.disabled=false;button.innerHTML=(authMode==="login"?"ログイン":"アカウントを作成")+" <span>→</span>";}
});
$("logout").addEventListener("click",async()=>{
  if(activeServer)await leaveRoom(false);
  await supabase.auth.signOut(); user=null; username="SURVIVOR";
  localStorage.removeItem("br_trusted_device");localStorage.removeItem("br_trusted_name");
  showAuth();setAuthMode("login");toast("ログアウトしました。");
});
async function restoreSession(){
  try{
    const {data}=await supabase.auth.getSession();
    if(data.session && localStorage.getItem("br_trusted_device")==="1"){
      user=data.session.user;username=user.user_metadata?.username||localStorage.getItem("br_trusted_name")||"SURVIVOR";
      await ensureProfile();$("user-pill").textContent=username;showShell();showPage("title");return;
    }
  }catch(e){console.warn(e);}
  showAuth();
}
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>{
  const target=b.dataset.go;
  if(b.dataset.mode==="solo"){gameMode="solo";showPage("stages");return;}
  if(target==="characters")gameMode="solo";
  showPage(target);
  if(target==="multiplayer")refreshServers();
}));
document.querySelectorAll("[data-stage]").forEach(b=>b.addEventListener("click",()=>{
  selectedStage=b.dataset.stage;
  document.querySelectorAll("[data-stage]").forEach(x=>x.classList.toggle("selected",x===b));
  const runStage=selectedStage==="level-!";
  const intro=$("page-characters")?.querySelector(".subline");
  if(intro)intro.textContent=runStage?"LEVEL ! ではキャラクタースキルを無効化。スタミナ制限なしで走り続け、音楽に合わせて速度が変化します。":"それぞれの生存者は異なる特性を持つ。能力は探索中に Q キーで使用できる。";
  document.querySelectorAll(".character-skill").forEach(label=>{
    if(!label.dataset.originalText)label.dataset.originalText=label.textContent;
    label.textContent=runStage?"DISABLED // LEVEL !":label.dataset.originalText;
  });
}));
$("stage-continue").addEventListener("click",()=>showPage("characters"));
document.querySelectorAll("[data-character]").forEach(b=>b.addEventListener("click",()=>{
  selectedCharacter=b.dataset.character;
  document.querySelectorAll("[data-character]").forEach(x=>x.classList.toggle("active",x===b));
}));
$("solo-start").addEventListener("click",async()=>{
  gameMode="solo";await ensureProfile();startGame(selectedStage,false);
});
$("settings-open").addEventListener("click",()=>{
  $("quality").value=quality;$("sensitivity").value=settings.sensitivity;$("audio-toggle").checked=settings.audio;
  $("threat-level").value=localStorage.getItem("br_threat")||"normal";
  renderPerformanceToggle();
  $("settings-modal").classList.remove("hidden");
});
$("hud-performance-toggle")?.addEventListener("click",togglePerformanceMode);
$("performance-mode-button")?.addEventListener("click",togglePerformanceMode);
$("settings-close").addEventListener("click",()=>{
  quality=$("quality").value;settings.sensitivity=Number($("sensitivity").value);settings.audio=$("audio-toggle").checked;
  const threat=$("threat-level").value||"normal";localStorage.setItem("br_threat",threat);
  if(game)game.threatScale=threat==="casual"?.82:threat==="nightmare"?1.4:1;
  localStorage.setItem("br_quality",quality);localStorage.setItem("br_sensitivity",settings.sensitivity);localStorage.setItem("br_audio",settings.audio?"on":"off");
  $("settings-modal").classList.add("hidden");applyQuality();renderPerformanceToggle();
  syncFlashlightQuality();
  if(!settings.audio)stopAmbient();else if(gameActive)startAmbient();toast("設定を保存しました。");
});
$("settings-modal").addEventListener("click",e=>{if(e.target===$("settings-modal"))$("settings-modal").classList.add("hidden");});
$("servers-refresh").addEventListener("click",refreshServers);
$("server-create").addEventListener("click",createServer);
$("lobby-start").addEventListener("click",startHostedGame);
$("lobby-leave").addEventListener("click",()=>leaveRoom(true));
$("result-retry").addEventListener("click",()=>{
  $("game-result").classList.add("hidden");
  startGame(game?.stage||selectedStage,!!activeServer);
});
$("result-next").addEventListener("click",advanceToNextStage);
$("result-exit").addEventListener("click",async()=>{
  $("game-result").classList.add("hidden");
  if(activeServer){await leaveRoom(true);return;}
  game=null;gameActive=false;gamePaused=false;restoreMenuScene();showShell();showPage("mode");
});

async function refreshServers(){
  const box=$("server-list");box.innerHTML='<div class="empty-state">サーバー情報を取得しています...</div>';
  const {data,error}=await supabase.from("backrooms_servers").select("*").eq("is_public",true).eq("status","waiting").order("created_at",{ascending:false}).limit(80);
  if(error){box.innerHTML='<div class="empty-state">サーバー一覧を読み込めませんでした。<br>通信状態を確認して更新してください。</div>'; $("server-count").textContent=error.message;return;}
  if(!data?.length){box.innerHTML='<div class="empty-state">現在、公開中の待機サーバーはありません。<br>最初のサーバーを作成して、他の探索者を待ちましょう。</div>';$("server-count").textContent="0 PUBLIC SESSIONS";return;}
  const ids=data.map(s=>s.id);
  const {data:members}=await supabase.from("backrooms_members").select("server_id,user_id").in("server_id",ids).gte("last_seen",new Date(Date.now()-120000).toISOString());
  const counts={};(members||[]).forEach(m=>counts[m.server_id]=(counts[m.server_id]||0)+1);
  const liveServers=data.filter(server=>(counts[server.id]||0)>0);
  if(!liveServers.length){box.innerHTML='<div class="empty-state">現在、参加可能な公開サーバーはありません。<br>最初のサーバーを作成して、他の探索者を待ちましょう。</div>';$("server-count").textContent="0 PUBLIC SESSIONS";return;}
  box.innerHTML="";
  liveServers.forEach(server=>{
    const row=document.createElement("div");row.className="server-row";
    const info=document.createElement("div");const strong=document.createElement("strong");strong.textContent=server.name;
    const small=document.createElement("small");small.textContent=(stageNames[server.stage_id]||server.stage_id.toUpperCase())+" · "+(counts[server.id]||0)+"/"+server.max_players+" PLAYERS";
    info.append(strong,small);
    const join=document.createElement("button");join.className="btn";join.textContent="参加する";join.addEventListener("click",()=>joinServer(server));
    row.append(info,join);box.append(row);
  });
  $("server-count").textContent=liveServers.length+" PUBLIC SESSIONS / REALTIME DIRECTORY";
}
async function createServer(){
  const name=$("server-name").value.trim(),stage=$("server-stage").value,max=Number($("server-capacity").value),button=$("server-create");
  if(name.length<3||name.length>32){toast("サーバー名は3〜32文字で入力してください。");return;}
  button.disabled=true;button.textContent="作成中...";
  try{
    const {data,error}=await supabase.rpc("backrooms_create_server",{p_name:name,p_stage:stage,p_max_players:max,p_character:selectedCharacter});
    if(error)throw error;
    activeServer={id:data,name,stage_id:stage,max_players:max,owner_id:user.id,status:"waiting"};
    isHost=true;await openRoomChannel();await updateLobby();showPage("lobby");
    toast("サーバーを作成しました。参加者を待っています。");
  }catch(e){toast("サーバーを作成できませんでした: "+e.message,4200);}
  finally{button.disabled=false;button.textContent="サーバーを作成して待機する →";}
}
async function joinServer(server){
  try{
    const {error}=await supabase.rpc("backrooms_join_server",{p_server:server.id,p_character:selectedCharacter});
    if(error)throw error;
    activeServer=server;isHost=server.owner_id===user.id;await openRoomChannel();await updateLobby();showPage("lobby");
    toast(server.name+" に参加しました。");
  }catch(e){toast("参加できませんでした: "+e.message,3800);refreshServers();}
}
async function openRoomChannel(){
  if(realtimeChannel){await supabase.removeChannel(realtimeChannel);realtimeChannel=null;}
  if(!activeServer||!user)return;
  realtimeChannel=supabase.channel("backrooms-room-"+activeServer.id,{
    config:{broadcast:{self:false},presence:{key:user.id}}
  });
  realtimeChannel
    .on("broadcast",{event:"position"},({payload})=>receiveRemotePosition(payload))
    .on("broadcast",{event:"run_music_sync"},({payload})=>receiveRunMusicSync(payload))
    .on("broadcast",{event:"stage_transition"},({payload})=>receiveStageTransition(payload))
    .on("broadcast",{event:"player_state"},({payload})=>handleRemotePlayerState(payload))
    .on("broadcast",{event:"revive_progress"},({payload})=>handleReviveProgress(payload))
    .on("broadcast",{event:"revive_cancel"},({payload})=>handleReviveCancel(payload))
    .on("broadcast",{event:"revive_complete"},({payload})=>handleReviveComplete(payload))
    .on("presence",{event:"sync"},syncPresence)
    .on("postgres_changes",{event:"*",schema:"public",table:"backrooms_missions",filter:"server_id=eq."+activeServer.id},payload=>{
      if(payload.new)applyMissionSnapshot(payload.new);
    })
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"backrooms_servers",filter:"id=eq."+activeServer.id},async payload=>{
      if(payload.new){activeServer.owner_id=payload.new.owner_id;activeServer.status=payload.new.status;activeServer.stage_id=payload.new.stage_id;isHost=payload.new.owner_id===user.id;}
      if(payload.new?.status==="playing"&&!gameActive){await updateLobby();if(!gameActive)startGame(payload.new.stage_id,true);}
      else if(payload.new?.status==="closed")toast("ホストがセッションを終了しました。");
      else updateLobby();
    })
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"backrooms_members",filter:"server_id=eq."+activeServer.id},()=>updateLobby())
    .on("postgres_changes",{event:"DELETE",schema:"public",table:"backrooms_members",filter:"server_id=eq."+activeServer.id},()=>updateLobby())
    .subscribe(async status=>{
      if(status==="SUBSCRIBED"){
        await realtimeChannel.track({user_id:user.id,username,character_id:selectedCharacter,downed:!!game?.downed,online_at:new Date().toISOString()});
        if(lobbyHeartbeatTimer)clearInterval(lobbyHeartbeatTimer);
        lobbyHeartbeatTimer=setInterval(()=>{
          if(!activeServer||!user)return;
          supabase.from("backrooms_members").update({last_seen:new Date().toISOString()}).eq("server_id",activeServer.id).eq("user_id",user.id)
            .then(({error})=>{if(error)console.warn("lobby heartbeat:",error.message);});
        },18000);
        updateLobby();
      }else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"){
        toast("リアルタイム接続が不安定です。再接続を試みています。",3500);
      }
    });
}
async function syncPresence(){
  if(!realtimeChannel)return;
  const state=realtimeChannel.presenceState(),online=new Set(Object.keys(state));
  Object.keys(state).forEach(uid=>{
    if(uid===user?.id)return;
    const p=state[uid]?.[0]||{};
    ensureRemote(uid,p.username||"SURVIVOR",p.character_id||"mika");
    setRemoteDowned(uid,!!p.downed,0,null);
  });
  for(const [uid,remote] of remotes){
    if(!online.has(uid)){
      scene?.remove(remote.group);
      remote.tex?.dispose();
      remote.group.traverse(o=>{o.geometry?.dispose();if(o.material){const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>m.dispose());}});
      remotes.delete(uid);
    }
  }
}
function ensureRemote(uid,name,charId){
  if(!game||!scene||!gameActive)return;
  if(remotes.has(uid))return remotes.get(uid);
  const group=new THREE.Group(),actor=new THREE.Group(),mat=new THREE.MeshStandardMaterial({color:charId==="ren"?0x7b9b9c:charId==="yui"?0xc1b7a0:0x98a67c,roughness:.8});
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.24,.72,3,6),mat);body.position.y=.75;actor.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.19,8,8),new THREE.MeshStandardMaterial({color:0xd0cdbf,roughness:.9}));head.position.y=1.35;actor.add(head);group.add(actor);
  const labelCanvas=document.createElement("canvas");labelCanvas.width=256;labelCanvas.height=64;
  const ctx=labelCanvas.getContext("2d");ctx.fillStyle="rgba(4,7,6,.72)";ctx.fillRect(0,8,256,48);ctx.fillStyle="#e4eadb";ctx.font="24px sans-serif";ctx.textAlign="center";ctx.fillText(String(name).slice(0,18),128,40);
  const tex=new THREE.CanvasTexture(labelCanvas),sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));sprite.position.y=2;sprite.scale.set(2.1,.52,1);group.add(sprite);
  scene.add(group);const entry={group,actor,name,charId,tex,body,nameSprite:sprite,nameCtx:ctx,downed:false,reviveProgress:0,reviveBy:null};remotes.set(uid,entry);return entry;
}
function receiveRemotePosition(p){
  if(!p||p.userId===user?.id||!game)return;
  const r=ensureRemote(p.userId,p.username||"SURVIVOR",p.characterId||"mika");
  if(Number.isFinite(p.x)&&Number.isFinite(p.z)){r.group.position.set(p.x,0,p.z);r.group.rotation.y=Number(p.yaw)||0;}
  if(typeof p.downed==="boolean"&&p.downed!==r.downed)setRemoteDowned(p.userId,p.downed,0,null);
}
async function updateLobby(){
  if(!activeServer)return;
  $("lobby-title").innerHTML=activeServer.name.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))+' <span>'+(isHost?"HOST":"SESSION")+".</span>";
  $("lobby-stage").textContent=stageNames[activeServer.stage_id]||activeServer.stage_id.toUpperCase();
  $("lobby-host").textContent=isHost?username:"HOST SESSION";
  $("lobby-status").textContent=activeServer.status==="playing"?"IN PROGRESS":"WAITING";
  $("lobby-start").classList.toggle("hidden",!isHost);
  const {data:members,error}=await supabase.from("backrooms_members").select("user_id,character_id,last_seen").eq("server_id",activeServer.id).gte("last_seen",new Date(Date.now()-120000).toISOString());
  activeServer.current_players=members?.length||1;
  const ids=(members||[]).map(m=>m.user_id);
  const {data:profiles}=ids.length?await supabase.from("backrooms_profiles").select("user_id,username").in("user_id",ids):{data:[]};
  const names=new Map((profiles||[]).map(p=>[p.user_id,p.username]));
  const list=$("lobby-members");list.innerHTML="";
  (members||[]).forEach(m=>{
    const row=document.createElement("div");row.className="server-row";
    const info=document.createElement("div"),strong=document.createElement("strong"),small=document.createElement("small");
    strong.textContent=names.get(m.user_id)||"SURVIVOR";small.textContent=(m.user_id===activeServer.owner_id?"HOST":"PLAYER")+" · "+(characterNames[m.character_id]||"MIKA");
    info.append(strong,small);const state=document.createElement("span");state.className="eyebrow";state.textContent=m.user_id===user.id?"YOU":"CONNECTED";row.append(info,state);list.append(row);
  });
  if(error)toast("参加者一覧の取得に失敗しました。");
  if(!members?.length)list.innerHTML='<div class="empty-state">接続中のプレイヤーはいません。</div>';
  $("lobby-sub").textContent=isHost?"他の探索者が参加するまで待機できます。準備ができたら開始してください。":"ホストが探索を開始するのを待っています。";
}
async function startHostedGame(){
  if(!activeServer||!isHost)return;
  await updateLobby();
  if(activeServer.stage_id!=="level-!"){
    const {data:mission,error:missionError}=await supabase.rpc("backrooms_init_mission",{p_server:activeServer.id,p_stage:activeServer.stage_id});
    if(missionError){toast("MISSION INIT ERROR // "+missionError.message,4500);return;}
    if(mission)applyMissionSnapshot(mission);
  }
  const {error}=await supabase.rpc("backrooms_start_server",{p_server:activeServer.id});
  if(error){toast("開始できませんでした: "+error.message);return;}
  activeServer.status="playing";if(!gameActive)startGame(activeServer.stage_id,true);
}
function restoreMenuScene(){
  if(camera)camera.children.slice().filter(o=>["playerTorch","playerTorchTarget","playerTorchBeam","playerTorchFill"].includes(o.name)).forEach(o=>camera.remove(o));
  disposeScene();scene=new THREE.Scene();buildMenuWorld();
}
async function leaveRoom(returnToDirectory=true){
  if(lobbyHeartbeatTimer){clearInterval(lobbyHeartbeatTimer);lobbyHeartbeatTimer=null;}
  if(realtimeChannel){await supabase.removeChannel(realtimeChannel);realtimeChannel=null;}
  if(activeServer&&user){await supabase.rpc("backrooms_leave_server",{p_server:activeServer.id}).catch(()=>{});}
  activeServer=null;isHost=false;remotes.clear();gameActive=false;game=null;gamePaused=false;restoreMenuScene();
  $("game-ui").classList.add("hidden");$("game-result").classList.add("hidden");
  if(document.pointerLockElement)document.exitPointerLock();
  showShell();showPage(returnToDirectory?"multiplayer":"title");
  if(returnToDirectory)refreshServers();
}

function makeTexture(base,accent,repeatX=2,repeatY=2){
  const c=document.createElement("canvas");c.width=256;c.height=256;const x=c.getContext("2d");
  x.fillStyle=base;x.fillRect(0,0,256,256);
  for(let i=0;i<5200;i++){const a=Math.random()*.1;x.fillStyle="rgba(0,0,0,"+a+")";x.fillRect(Math.random()*256,Math.random()*256,1+Math.random()*3,1+Math.random()*2);}
  for(let i=0;i<40;i++){x.fillStyle="rgba(255,255,255,"+(Math.random()*.045)+")";x.fillRect(Math.random()*256,0,1,256);}
  x.strokeStyle=accent;x.globalAlpha=.08;x.lineWidth=2;x.strokeRect(2,2,252,252);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeatX,repeatY);t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=Math.min(8,renderer?.capabilities?.getMaxAnisotropy?.()||4);return t;
}
function makeFloorTexture(baseColor=0x6b6242,stage="level-0"){
  const c=document.createElement("canvas");c.width=512;c.height=512;const x=c.getContext("2d");
  const color=new THREE.Color(baseColor),rgb=[Math.round(color.r*255),Math.round(color.g*255),Math.round(color.b*255)];
  x.fillStyle="rgb("+rgb.join(",")+")";x.fillRect(0,0,512,512);
  for(let i=0;i<26000;i++){
    const alpha=.025+Math.random()*.055;
    x.fillStyle=i%2?"rgba(16,13,9,"+alpha+")":"rgba(245,231,194,"+(alpha*.65)+")";
    x.fillRect(Math.random()*512,Math.random()*512,1+Math.random()*5,1);
  }
  for(let gx=0;gx<4;gx++)for(let gy=0;gy<4;gy++){
    x.strokeStyle="rgba(15,14,10,.085)";x.lineWidth=2;x.strokeRect(gx*128+1,gy*128+1,126,126);
    x.strokeStyle="rgba(255,244,213,.045)";x.lineWidth=1;x.strokeRect(gx*128+3,gy*128+3,122,122);
  }
  for(let i=0;i<35;i++){
    const px=Math.random()*512,py=Math.random()*512,r=8+Math.random()*32;
    const stain=x.createRadialGradient(px,py,0,px,py,r);
    stain.addColorStop(0,"rgba(24,20,13,.12)");stain.addColorStop(1,"rgba(24,20,13,0)");
    x.fillStyle=stain;x.fillRect(px-r,py-r,r*2,r*2);
  }
  if(stage==="level-37"){
    x.fillStyle="rgba(167,226,226,.08)";
    for(let i=0;i<12;i++){x.beginPath();x.ellipse(Math.random()*512,Math.random()*512,16+Math.random()*54,5+Math.random()*12,0,0,Math.PI*2);x.fill();}
  }
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=Math.min(8,renderer?.capabilities?.getMaxAnisotropy?.()||4);return t;
}
function makeWallTexture(baseColor=0xb1a66d){
  const c=document.createElement("canvas");c.width=512;c.height=512;const x=c.getContext("2d");
  const col=new THREE.Color(baseColor),rgb=[Math.round(col.r*255),Math.round(col.g*255),Math.round(col.b*255)];
  x.fillStyle="rgb("+rgb.join(",")+")";x.fillRect(0,0,512,512);
  const wash=x.createLinearGradient(0,0,512,0);
  wash.addColorStop(0,"rgba(20,17,10,.17)");wash.addColorStop(.2,"rgba(255,247,214,.055)");
  wash.addColorStop(.52,"rgba(255,250,224,.11)");wash.addColorStop(.82,"rgba(25,20,13,.045)");
  wash.addColorStop(1,"rgba(20,17,10,.15)");x.fillStyle=wash;x.fillRect(0,0,512,512);
  for(let i=0;i<11500;i++){
    const a=.018+Math.random()*.075;
    x.fillStyle=i%3===0?"rgba(255,250,226,"+a+")":"rgba(45,36,22,"+(a*.8)+")";
    x.fillRect(Math.random()*512,Math.random()*512,1+Math.random()*2,1+Math.random()*2);
  }
  for(let i=0;i<18;i++){
    const px=Math.random()*512,py=Math.random()*512,r=12+Math.random()*48;
    const stain=x.createRadialGradient(px,py,1,px,py,r);
    stain.addColorStop(0,"rgba(72,56,31,.13)");stain.addColorStop(1,"rgba(72,56,31,0)");
    x.fillStyle=stain;x.fillRect(px-r,py-r,r*2,r*2);
  }
  x.fillStyle="rgba(49,39,24,.10)";x.fillRect(255,0,2,512);
  x.fillStyle="rgba(255,247,213,.09)";x.fillRect(257,0,1,512);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=Math.min(8,renderer?.capabilities?.getMaxAnisotropy?.()||4);return t;
}
function disposeScene(){
  if(!scene)return;
  scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>{for(const v of Object.values(m)){if(v?.isTexture)v.dispose();}m.dispose();});}});
  scene.clear();remotes.clear();
}
function applyQuality(){
  if(!renderer)return;
  const ratios={high:Math.min(window.devicePixelRatio||1,1.65),medium:Math.min(window.devicePixelRatio||1,1.2),low:Math.min(window.devicePixelRatio||1,.85)};
  renderer.setPixelRatio(ratios[quality]||1);
  renderer.setSize(window.innerWidth,window.innerHeight,false);
  renderer.shadowMap.enabled=quality!=="low";
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
}
function renderPerformanceToggle(){
  const target=$("hud-performance-toggle"),secondary=$("performance-mode-button");
  const lightweight=quality==="low";
  if(target){target.textContent=lightweight?"通常モードへ":"軽量モードへ";target.dataset.mode=lightweight?"light":"normal";target.title=lightweight?"解像度と影の品質を上げる":"描画負荷を下げる";}
  if(secondary){secondary.textContent=lightweight?"通常モードへ切り替える":"軽量モードへ切り替える";}
}
function togglePerformanceMode(){
  quality=quality==="low"?"medium":"low";
  localStorage.setItem("br_quality",quality);
  applyQuality();
  syncFlashlightQuality();
  const selector=$("quality");if(selector)selector.value=quality;
  renderPerformanceToggle();
  toast(quality==="low"?"軽量モードに切り替えました。":"通常モードに切り替えました。");
}
function init3D(){
  const canvas=$("world-canvas");
  try{
    renderer=new THREE.WebGLRenderer({canvas,antialias:quality==="high",powerPreference:"high-performance",alpha:false});
  }catch(e){console.error(e);toast("この端末では3D描画を初期化できませんでした。WebGLを有効にしてください。",6000);return;}
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(72,window.innerWidth/window.innerHeight,.08,180);
  clock=new THREE.Clock();applyQuality();buildMenuWorld();
  window.addEventListener("resize",()=>{if(!renderer||!camera)return;camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();applyQuality();});
}
function buildMenuWorld(){
  disposeScene();scene.background=new THREE.Color(0x161a13);scene.fog=new THREE.Fog(0x171a12,7,42);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:0x625c3f,roughness:.96}));floor.rotation.x=-Math.PI/2;floor.position.y=0;scene.add(floor);
  const wallMat=new THREE.MeshStandardMaterial({color:0xaaa16b,roughness:.92});
  for(let i=0;i<12;i++){
    const z=-i*5;
    for(const x of [-5,5]){const w=new THREE.Mesh(new THREE.BoxGeometry(.35,4.2,5.2),wallMat);w.position.set(x,2,z);scene.add(w);}
    const light=new THREE.Mesh(new THREE.BoxGeometry(1.4,.07,.48),new THREE.MeshStandardMaterial({color:0xe8e4c9,emissive:0xa3a16b,emissiveIntensity:1.2}));light.position.set((i%2?1:-1)*1.2,3.95,z);scene.add(light);
    if(i%2===0){const p=new THREE.PointLight(0xe7dfae,.48,13,2);p.position.set(0,3.3,z);scene.add(p);}
  }
  const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(11,70),new THREE.MeshStandardMaterial({color:0x25271e,roughness:1}));ceiling.rotation.x=Math.PI/2;ceiling.position.set(0,4.1,-25);scene.add(ceiling);
  const ambient=new THREE.HemisphereLight(0xc6c3a5,0x211b12,.68);scene.add(ambient);
  scene.add(camera);
  camera.position.set(0,1.72,10);camera.lookAt(0,1.8,-8);
}
function seededRandom(seedText){
  let seed=2166136261;
  for(const ch of String(seedText)){seed^=ch.charCodeAt(0);seed=Math.imul(seed,16777619);}
  return function(){seed+=0x6D2B79F5;let t=seed;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
function shuffleWith(list,rng){
  for(let i=list.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
  return list;
}
function missionTargets(stage,players=1){
  const extra=Math.max(0,Math.min(7,players)-1);
  const base=stage==="level-0"?5:stage==="level-1"?6:stage==="level-2"?7:stage==="level-37"?6:3;
  return {items:base+extra*2,relays:3+Math.min(3,Math.ceil(extra/2))};
}
function buildMaze(n=21,rng=Math.random){
  const grid=Array.from({length:n},()=>Array(n).fill(1)),stack=[[1,1]];
  grid[1][1]=0;
  while(stack.length){
    const [r,c]=stack[stack.length-1];
    const dirs=shuffleWith([[2,0],[-2,0],[0,2],[0,-2]],rng);
    let carved=false;
    for(const [dr,dc] of dirs){const nr=r+dr,nc=c+dc;if(nr>0&&nc>0&&nr<n-1&&nc<n-1&&grid[nr][nc]===1){grid[r+dr/2][c+dc/2]=0;grid[nr][nc]=0;stack.push([nr,nc]);carved=true;break;}}
    if(!carved)stack.pop();
  }
  // Alternate routes remove the repetitive one-way feel of a perfect maze.
  const loops=[];
  for(let r=2;r<n-2;r++)for(let c=2;c<n-2;c++){
    if(grid[r][c]!==1)continue;
    const neighbors=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dr,dc])=>grid[r+dr][c+dc]===0).length;
    if(neighbors>=2&&rng()<.24)loops.push([r,c]);
  }
  loops.forEach(([r,c])=>grid[r][c]=0);
  // A handful of wider chambers create recognizable spaces between corridors.
  const rooms=Math.max(2,Math.floor(n/9));
  for(let i=0;i<rooms;i++){
    const r=3+2*Math.floor(rng()*Math.max(1,(n-6)/2));
    const c=3+2*Math.floor(rng()*Math.max(1,(n-6)/2));
    for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){
      if(r+dr>0&&c+dc>0&&r+dr<n-1&&c+dc<n-1)grid[r+dr][c+dc]=0;
    }
  }
  return grid;
}
function gridWorld(r,c,n,tile){return {x:(c-(n-1)/2)*tile,z:(r-(n-1)/2)*tile};}
function addMazeSetDressing(grid,openCells,n,tile,rng,stage){
  const panelShell=new THREE.MeshStandardMaterial({color:0x242722,metalness:.48,roughness:.58});
  const panelFace=new THREE.MeshStandardMaterial({color:0x111a18,metalness:.25,roughness:.42,emissive:stage==="level-37"?0x092329:0x16100a,emissiveIntensity:.34});
  const indicatorMat=new THREE.MeshBasicMaterial({color:stage==="level-37"?0x7ce8e2:0xe4bd74});
  const cells=shuffleWith([...openCells],rng);
  const panelCount=Math.min(16,Math.max(5,Math.floor(n*.48)));
  let placed=0;
  for(const [r,c] of cells){
    const dirs=shuffleWith([[0,1],[0,-1],[1,0],[-1,0]],rng);
    const wallDir=dirs.find(([dr,dc])=>r+dr>=0&&c+dc>=0&&r+dr<n&&c+dc<n&&grid[r+dr][c+dc]===1);
    if(!wallDir)continue;
    const [dr,dc]=wallDir,p=gridWorld(r,c,n,tile),group=new THREE.Group();
    const shell=new THREE.Mesh(new THREE.BoxGeometry(.14,.58,.82),panelShell);
    const face=new THREE.Mesh(new THREE.BoxGeometry(.018,.38,.58),panelFace);face.position.set(dc===0?.082:-dc*.082,0,dc===0?dr*.082:0);
    const indicator=new THREE.Mesh(new THREE.BoxGeometry(.025,.08,.24),indicatorMat);
    indicator.position.set(dc===0?.096:-dc*.096,.12,dc===0?dr*.096:0);
    group.add(shell,face,indicator);
    if(dc!==0)group.position.set(p.x+dc*tile/2-dc*.19,2.18,p.z);
    else{group.position.set(p.x,2.18,p.z+dr*tile/2-dr*.19);group.rotation.y=dr*Math.PI/2;}
    scene.add(group);placed++;if(placed>=panelCount)break;
  }
  const cableMat=new THREE.MeshStandardMaterial({color:0x090d0f,metalness:.38,roughness:.72});
  const cableCount=quality==="low"?2:Math.min(8,3+Math.floor(n/7));
  for(let i=0;i<cableCount;i++){
    const cell=cells[(i*7+2)%Math.max(1,cells.length)]||[3,3],p=gridWorld(cell[0],cell[1],n,tile),side=i%2===0?-1:1;
    const curve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(p.x-side*1.4,3.88,p.z-1.5),new THREE.Vector3(p.x-side*.35,3.5,p.z-.25),
      new THREE.Vector3(p.x+side*.55,3.64,p.z+.6),new THREE.Vector3(p.x+side*1.45,3.89,p.z+1.45)
    ]);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve,18,.022,5,false),cableMat));
  }
  const stainCount=quality==="low"?8:Math.min(34,Math.floor(n*.72));
  for(let i=0;i<stainCount;i++){
    const cell=cells[(i*11+5)%Math.max(1,cells.length)]||[2,2],p=gridWorld(cell[0],cell[1],n,tile),radius=.28+rng()*.72;
    const material=new THREE.MeshBasicMaterial({color:stage==="level-37"?0x527c80:stage==="level-2"?0x201713:0x272116,transparent:true,opacity:stage==="level-37"?.09:.075,depthWrite:false,side:THREE.DoubleSide});
    const stain=new THREE.Mesh(new THREE.CircleGeometry(radius,20),material);
    stain.rotation.x=-Math.PI/2;stain.rotation.z=rng()*Math.PI;stain.position.set(p.x,-.047,p.z);scene.add(stain);
  }
  // The room's wallpaper texture supplies age and peeling; avoid loose floating planes.

}
function buildMonster(kind="stalker"){
  const profiles={
    stalker:{body:0x010203,second:0x080b0e,eye:0xff3328,scale:[1.12,1.10,1.12]},
    crawler:{body:0x010405,second:0x081012,eye:0xb8ffe5,scale:[1.38,.72,1.34]},
    warden:{body:0x020102,second:0x0b0708,eye:0xffa24b,scale:[.96,1.34,.96]},
    hollow:{body:0x02020a,second:0x080914,eye:0xa8a1ff,scale:[1.08,1.18,1.08]}
  };
  const profile=profiles[kind]||profiles.stalker,g=new THREE.Group();
  const hide=new THREE.MeshStandardMaterial({color:profile.body,roughness:.99,metalness:0,emissive:0x010203,emissiveIntensity:.12});
  const hide2=new THREE.MeshStandardMaterial({color:profile.second,roughness:.96,metalness:.02,emissive:0x010203,emissiveIntensity:.08});
  const bone=new THREE.MeshStandardMaterial({color:0x171c20,roughness:.94,metalness:.04});
  const detail=new THREE.MeshStandardMaterial({color:0x10171b,roughness:.88,metalness:.08});
  const torso=new THREE.Mesh(new THREE.CapsuleGeometry(kind==="warden"?.34:.29,kind==="hollow"?1.08:1.12,6,10),hide);
  torso.position.set(0,1.12,.02);torso.rotation.x=-.12;g.add(torso);g.userData.torso=torso;
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(.075,.17,.62,9),hide);neck.position.set(0,1.82,-.03);neck.rotation.x=-.24;g.add(neck);
  const skull=new THREE.Mesh(new THREE.SphereGeometry(kind==="warden"?.25:.22,14,12),hide);
  skull.scale.set(kind==="crawler"?.92:.76,kind==="hollow"?1.5:1.28,.82);skull.position.set(0,2.12,-.1);g.add(skull);g.userData.head=skull;
  const jaw=new THREE.Mesh(new THREE.BoxGeometry(.24,.14,.24),hide2);jaw.position.set(0,1.88,-.25);g.add(jaw);
  const mouth=new THREE.Mesh(new THREE.BoxGeometry(.19,.045,.025),new THREE.MeshBasicMaterial({color:0x000000}));mouth.position.set(0,1.94,-.36);g.add(mouth);
  for(let i=0;i<5;i++){
    const rib=new THREE.Mesh(new THREE.TorusGeometry(.24+i*.012,.012,5,16,Math.PI*.76),detail);
    rib.position.set(0,1.02+i*.16,-.02);rib.rotation.x=Math.PI/2.12;rib.scale.set(1,.56,1);g.add(rib);
  }
  for(let side of [-1,1]){
    const eye=new THREE.Mesh(new THREE.SphereGeometry(kind==="warden"?.062:.052,10,8),new THREE.MeshBasicMaterial({color:profile.eye}));
    eye.position.set(side*.108,2.17,-.292);g.add(eye);
    const eyeGlow=new THREE.PointLight(profile.eye,kind==="hollow"?.48:.34,2.4,2);
    eyeGlow.position.copy(eye.position);g.add(eyeGlow);
    if(!g.userData.eyeLights)g.userData.eyeLights=[];g.userData.eyeLights.push(eyeGlow);
    const shoulder=new THREE.Group();shoulder.position.set(side*.32,1.47,0);g.add(shoulder);
    const upper=new THREE.Mesh(new THREE.CapsuleGeometry(.085,.82,4,7),hide);upper.position.set(side*.09,-.47,-.02);upper.rotation.z=side*.12;shoulder.add(upper);
    const elbow=new THREE.Mesh(new THREE.SphereGeometry(.09,8,7),hide2);elbow.position.set(side*.13,-.9,-.04);shoulder.add(elbow);
    const forearm=new THREE.Mesh(new THREE.CapsuleGeometry(.06,.82,4,7),hide);forearm.position.set(side*.18,-1.25,-.1);forearm.rotation.z=-side*.14;shoulder.add(forearm);
    for(let claw=0;claw<4;claw++){
      const finger=new THREE.Mesh(new THREE.ConeGeometry(.032,.31,5),bone);
      finger.position.set(side*(.17+(claw-1.5)*.075),-1.67,-.18);finger.rotation.x=-.5;finger.rotation.z=side*.18;shoulder.add(finger);
    }
    shoulder.userData.side=side;if(!g.userData.arms)g.userData.arms=[];g.userData.arms.push(shoulder);
    const legPivot=new THREE.Group();legPivot.position.set(side*.15,.72,.03);g.add(legPivot);
    const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.105,.82,4,7),hide);leg.position.y=-.36;leg.rotation.z=side*.09;legPivot.add(leg);
    legPivot.userData.side=side;if(!g.userData.legs)g.userData.legs=[];g.userData.legs.push(legPivot);
    const foot=new THREE.Mesh(new THREE.BoxGeometry(.18,.11,.38),hide2);foot.position.set(0,-.69,-.13);legPivot.add(foot);
    const tendon=new THREE.Mesh(new THREE.CylinderGeometry(.018,.032,.72,5),detail);tendon.position.set(side*.32,1.2,.1);tendon.rotation.z=side*.25;g.add(tendon);
  }
  for(let i=0;i<(kind==="warden"?8:kind==="hollow"?3:5);i++){
    const spike=new THREE.Mesh(new THREE.ConeGeometry(kind==="warden"?.12:.082,kind==="warden"?.62:.48,5),hide2);
    spike.position.set((i%2===0?-.15:.15),1.22+i*.18,.31);spike.rotation.x=Math.PI/2.7;spike.rotation.z=(i%2===0?-.32:.32);g.add(spike);
  }
  const tendrilMat=new THREE.MeshStandardMaterial({color:0x05080a,roughness:1});
  for(let side of [-1,1]){
    const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(side*.2,1.4,.24),new THREE.Vector3(side*.42,1.2,.62),new THREE.Vector3(side*.25,.78,.88),new THREE.Vector3(side*.58,.48,1.02)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve,14,.04,5,false),tendrilMat));
  }
  if(kind==="crawler")for(let side of [-1,1]){
    const limb=new THREE.Mesh(new THREE.CapsuleGeometry(.055,1.05,3,6),hide2);limb.position.set(side*.62,.68,.08);limb.rotation.z=side*.96;g.add(limb);
  }
  const rim=new THREE.PointLight(0x263643,.2,3.8,2);rim.position.set(-.42,1.35,.32);g.add(rim);
  g.scale.set(...profile.scale);g.userData.kind=kind;scene.add(g);return g;
}
function enemyCountForPlayers(players=1){return Math.min(10,2+Math.ceil((Math.max(1,Math.min(8,players))-1)*1.15));}
function spawnMazeEnemies(candidates,startPos,rng){
  game.enemies=[];
  const count=enemyCountForPlayers(game.playerCount||1),kinds=["stalker","crawler","warden","hollow","crawler"];
  const pool=shuffleWith([...candidates],rng),chosen=[];
  for(const p of pool){
    if(Math.hypot(p.x-startPos.x,p.z-startPos.z)<game.tile*4.2)continue;
    if(chosen.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<game.tile*2.8))continue;
    chosen.push(p);if(chosen.length>=count)break;
  }
  for(const p of pool){if(chosen.length>=count)break;if(!chosen.includes(p))chosen.push(p);}
  chosen.forEach((p,i)=>{
    const kind=kinds[i%kinds.length],group=buildMonster(kind);
    group.position.set(p.x,0,p.z);
    game.enemies.push({group,kind,patrol:{x:p.x,z:p.z},alert:0,pathTimer:.12*i,path:[],phase:i*2.4,speed:{stalker:1,crawler:1.22,warden:.82,hollow:1.08}[kind],damage:{stalker:20,crawler:15,warden:24,hollow:18}[kind],detection:{stalker:1,crawler:.8,warden:1.08,hollow:.92}[kind]});
  });
  game.monster=game.enemies[0]?.group||null;return game.enemies;
}
function spawnRunEnemies(){
  game.enemies=[];
  const count=enemyCountForPlayers(game.playerCount||1),kinds=["stalker","crawler","warden","hollow","crawler"];
  for(let i=0;i<count;i++){
    const kind=kinds[i%kinds.length],group=buildMonster(kind);
    // Give the player a clear head start; the chasers only close the gap when movement stalls.
    const lane=[-1.75,1.75,-.55,2.2,-2.2][i%5],row=Math.floor(i/5);
    const x=lane,z=46+row*13+(i%3)*1.5;
    group.scale.multiplyScalar(kind==="warden"?1.16:1.08);group.position.set(x,0,z);
    game.enemies.push({group,kind,patrol:{x,z:z+4},alert:999,pathTimer:.2*i,path:[],phase:i*1.7,
      speed:{stalker:.82,crawler:.9,warden:.68,hollow:.78}[kind],
      damage:{stalker:19,crawler:15,warden:21,hollow:17}[kind],detection:1,runChase:true});
  }
  game.monster=game.enemies[0]?.group||null;return game.enemies;
}
function addFixture(x,z,color=0xe4dfb7){
  const housingMat=new THREE.MeshStandardMaterial({color:0x403d31,metalness:.42,roughness:.56});
  const diffuserMat=new THREE.MeshStandardMaterial({color:0xf1ebd1,emissive:color,emissiveIntensity:1.7,roughness:.24});
  const housing=new THREE.Mesh(new THREE.BoxGeometry(1.82,.12,.54),housingMat);
  housing.position.set(x,3.82,z);scene.add(housing);
  const diffuser=new THREE.Mesh(new THREE.BoxGeometry(1.62,.035,.39),diffuserMat);
  diffuser.position.set(x,3.745,z);scene.add(diffuser);
  if(game){
    if(!game.fixturePoints)game.fixturePoints=[];
    game.fixturePoints.push({x,z,color});
    if(!game.flickers)game.flickers=[];
    game.flickers.push({material:diffuserMat,materialBase:1.7,seed:Math.random()*10,timer:.3+Math.random()*3,burst:0,step:0,value:1,kind:"ceiling"});
  }
}
function createExit(x,z,color=0xa3c493){
  const group=new THREE.Group();
  const frameMat=new THREE.MeshStandardMaterial({color:0x333a32,metalness:.55,roughness:.5});
  const doorMat=new THREE.MeshStandardMaterial({color:0x18231c,emissive:color,emissiveIntensity:.4,roughness:.75});
  const l=new THREE.Mesh(new THREE.BoxGeometry(.22,3,.28),frameMat);l.position.x=-1.05; l.position.y=1.5;
  const r=l.clone();r.position.x=1.05;
  const top=new THREE.Mesh(new THREE.BoxGeometry(2.3,.22,.28),frameMat);top.position.y=3;
  const door=new THREE.Mesh(new THREE.BoxGeometry(1.9,2.8,.12),doorMat);door.position.set(0,1.4,-.12);
  group.add(l,r,top,door);
  const lamp=new THREE.PointLight(color,1.3,10,2);lamp.position.set(0,2.8,.8);group.add(lamp);
  group.position.set(x,0,z);scene.add(group);return group;
}
function makePickup(x,z,index){
  const group=new THREE.Group();
  const core=new THREE.Mesh(new THREE.BoxGeometry(.32,.38,.22),new THREE.MeshStandardMaterial({color:0xd8d5ad,emissive:0xc9d999,emissiveIntensity:1.7,metalness:.25}));
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.42,.035,8,24),new THREE.MeshBasicMaterial({color:0xc8e8a0}));ring.rotation.x=Math.PI/2;
  group.add(core,ring);group.position.set(x,.85,z);scene.add(group);return {group,index,baseY:.85};
}
function makeRelay(x,z,id){
  const group=new THREE.Group();
  const base=new THREE.Mesh(new THREE.BoxGeometry(.85,.18,.85),new THREE.MeshStandardMaterial({color:0x303933,metalness:.7,roughness:.35}));base.position.y=.12;group.add(base);
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.14,.2,1.25,8),new THREE.MeshStandardMaterial({color:0x6b786b,metalness:.55,roughness:.35}));stem.position.y=.82;group.add(stem);
  const core=new THREE.Mesh(new THREE.OctahedronGeometry(.29,1),new THREE.MeshStandardMaterial({color:0xc9e5aa,emissive:0x8cf2a3,emissiveIntensity:1.3,metalness:.4,roughness:.25}));core.position.y=1.55;group.add(core);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.48,.035,8,24),new THREE.MeshBasicMaterial({color:0x9ee8b2}));ring.position.y=1.55;group.add(ring);
  const light=new THREE.PointLight(0x7cf0a6,.8,5,2);light.position.y=1.5;group.add(light);
  group.position.set(x,0,z);scene.add(group);return {id,group,activated:false};
}
function makeKey(x,z){
  const group=new THREE.Group();
  const body=new THREE.Mesh(new THREE.TorusGeometry(.23,.055,8,18),new THREE.MeshStandardMaterial({color:0xf3d58a,metalness:.8,roughness:.22,emissive:0x8b6423,emissiveIntensity:.6}));
  body.rotation.y=Math.PI/2;group.add(body);
  const shaft=new THREE.Mesh(new THREE.BoxGeometry(.08,.48,.09),new THREE.MeshStandardMaterial({color:0xf2d48a,metalness:.85,roughness:.25}));shaft.position.set(.25,-.1,0);group.add(shaft);
  const light=new THREE.PointLight(0xffd98c,.7,4,2);group.add(light);
  group.position.set(x,.95,z);scene.add(group);return {group,collected:false};
}
function makeBatteryCell(x,z,id){
  const group=new THREE.Group();
  const shell=new THREE.Mesh(new THREE.CylinderGeometry(.16,.16,.58,10),new THREE.MeshStandardMaterial({color:0x293d45,metalness:.65,roughness:.3}));
  shell.rotation.z=Math.PI/2;group.add(shell);
  const core=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,.46,10),new THREE.MeshStandardMaterial({color:0x9ae7ef,emissive:0x36cce7,emissiveIntensity:1.7,metalness:.3,roughness:.24}));
  core.rotation.z=Math.PI/2;group.add(core);
  const light=new THREE.PointLight(0x56d9f2,.65,4,2);group.add(light);
  group.position.set(x,.85,z);scene.add(group);return {id,group,collected:false};
}
const stagePalettes={
 "level-0":{wall:0xb1a66d,floor:0x6b6242,accent:0xe7dfa7,fog:0x5d583b},
 "level-1":{wall:0x565b56,floor:0x353b38,accent:0xc8d6b5,fog:0x303b37},
 "level-2":{wall:0x53473d,floor:0x392e28,accent:0xf0a46e,fog:0x403027},
 "level-37":{wall:0x9ebcc0,floor:0x8daeb4,accent:0xb9f3ed,fog:0x668c95}
};
function buildMazeStage(stage){
  const players=game.playerCount||1,extra=Math.max(0,Math.min(7,players)-1);
  const n=21+extra*2,tile=3.8,rng=seededRandom((game.multiplayer?activeServer?.id:"solo-"+Date.now())+"|"+stage);
  game.mapSize=n;game.mapScale=extra;
  const grid=buildMaze(n,rng),pal=stagePalettes[stage]||stagePalettes["level-0"],targets=missionTargets(stage,players);
  game.grid=grid;game.gridSize=n;game.tile=tile;game.levelBang=false;game.pickups=[];game.relays=[];game.batteryCells=[];game.flickers=[];game.fixturePoints=[];game.required=targets.items;game.relayRequired=targets.relays;
  game.mission={phase:"collect",item_count:0,item_target:targets.items,relay_count:0,relay_target:targets.relays,activated_relays:[],key_found:false};
  const floorTex=makeFloorTexture(pal.floor,stage);
  const wallTex=makeWallTexture(pal.wall);
  const wallMat=new THREE.MeshStandardMaterial({map:wallTex,bumpMap:wallTex,bumpScale:.035,color:0xffffff,roughness:.98,metalness:0,side:THREE.DoubleSide});
  const floorMat=new THREE.MeshStandardMaterial({map:floorTex,color:0xffffff,roughness:stage==="level-37"?.22:.97,metalness:stage==="level-37"?.13:0});
  const ceilBase=stage==="level-0"?0xd1c991:pal.wall;
  const ceilMat=new THREE.MeshStandardMaterial({map:makeTexture("#"+ceilBase.toString(16).padStart(6,"0"),"#ffffff",5,5),color:0xffffff,roughness:1});
  const span=n*tile+.35;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(span+.45,span+.45),floorMat);floor.rotation.x=-Math.PI/2;floor.position.y=-.065;floor.receiveShadow=true;scene.add(floor);
  const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(span+.45,span+.45),ceilMat);ceiling.rotation.x=Math.PI/2;ceiling.position.y=4.04;ceiling.receiveShadow=true;scene.add(ceiling);
  const openCells=[],boundaryEdges=[];
  const addBoundary=(axis,pos,start,end,inward)=>boundaryEdges.push({axis,pos,start,end,inward});
  const isOpen=(r,c)=>r>=0&&c>=0&&r<n&&c<n&&grid[r][c]===0;
  const wallHeight=4.12,wallBase=-.08;
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){
    if(grid[r][c]!==0)continue;
    openCells.push([r,c]);
    const p=gridWorld(r,c,n,tile),x0=p.x-tile/2,x1=p.x+tile/2,z0=p.z-tile/2,z1=p.z+tile/2;
    if(!isOpen(r,c-1))addBoundary("v",x0,z0,z1,1);
    if(!isOpen(r,c+1))addBoundary("v",x1,z0,z1,-1);
    if(!isOpen(r-1,c))addBoundary("h",z0,x0,x1,1);
    if(!isOpen(r+1,c))addBoundary("h",z1,x0,x1,-1);
    if((r*7+c*11)%13===0)addFixture(p.x,p.z,stage==="level-37"?0xc8f6ff:pal.accent);
  }
  // Merge adjacent one-cell wall faces into continuous solid runs. This removes
  // visible tile seams, open cracks, and the thin paper-like wall surfaces.
  const edgeGroups=new Map();
  for(const edge of boundaryEdges){
    const key=edge.axis+"|"+edge.pos.toFixed(3)+"|"+edge.inward;
    if(!edgeGroups.has(key))edgeGroups.set(key,{axis:edge.axis,pos:edge.pos,inward:edge.inward,segments:[]});
    edgeGroups.get(key).segments.push([edge.start,edge.end]);
  }
  const wallRuns=[];
  for(const group of edgeGroups.values()){
    group.segments.sort((a,b)=>a[0]-b[0]);
    let current=null;
    for(const segment of group.segments){
      if(!current)current=[segment[0],segment[1]];
      else if(segment[0]<=current[1]+.025)current[1]=Math.max(current[1],segment[1]);
      else{wallRuns.push({...group,start:current[0],end:current[1]});current=[segment[0],segment[1]];}
    }
    if(current)wallRuns.push({...group,start:current[0],end:current[1]});
  }
  const wallPositions=[],wallUvs=[],wallIndices=[];
  const trimMatrices=[];
  const addWallQuad=(vertices,uvs)=>{
    const base=wallPositions.length/3;
    for(let i=0;i<4;i++){wallPositions.push(vertices[i][0],vertices[i][1],vertices[i][2]);wallUvs.push(uvs[i][0],uvs[i][1]);}
    wallIndices.push(base,base+1,base+2,base,base+2,base+3);
  };
  const wallTop=wallBase+wallHeight,wallThickness=.24,uvScale=2.4;
  for(const run of wallRuns){
    const mid=(run.start+run.end)/2,len=run.end-run.start,minus=wallThickness/2;
    if(run.axis==="v"){
      const xa=run.pos-minus,xb=run.pos+minus,z0=run.start,z1=run.end;
      addWallQuad([[xb,wallBase,z0],[xb,wallBase,z1],[xb,wallTop,z1],[xb,wallTop,z0]],[[z0/uvScale,wallBase/uvScale],[z1/uvScale,wallBase/uvScale],[z1/uvScale,wallTop/uvScale],[z0/uvScale,wallTop/uvScale]]);
      addWallQuad([[xa,wallBase,z1],[xa,wallBase,z0],[xa,wallTop,z0],[xa,wallTop,z1]],[[z1/uvScale,wallBase/uvScale],[z0/uvScale,wallBase/uvScale],[z0/uvScale,wallTop/uvScale],[z1/uvScale,wallTop/uvScale]]);
      addWallQuad([[xa,wallBase,z0],[xb,wallBase,z0],[xb,wallTop,z0],[xa,wallTop,z0]],[[xa/uvScale,wallBase/uvScale],[xb/uvScale,wallBase/uvScale],[xb/uvScale,wallTop/uvScale],[xa/uvScale,wallTop/uvScale]]);
      addWallQuad([[xb,wallBase,z1],[xa,wallBase,z1],[xa,wallTop,z1],[xb,wallTop,z1]],[[xb/uvScale,wallBase/uvScale],[xa/uvScale,wallBase/uvScale],[xa/uvScale,wallTop/uvScale],[xb/uvScale,wallTop/uvScale]]);
    }else{
      const za=run.pos-minus,zb=run.pos+minus,x0=run.start,x1=run.end;
      addWallQuad([[x0,wallBase,zb],[x1,wallBase,zb],[x1,wallTop,zb],[x0,wallTop,zb]],[[x0/uvScale,wallBase/uvScale],[x1/uvScale,wallBase/uvScale],[x1/uvScale,wallTop/uvScale],[x0/uvScale,wallTop/uvScale]]);
      addWallQuad([[x1,wallBase,za],[x0,wallBase,za],[x0,wallTop,za],[x1,wallTop,za]],[[x1/uvScale,wallBase/uvScale],[x0/uvScale,wallBase/uvScale],[x0/uvScale,wallTop/uvScale],[x1/uvScale,wallTop/uvScale]]);
      addWallQuad([[x0,wallBase,za],[x0,wallBase,zb],[x0,wallTop,zb],[x0,wallTop,za]],[[za/uvScale,wallBase/uvScale],[zb/uvScale,wallBase/uvScale],[zb/uvScale,wallTop/uvScale],[za/uvScale,wallTop/uvScale]]);
      addWallQuad([[x1,wallBase,zb],[x1,wallBase,za],[x1,wallTop,za],[x1,wallTop,zb]],[[zb/uvScale,wallBase/uvScale],[za/uvScale,wallBase/uvScale],[za/uvScale,wallTop/uvScale],[zb/uvScale,wallTop/uvScale]]);
    }
    const length=len+.04;
    const trimPos=run.axis==="v"
      ?new THREE.Vector3(run.pos+run.inward*.135,.035,mid)
      :new THREE.Vector3(mid,.035,run.pos+run.inward*.135);
    const trimScale=run.axis==="v"?new THREE.Vector3(.085,.21,length):new THREE.Vector3(length,.21,.085);
    trimMatrices.push(new THREE.Matrix4().compose(trimPos,new THREE.Quaternion(),trimScale));
    const crownPos=trimPos.clone();crownPos.y=3.86;
    const crownScale=run.axis==="v"?new THREE.Vector3(.07,.13,length):new THREE.Vector3(length,.13,.07);
    trimMatrices.push(new THREE.Matrix4().compose(crownPos,new THREE.Quaternion(),crownScale));
  }
  const wallGeometry=new THREE.BufferGeometry();
  wallGeometry.setAttribute("position",new THREE.Float32BufferAttribute(wallPositions,3));
  wallGeometry.setAttribute("uv",new THREE.Float32BufferAttribute(wallUvs,2));
  wallGeometry.setIndex(wallIndices);wallGeometry.computeVertexNormals();wallGeometry.computeBoundingSphere();
  const wallMesh=new THREE.Mesh(wallGeometry,wallMat);wallMesh.castShadow=true;wallMesh.receiveShadow=true;scene.add(wallMesh);
  if(trimMatrices.length){
    const trim=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:stage==="level-37"?0x4b6260:0x514634,metalness:.22,roughness:.62}),trimMatrices.length);
    trimMatrices.forEach((matrix,i)=>trim.setMatrixAt(i,matrix));trim.instanceMatrix.needsUpdate=true;scene.add(trim);
  }
  const ceilingLines=[],ceilingMin=-(n-1)*tile/2,ceilingMax=(n-1)*tile/2;
  for(let q=0;q<n;q+=2){
    const p=ceilingMin+q*tile;
    ceilingLines.push(new THREE.Vector3(p,4.005,ceilingMin),new THREE.Vector3(p,4.005,ceilingMax));
    ceilingLines.push(new THREE.Vector3(ceilingMin,4.005,p),new THREE.Vector3(ceilingMax,4.005,p));
  }
  const ceilingGeo=new THREE.BufferGeometry().setFromPoints(ceilingLines);
  scene.add(new THREE.LineSegments(ceilingGeo,new THREE.LineBasicMaterial({color:stage==="level-37"?0x638084:0x686148,transparent:true,opacity:.18})));
  addMazeSetDressing(grid,openCells,n,tile,rng,stage);
  const fixturePoints=game.fixturePoints||[],maxLights=quality==="low"?3:quality==="medium"?7:13;
  const lightCount=Math.min(maxLights,fixturePoints.length);
  for(let i=0;i<lightCount;i++){
    const p=fixturePoints[Math.min(fixturePoints.length-1,Math.floor((i+.5)*fixturePoints.length/lightCount))];
    const intensity=quality==="low"?.5:quality==="medium"?.68:.82;
    const light=new THREE.PointLight(p.color,intensity,quality==="low"?10:13,2);
    light.position.set(p.x,3.42,p.z);scene.add(light);game.flickers.push({light,base:intensity,seed:Math.random()*10,timer:.3+Math.random()*3,burst:0,step:0,value:1,kind:"ceiling"});
  }
  const dustCount=quality==="low"?80:quality==="medium"?150:240;
  const dustPositions=new Float32Array(dustCount*3);
  for(let i=0;i<dustCount;i++){
    const cell=openCells[Math.floor(Math.random()*Math.max(1,openCells.length))]||[1,1];
    const p=gridWorld(cell[0],cell[1],n,tile);
    dustPositions[i*3]=p.x+(Math.random()-.5)*tile*.85;
    dustPositions[i*3+1]=.35+Math.random()*2.7;
    dustPositions[i*3+2]=p.z+(Math.random()-.5)*tile*.85;
  }
  const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute("position",new THREE.BufferAttribute(dustPositions,3));
  const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:stage==="level-37"?0xb4f1f2:0xe0d8b1,size:quality==="low"?.022:.035,transparent:true,opacity:.23,depthWrite:false}));
  scene.add(dust);game.dust=dust;
  if(stage==="level-1"||stage==="level-2"){
    const pipeMat=new THREE.MeshStandardMaterial({color:stage==="level-1"?0x7e8781:0x8c5741,metalness:.7,roughness:.4});
    for(let i=0;i<9;i++){const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,span*.82,8),pipeMat);pipe.rotation.z=Math.PI/2;pipe.position.set(0,3.28,(i-4)*tile*2);scene.add(pipe);}
  }
  if(stage==="level-37"){
    const water=new THREE.Mesh(new THREE.PlaneGeometry(span,span),new THREE.MeshPhysicalMaterial({color:0x6ea6ad,roughness:.16,metalness:.1,transparent:true,opacity:.15,clearcoat:.8}));water.rotation.x=-Math.PI/2;water.position.y=.014;scene.add(water);
    for(let i=0;i<Math.min(20,players*3+8);i++){const p=gridWorld(2+Math.floor(rng()*16),2+Math.floor(rng()*16),n,tile);const lamp=new THREE.PointLight(0x8de4ed,.65,13,2);lamp.position.set(p.x,2.9,p.z);scene.add(lamp);}
  }
  const open=[];for(let r=1;r<n-1;r++)for(let c=1;c<n-1;c++)if(grid[r][c]===0)open.push([r,c]);
  const startPos=gridWorld(1,1,n,tile),exitPos=gridWorld(n-2,n-2,n,tile);
  camera.position.set(startPos.x,1.65,startPos.z);
  yaw=Math.atan2(-(exitPos.x-startPos.x),-(exitPos.z-startPos.z));pitch=0;camera.rotation.set(pitch,yaw,0,"YXZ");
  game.exit=createExit(exitPos.x,exitPos.z,stage==="level-37"?0x91f4ef:0xb6d99c);
  let candidates=open.filter(([r,c])=>!(r===1&&c===1)&&!(r===n-2&&c===n-2))
    .map(([r,c])=>({r,c,...gridWorld(r,c,n,tile)}));
  shuffleWith(candidates,rng);
  for(let i=0;i<targets.items;i++){
    const p=candidates[i];
    if(p){const item=makePickup(p.x,p.z,i);item.id="data-"+i;game.pickups.push(item);}
  }
  for(let i=0;i<targets.relays;i++){
    const p=candidates[targets.items+i+2]||candidates[candidates.length-1-i];
    if(p){const relay=makeRelay(p.x,p.z,"relay-"+i);game.relays.push(relay);}
  }
  const kp=candidates[targets.items+targets.relays+4]||candidates[candidates.length-1];
  if(kp)game.keyItem=makeKey(kp.x,kp.z);
  const cellCount=Math.min(5,2+Math.floor((players-1)/2));
  for(let i=0;i<cellCount;i++){const p=candidates[targets.items+targets.relays+7+i]||candidates[candidates.length-3-i];if(p)game.batteryCells.push(makeBatteryCell(p.x,p.z,"cell-"+i));}
  game.relays.forEach(r=>r.group.visible=false);
  if(game.keyItem)game.keyItem.group.visible=false;
  spawnMazeEnemies(candidates,startPos,rng);
  scene.fog=new THREE.Fog(pal.fog,10,stage==="level-37"?52:58);
  scene.background=new THREE.Color(pal.fog);
  scene.add(new THREE.HemisphereLight(stage==="level-37"?0xc9faff:0xd4d1ab,0x171914,stage==="level-37"?.24:.13));
  const keyLight=new THREE.DirectionalLight(0xffe8c0,stage==="level-0"?.13:.16);keyLight.position.set(-8,12,5);scene.add(keyLight);
  const fill=new THREE.DirectionalLight(stage==="level-37"?0x8acbd3:0xbcb58a,stage==="level-37"?.07:.035);fill.position.set(8,4,-6);scene.add(fill);
}
function makeRunCarpetTexture(){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#666666";ctx.fillRect(0,0,512,512);
  // Worn hospital vinyl flooring with visible square seams and dirty scuffs.
  for(let y=0;y<=512;y+=64){
    ctx.fillStyle="rgba(12,13,13,.32)";ctx.fillRect(0,y,512,2);
    ctx.fillStyle="rgba(226,222,211,.08)";ctx.fillRect(0,y+3,512,1);
  }
  for(let x=0;x<=512;x+=64){
    ctx.fillStyle="rgba(12,13,13,.22)";ctx.fillRect(x,0,2,512);
  }
  for(let i=0;i<35000;i++){
    const x=Math.random()*512,y=Math.random()*512;
    ctx.fillStyle=Math.random()<.58?"rgba(15,16,17,.11)":"rgba(226,220,211,.08)";
    ctx.fillRect(x,y,1+Math.random()*3,.7+Math.random()*2.4);
  }
  for(let i=0;i<48;i++){
    const x=Math.random()*512,y=Math.random()*512,r=7+Math.random()*30;
    const stain=ctx.createRadialGradient(x,y,0,x,y,r);
    stain.addColorStop(0,"rgba(40,8,9,.27)");stain.addColorStop(1,"rgba(40,8,9,0)");
    ctx.fillStyle=stain;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(2,Math.max(12,Math.ceil((game.runEnd?Math.abs(game.runEnd):410)/5.5)));
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer?.capabilities?.getMaxAnisotropy?.()||4);
  return texture;
}
function makeRunWallTexture(){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext("2d");
  const grad=ctx.createLinearGradient(0,0,0,512);
  grad.addColorStop(0,"#777875");grad.addColorStop(.52,"#5d625e");grad.addColorStop(1,"#3e4945");
  ctx.fillStyle=grad;ctx.fillRect(0,0,512,512);
  // Hospital wall panels, protective lower-wall paint and old adhesive marks.
  ctx.fillStyle="rgba(30,38,36,.56)";ctx.fillRect(0,310,512,202);
  ctx.fillStyle="rgba(183,184,172,.22)";ctx.fillRect(0,300,512,5);
  for(let x=0;x<=512;x+=128){
    ctx.fillStyle="rgba(12,15,15,.34)";ctx.fillRect(x,0,3,512);
    ctx.fillStyle="rgba(224,220,206,.10)";ctx.fillRect(x+5,0,1,512);
  }
  for(let y=0;y<=512;y+=64){ctx.fillStyle="rgba(8,10,10,.12)";ctx.fillRect(0,y,512,2);}
  for(let i=0;i<32000;i++){
    const alpha=.018+Math.random()*.075;
    ctx.fillStyle=Math.random()<.6?"rgba(10,12,12,"+alpha+")":"rgba(224,218,205,"+(alpha*.42)+")";
    ctx.fillRect(Math.random()*512,Math.random()*512,1+Math.random()*4,1+Math.random()*3);
  }
  for(let i=0;i<19;i++){
    const x=Math.random()*512,y=230+Math.random()*280,h=18+Math.random()*92;
    ctx.strokeStyle="rgba(65,12,14,.20)";ctx.lineWidth=1+Math.random()*2;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(Math.random()-.5)*12,y+h);ctx.stroke();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(Math.max(12,Math.ceil((game.runEnd?Math.abs(game.runEnd):410)/7)),1);
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer?.capabilities?.getMaxAnisotropy?.()||4);
  return texture;
}
function makeRunSign(text,color="#efc5b9"){
  const canvas=document.createElement("canvas");canvas.width=256;canvas.height=96;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="rgba(12,8,9,.94)";ctx.fillRect(2,2,252,92);
  ctx.strokeStyle="#a34a41";ctx.lineWidth=5;ctx.strokeRect(5,5,246,86);
  ctx.fillStyle=color;ctx.font="bold 27px monospace";ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.fillText(String(text).slice(0,18),128,48);
  const map=new THREE.CanvasTexture(canvas);
  const mat=new THREE.MeshBasicMaterial({map,transparent:true,side:THREE.DoubleSide});
  return mat;
}
function addRunDoor(side,z,index,runWidth){
  const group=new THREE.Group();
  const frame=new THREE.MeshStandardMaterial({color:0x202526,metalness:.48,roughness:.7});
  const slab=new THREE.MeshStandardMaterial({color:index%3===0?0x39413e:0x303735,metalness:.12,roughness:.88});
  const inset=new THREE.MeshStandardMaterial({color:0x171d1e,roughness:.72});
  const glass=new THREE.MeshStandardMaterial({color:0x26383a,emissive:0x160607,emissiveIntensity:.32,metalness:.12,roughness:.2});
  const handle=new THREE.MeshStandardMaterial({color:0x9a9a8c,metalness:.82,roughness:.3});
  const door=new THREE.Mesh(new THREE.BoxGeometry(.09,2.58,1.22),slab);door.position.y=1.38;group.add(door);
  const inner=new THREE.Mesh(new THREE.BoxGeometry(.012,2.12,.91),inset);inner.position.set(side*.052,1.43,0);group.add(inner);
  const observation=new THREE.Mesh(new THREE.BoxGeometry(.035,.58,.48),glass);observation.position.set(side*.07,1.96,0);group.add(observation);
  const windowBar=new THREE.Mesh(new THREE.BoxGeometry(.07,.045,.54),frame);windowBar.position.set(side*.09,1.96,0);group.add(windowBar);
  for(const zSide of [-.72,.72]){
    const post=new THREE.Mesh(new THREE.BoxGeometry(.2,2.92,.16),frame);post.position.set(0,1.48,zSide);group.add(post);
  }
  const lintel=new THREE.Mesh(new THREE.BoxGeometry(.2,.18,1.58),frame);lintel.position.set(0,2.92,0);group.add(lintel);
  const kick=new THREE.Mesh(new THREE.BoxGeometry(.12,.22,1.2),handle);kick.position.set(side*.075,.22,0);group.add(kick);
  const knob=new THREE.Mesh(new THREE.SphereGeometry(.055,8,8),handle);knob.position.set(-side*.11,1.2,-.42);group.add(knob);
  const labels=["WARD 01","INTENSIVE CARE","NURSE STATION","SURGERY","WARD 02","RESTRICTED","EMERGENCY","ISOLATION"];
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(.82,.28),makeRunSign(labels[index%labels.length]));
  sign.position.set(0,3.17,.108);sign.rotation.y=-side*Math.PI/2;group.add(sign);
  const status=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,.18),new THREE.MeshBasicMaterial({color:index%3===0?0xff1d16:0x86201c}));
  status.position.set(side*.09,2.91,.61);group.add(status);
  group.position.set(side*(runWidth/2-.35),0,z);scene.add(group);
  return group;
}
function addRunFluorescent(z,x,kind="cold"){
  const warm=kind==="emergency"||kind==="alarm";
  const shellMat=new THREE.MeshStandardMaterial({color:warm?0x291719:0x282b2b,metalness:.5,roughness:.58});
  const diffuserMat=new THREE.MeshStandardMaterial({
    color:warm?0x9d302d:0xe7e4cf,emissive:warm?0xff2118:0xc5d5c4,
    emissiveIntensity:warm?2.65:1.2,roughness:.32,metalness:.02
  });
  const shell=new THREE.Mesh(new THREE.BoxGeometry(warm?1.12:2.35,.13,warm?.42:.7),shellMat);
  shell.position.set(x,4.31,z);scene.add(shell);
  const diffuser=new THREE.Mesh(new THREE.BoxGeometry(warm?1.0:2.12,.035,warm?.3:.56),diffuserMat);
  diffuser.position.set(x,4.225,z);scene.add(diffuser);
  const lightCap=quality==="low"?5:quality==="medium"?9:14;
  const makeLight=(game.runLightCount||0)<lightCap;
  let light=null;
  if(makeLight){
    game.runLightCount=(game.runLightCount||0)+1;
    light=new THREE.PointLight(warm?0xff2119:0xd9dfd1,warm?1.72:.82,warm?17:18,2);
    light.position.set(x,3.94,z);scene.add(light);
  }
  game.flickers.push({light,material:diffuserMat,base:light?.intensity||0,materialBase:diffuserMat.emissiveIntensity,seed:Math.random()*10,timer:.2+Math.random()*2.8,burst:0,step:0,value:1,kind:warm?"emergency":"fluorescent"});
  return {shell,diffuser,light};
}
function addRunConduit(x,z,runLength){
  const material=new THREE.MeshStandardMaterial({color:0x1c1d1c,metalness:.62,roughness:.55});
  const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,runLength,8),material);
  pipe.rotation.x=Math.PI/2;pipe.position.set(x,4.06,(28+game.runEnd)/2);scene.add(pipe);
  for(let zc=28;zc>game.runEnd;zc-=36){
    const clamp=new THREE.Mesh(new THREE.BoxGeometry(.2,.16,.22),material);clamp.position.set(x,4.06,zc);scene.add(clamp);
  }
}
function addRunObstacle(z,side,index,rng){
  const group=new THREE.Group();
  const mats=game.runHospitalMaterials||(game.runHospitalMaterials={
    metal:new THREE.MeshStandardMaterial({color:0x41494a,metalness:.62,roughness:.43}),
    dark:new THREE.MeshStandardMaterial({color:0x303838,metalness:.18,roughness:.88}),
    linen:new THREE.MeshStandardMaterial({color:0xb9b7ac,roughness:.96}),
    rubber:new THREE.MeshStandardMaterial({color:0x171b1b,roughness:.98}),
    medical:new THREE.MeshStandardMaterial({color:0x657b78,metalness:.12,roughness:.8}),
    red:new THREE.MeshStandardMaterial({color:0x78231f,emissive:0x4a0907,emissiveIntensity:.45,roughness:.58})
  });
  const geo=game.runHospitalGeometry||(game.runHospitalGeometry={
    wheel:new THREE.CylinderGeometry(.115,.115,.085,8),
    largeWheel:new THREE.CylinderGeometry(.39,.39,.075,12),
    pole:new THREE.CylinderGeometry(.035,.045,1.8,8)
  });
  const x=side*(Math.max(1.48,(game.runHalfWidth||2.8)*.62)+rng()*.28);
  const box=(w,h,d,material,px=0,py=0,pz=0)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(px,py,pz);group.add(mesh);return mesh;
  };
  const wheel=(px,py,pz,large=false)=>{
    const mesh=new THREE.Mesh(large?geo.largeWheel:geo.wheel,mats.rubber);
    mesh.rotation.z=Math.PI/2;mesh.position.set(px,py,pz);group.add(mesh);return mesh;
  };
  let hx=.78,hz=.92,kind="medical-cart";
  const type=index%7;
  if(type===0){
    // Abandoned hospital bed with mattress, raised rails and casters.
    kind="hospital-bed";hx=.84;hz=1.18;
    box(1.35,.16,2.12,mats.metal,0,.58,0);
    box(1.24,.22,1.98,mats.linen,0,.78,0);
    box(1.28,.12,.18,mats.medical,0,.94,-.91);
    for(const px of [-.58,.58])for(const pz of [-.87,.87]){
      box(.045,.24,.045,mats.metal,px,.43,pz);wheel(px,.28,pz);
    }
    for(const px of [-.69,.69]){
      box(.055,.34,1.72,mats.metal,px,.92,0);
      box(.08,.055,1.72,mats.medical,px,1.1,0);
    }
  }else if(type===1){
    // Stainless treatment trolley with two trays and noisy caster wheels.
    kind="treatment-trolley";hx=.76;hz=.72;
    box(1.15,.09,.92,mats.metal,0,.78,0);
    box(1.02,.08,.8,mats.linen,0,.5,0);
    for(const px of [-.48,.48])for(const pz of [-.35,.35]){
      box(.055,.72,.055,mats.metal,px,.4,pz);wheel(px,.09,pz);
    }
    box(1.1,.06,.9,mats.metal,0,1.05,0);
    box(.07,.16,.07,mats.red,-.39,1.16,.22);
  }else if(type===2){
    // Wheelchair tipped slightly into the walking lane.
    kind="wheelchair";hx=.86;hz=.82;
    box(.86,.13,.7,mats.medical,0,.76,0);
    box(.86,.72,.13,mats.linen,0,1.08,.27);
    box(.9,.07,.12,mats.metal,0,.62,-.27);
    for(const px of [-.52,.52]){
      wheel(px,.55,0,true);
      box(.07,.34,.07,mats.metal,px,.94,-.22);
    }
    wheel(-.32,.18,-.38,false);wheel(.32,.18,-.38,false);
  }else if(type===3){
    // IV stand and fluid bag, with a wide wheeled base.
    kind="iv-stand";hx=.58;hz=.6;
    const pole=new THREE.Mesh(geo.pole,mats.metal);pole.position.set(0,.98,0);group.add(pole);
    box(.92,.06,.08,mats.metal,0,.1,0);box(.08,.06,.92,mats.metal,0,.1,0);
    for(const px of [-.38,.38])for(const pz of [-.34,.34])wheel(px,.07,pz,false);
    box(.36,.48,.12,mats.linen,.12,1.72,0);
    box(.05,.08,.05,mats.red,.12,1.98,0);
  }else if(type===4){
    // Collapsed privacy curtain frame.
    kind="privacy-screen";hx=.88;hz=.86;
    box(.09,1.92,1.55,mats.linen,0,1.04,0);
    box(.1,.08,1.72,mats.metal,0,2.05,0);
    for(const pz of [-.72,.72]){
      box(.075,2.1,.075,mats.metal,0,1.05,pz);
      box(.95,.06,.08,mats.metal,0,.1,pz);
      wheel(-.32,.08,pz,false);wheel(.32,.08,pz,false);
    }
  }else if(type===5){
    // Emergency medicine cabinet / crash cart.
    kind="emergency-cabinet";hx=.7;hz=.72;
    box(1.02,1.62,.82,mats.dark,0,.9,0);
    box(.045,1.36,.68,mats.metal,-.54,.92,0);
    box(.045,1.36,.68,mats.medical,.54,.92,0);
    for(const py of [.48,1.02,1.48]){
      box(.035,.035,.62,mats.rubber,-.57,py,0);
      box(.035,.035,.62,mats.rubber,.57,py,0);
    }
    box(.2,.12,.035,mats.red,0,1.55,-.43);
  }else{
    // Overturned stretcher frame with a torn mattress.
    kind="overturned-stretcher";hx=.88;hz=1.12;
    const frame=box(1.28,.12,2.0,mats.metal,0,.54,0);frame.rotation.z=.12;
    const pad=box(1.16,.2,1.82,mats.linen,0,.68,0);pad.rotation.z=.12;
    for(const px of [-.55,.55])for(const pz of [-.8,.8]){
      const leg=box(.06,.48,.06,mats.metal,px,.3,pz);leg.rotation.z=px*.12;
      wheel(px,.12,pz,false);
    }
  }
  group.position.set(x,0,z);scene.add(group);
  return {x,z,hx,hz,active:true,mesh:group,kind};
}
const RUN_MUSIC_CUES=[
  {at:.025,id:"ignition",intensity:1.0},
  {at:.13,id:"warning-rise",intensity:1.08},
  {at:.255,id:"chase-drive",intensity:1.18},
  {at:.385,id:"impact-wave",intensity:1.27},
  {at:.525,id:"power-drop",intensity:1.12},
  {at:.655,id:"alarm-surge",intensity:1.32},
  {at:.795,id:"final-pursuit",intensity:1.46},
  {at:.925,id:"exit-burn",intensity:1.62}
];
function getRunIntensityAt(progress){
  const p=Math.max(0,Math.min(1,Number(progress)||0));
  let previous={at:0,intensity:.82};
  for(const cue of RUN_MUSIC_CUES){
    if(p<=cue.at){
      const span=Math.max(.0001,cue.at-previous.at);
      const t=Math.max(0,Math.min(1,(p-previous.at)/span));
      return previous.intensity+(cue.intensity-previous.intensity)*t;
    }
    previous=cue;
  }
  return previous.intensity;
}
function formatTrackTime(ms){
  const seconds=Math.max(0,Math.floor((Number(ms)||0)/1000));
  return String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
}
function setRunTrackStatus(message){
  const el=$("run-track-status");if(el)el.textContent=message;
}
function loadRunTrackApi(){
  if(window.SC?.Widget)return Promise.resolve(window.SC);
  if(runTrackApiPromise)return runTrackApiPromise;
  runTrackApiPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="https://w.soundcloud.com/player/api.js";
    script.async=true;
    script.onload=()=>{
      if(window.SC?.Widget)resolve(window.SC);
      else reject(new Error("SoundCloud Widget API did not initialize"));
    };
    script.onerror=()=>reject(new Error("SoundCloud Widget API could not load"));
    document.head.appendChild(script);
  }).catch(error=>{runTrackApiPromise=null;throw error;});
  return runTrackApiPromise;
}
function createRunTrackWidget(SC){
  if(runTrackWidget)return runTrackWidget;
  const frame=$("run-track-frame");
  if(!frame)throw new Error("SoundCloud iframe is missing");
  frame.setAttribute("allow","autoplay");
  runTrackWidget=SC.Widget(frame);
  return runTrackWidget;
}
function prewarmRunTrackWidget(){
  // Preload only the API. Create the widget when Level ! opens so READY can never
  // fire before the game has attached its listeners.
  loadRunTrackApi().catch(error=>{
    runTrackWidgetFailed=true;
    console.warn("SoundCloud Widget API preload:",error);
  });
}
function refreshRunTrackMeta(){
  const sync=game?.trackSync;if(!sync)return;
  const progress=Math.max(0,Math.min(1,sync.progress||0));
  const fill=$("run-track-progress-fill");if(fill)fill.style.width=(progress*100)+"%";
  const clock=$("run-track-clock");if(clock)clock.textContent=formatTrackTime(sync.positionMs)+" / "+(sync.durationMs?formatTrackTime(sync.durationMs):"--:--");
}
function receiveRunMusicSync(payload){
  if(!game?.levelBang||!game.multiplayer||isHost||!gameActive||!payload)return;
  const sync=game.trackSync||(game.trackSync={});
  const wasRemote=!!sync.remoteAuthoritative;
  const oldRemotePosition=sync.remoteAuthoritative&&sync.playing
    ?sync.remotePositionMs+Math.max(0,performance.now()-(sync.remoteReceivedAt||performance.now()))
    :sync.remotePositionMs||0;
  sync.remoteAuthoritative=true;
  sync.remotePositionMs=Math.max(0,Number(payload.positionMs)||0);
  sync.remoteReceivedAt=performance.now();
  if(sync.localAudioPlaying&&runTrackWidget&&runTrackWidgetReady&&Math.abs(sync.remotePositionMs-oldRemotePosition)>1350){
    try{runTrackWidget.seekTo(sync.remotePositionMs);}catch(e){}
  }
  if((!payload.playing||payload.manual)&&sync.localAudioPlaying&&runTrackWidget&&runTrackWidgetReady){
    try{runTrackWidget.pause();}catch(e){}
    sync.localAudioPlaying=false;sync.localAudioRequested=false;
  }
  sync.durationMs=Math.max(0,Number(payload.durationMs)||sync.durationMs||199000);
  sync.progress=Math.max(0,Math.min(1,Number(payload.progress)||0));
  sync.started=!!payload.started;sync.playing=!!payload.playing;sync.finished=!!payload.finished;sync.manual=!!payload.manual;
  sync.audioFinished=sync.finished;
  if(sync.playing){
    gamePaused=false;
    if(!sync.manual&&!sync.localAudioPlaying){
      const button=$("run-pause-resume");
      if(button){button.disabled=false;button.textContent="▶　SoundCloudを同期";}
      setRunPauseScreen(true,"ホストは逃走中です。ボタンを押すとSoundCloudの音楽が同期再生されます。");
      setRunTrackStatus("HOST LIVE // PRESS BUTTON TO SYNC AUDIO");
    }else{
      setRunPauseScreen(false);
    }
  }else if(sync.started){
    gamePaused=true;setRunPauseScreen(true);
    sync.localAudioRequested=false;
  }
  if(!wasRemote||Math.abs(sync.remotePositionMs-oldRemotePosition)>1350){
    sync.cueIndex=RUN_MUSIC_CUES.findIndex(c=>c.at>sync.progress);
    if(sync.cueIndex<0)sync.cueIndex=RUN_MUSIC_CUES.length;
    sync.beatIndex=Math.floor(sync.remotePositionMs/RUN_SONG_BEAT_MS);
    if(runTrackWidget&&runTrackWidgetReady)try{runTrackWidget.seekTo(sync.remotePositionMs);}catch(e){}
  }
  setRunTrackStatus(!sync.started&&!sync.playing?"HOST // WAITING FOR SOUNDTRACK":sync.manual?"HOST RUN CLOCK // NO AUDIO":sync.playing?(sync.finished?"TRACK COMPLETE // KEEP RUNNING":"HOST LIVE // CLICK PLAY FOR LOCAL AUDIO"):"TRACK PAUSED // PRESS SPACE TO RESUME");
  refreshRunTrackMeta();
}
function broadcastRunMusicSync(force=false){
  if(!game?.multiplayer||!isHost||!realtimeChannel||!game.trackSync)return;
  const sync=game.trackSync,now=performance.now();
  if(!force&&now-(sync.lastBroadcastAt||0)<350)return;
  sync.lastBroadcastAt=now;
  realtimeChannel.send({type:"broadcast",event:"run_music_sync",payload:{
    positionMs:Math.round(sync.positionMs||0),durationMs:Math.round(sync.durationMs||0),
    progress:Number(sync.progress)||0,playing:!!sync.playing,started:!!sync.started,finished:!!sync.finished,manual:!!sync.manual
  }});
}
function receiveStageTransition(payload){
  const nextStage=payload?.stage;
  if(!game?.multiplayer||!nextStage||payload?.hostId===user?.id||!STAGE_ORDER.includes(nextStage))return;
  if(activeServer?.owner_id&&payload.hostId!==activeServer.owner_id)return;
  if(game.stage===nextStage&&gameActive)return;
  if(activeServer)activeServer.stage_id=nextStage;
  startGame(nextStage,true);
  toast("HOST TRANSITION // "+(stageNames[nextStage]||nextStage).toUpperCase(),3000);
}
function fireRunMusicCue(cue,index){
  if(!game?.levelBang)return;
  game.runIntensityTarget=cue.intensity;
  game.runBeatFlash=Math.max(game.runBeatFlash||0,.42);
  game.runAlarmPulse=Math.max(game.runAlarmPulse||0,.5);
  if(cue.id==="ignition"){
    toast("RUN SEQUENCE // KEEP MOVING",2600);playTone(66,.5,"sawtooth");
  }else if(cue.id==="warning-rise"){
    game.powerBlackout=.12;playTone(92,.24,"triangle");
  }else if(cue.id==="chase-drive"){
    game.enemies.forEach(e=>{e.musicBoost=.98;});playTone(118,.2,"sawtooth");
  }else if(cue.id==="impact-wave"){
    game.powerBlackout=.18;
    game.hazards.forEach((h,i)=>{if(h.phase==="idle"&&i%2===0)h.musicAt=Math.min(h.musicAt??.5,(game.trackSync.progress||cue.at)+.02);});
    playTone(48,.42,"sawtooth");
  }else if(cue.id==="power-drop"){
    game.powerBlackout=.72;game.enemies.forEach(e=>{e.musicBoost=.96;});playTone(42,.3,"triangle");
  }else if(cue.id==="alarm-surge"){
    game.hazards.forEach(h=>{if(h.phase==="idle")h.musicAt=Math.min(h.musicAt??.8,(game.trackSync.progress||cue.at)+.03);});
    game.powerBlackout=.2;playTone(138,.22,"sawtooth");
  }else if(cue.id==="final-pursuit"){
    game.enemies.forEach(e=>{e.musicBoost=.94;});game.runIntensityTarget=1.62;playTone(54,.45,"sawtooth");
  }else if(cue.id==="exit-burn"){
    game.powerBlackout=.08;game.runIntensityTarget=1.62;playTone(190,.24,"triangle");
  }
  if(index===RUN_MUSIC_CUES.length-1)game.trackSync.finalCue=true;
}
function updateRunMusicSync(dt){
  const sync=game?.trackSync;if(!game?.levelBang||!sync)return;
  if(sync.remoteAuthoritative&&sync.playing){
    const elapsed=Math.max(0,performance.now()-(sync.remoteReceivedAt||performance.now()));
    sync.positionMs=sync.durationMs?Math.min(sync.durationMs,sync.remotePositionMs+elapsed):sync.remotePositionMs+elapsed;
    sync.progress=sync.durationMs?Math.max(0,Math.min(1,sync.positionMs/sync.durationMs)):sync.progress;
  }else if(sync.playing&&!sync.remoteAuthoritative&&!sync.audioFinished){
    if(sync.manual||!runTrackWidgetReady||!runTrackWidget){
      sync.positionMs=(sync.positionMs||0)+dt*1000;
      sync.progress=sync.durationMs?Math.max(0,Math.min(1,sync.positionMs/sync.durationMs)):0;
    }else{
      const now=performance.now();
      if(!sync.positionQueryPending&&now-(sync.positionPollAt||0)>=350){
        sync.positionQueryPending=true;sync.positionPollAt=now;
        runTrackWidget.getPosition(position=>{
          sync.positionQueryPending=false;
          if(game?.trackSync!==sync||!sync.playing||sync.remoteAuthoritative)return;
          const value=Number(position);
          if(Number.isFinite(value)&&value>=0){
            sync.positionMs=value;
            sync.progress=sync.durationMs?Math.max(0,Math.min(1,value/sync.durationMs)):sync.progress;
          }
        });
      }
    }
    if(sync.durationMs&&sync.positionMs>=sync.durationMs){
      sync.positionMs=sync.durationMs;sync.progress=1;sync.finished=true;sync.audioFinished=true;
      setRunTrackStatus("TRACK COMPLETE // KEEP RUNNING");broadcastRunMusicSync(true);
    }
  }
  if(!sync.playing)return;
  const beat=Math.floor((sync.positionMs||0)/RUN_SONG_BEAT_MS);
  if(beat!==sync.beatIndex){sync.beatIndex=beat;sync.beatPulse=1;game.runBeatCount=(game.runBeatCount||0)+1;}
  sync.beatPulse=Math.max(0,(sync.beatPulse||0)-dt*5.8);
  game.runBeatFlash=Math.max(0,(game.runBeatFlash||0)-dt*2.8);
  game.runAlarmPulse=Math.max(0,(game.runAlarmPulse||0)-dt*2.1);
  game.powerBlackout=Math.max(0,(game.powerBlackout||0)-dt);
  while(sync.cueIndex<RUN_MUSIC_CUES.length&&sync.progress>=RUN_MUSIC_CUES[sync.cueIndex].at){
    fireRunMusicCue(RUN_MUSIC_CUES[sync.cueIndex],sync.cueIndex);sync.cueIndex++;
  }
  game.runIntensityTarget=getRunIntensityAt(sync.progress);
  game.runIntensity=THREE.MathUtils.damp(game.runIntensity??.82,game.runIntensityTarget,2.0,dt);
  // SoundCloud's cross-origin widget does not expose raw audio amplitude.
  // Drive the hospital lighting from the track's timed intensity/chorus curve and beat clock.
  const drive=THREE.MathUtils.clamp((game.runIntensity-.82)/.8,0,1);
  const beatHit=Math.max(0,sync.beatPulse||0);
  const chorus=THREE.MathUtils.smoothstep(drive,.12,.62);
  const waveformLevel=sync.playing&&!sync.manual?getRunWaveformLevel(sync.progress):null;
  const audioLevel=waveformLevel===null?chorus:THREE.MathUtils.clamp((waveformLevel-.12)/.62,0,1);
  game.runAudioLevel=THREE.MathUtils.damp(game.runAudioLevel||0,audioLevel, waveformLevel===null?3.5:10,dt);
  // Level ! stays visibly red even if the SoundCloud waveform image is blocked by CORS.
  const redTarget=THREE.MathUtils.clamp(.76+Math.max(chorus,game.runAudioLevel||0)*.24+beatHit*.08,0,1);
  game.runRedPulse=THREE.MathUtils.damp(game.runRedPulse??.76,redTarget,7.5,dt);
  game.runLightThrob=THREE.MathUtils.damp(game.runLightThrob||0,Math.max(beatHit,chorus*.72),8,dt);
  if(game.sceneRedWash){
    const base=new THREE.Color(0x260407),red=new THREE.Color(0x8d0710);
    game.sceneRedWash.copy(base).lerp(red,Math.max(.72,game.runRedPulse));
    if(scene.fog?.color)scene.fog.color.copy(new THREE.Color(0x4a0509)).lerp(new THREE.Color(0x980b14),Math.max(.72,game.runRedPulse));
  }
  if(sync.manual)setRunTrackStatus("MANUAL CLOCK // "+RUN_SONG_BPM+" BPM");
  else if(sync.remoteAuthoritative)setRunTrackStatus(sync.finished?"TRACK COMPLETE // KEEP RUNNING":sync.localAudioPlaying?"HOST SYNC // SOUNDCLOUD PLAYING":"HOST SYNC // CLICK TO SYNC SOUNDCLOUD");
  else if(sync.audioFinished)setRunTrackStatus("TRACK COMPLETE // KEEP RUNNING");
  sync.uiTimer=(sync.uiTimer||0)-dt;
  if(sync.uiTimer<=0){sync.uiTimer=.18;refreshRunTrackMeta();}
  broadcastRunMusicSync();
}
function setRunPauseScreen(show,message="音楽が停止しています。ボタンを押して逃走を再開してください。"){
  const screen=$("run-pause-screen");
  if(!screen)return;
  screen.classList.toggle("hidden",!show);
  const text=$("run-pause-message");if(text)text.textContent=message;
  if(show&&document.pointerLockElement)document.exitPointerLock();
}
function setRunFallbackAvailable(show,label="音楽なしで開始する"){
  const button=$("run-pause-fallback");
  if(!button)return;
  button.classList.toggle("hidden",!show);
  button.textContent=label;
}
function clearRunStartWatchdog(){
  if(game?.runStartWatchdog){clearTimeout(game.runStartWatchdog);game.runStartWatchdog=null;}
}
function startManualRunSequence(){
  if(!game?.levelBang||!game.trackSync||!gameActive)return;
  if(game.multiplayer&&!isHost){toast("ホストのサウンドトラック同期を待っています。");return;}
  clearRunStartWatchdog();
  const sync=game.trackSync;
  if(!sync.manual){
    sync.positionMs=0;sync.progress=0;sync.cueIndex=0;sync.beatIndex=-1;sync.beatPulse=0;
  }
  sync.manual=true;sync.remoteAuthoritative=false;sync.localAudioPlaying=false;sync.localAudioRequested=false;
  sync.audioFinished=false;sync.started=true;sync.playing=true;sync.finished=false;
  game.runStartQueued=false;gamePaused=false;
  try{if(runTrackWidgetReady)runTrackWidget?.pause();}catch(error){}
  setRunFallbackAvailable(false);
  setRunPauseScreen(false);
  setRunTrackStatus("MANUAL CLOCK // NO EXTERNAL AUDIO");
  broadcastRunMusicSync(true);refreshRunTrackMeta();
  toast("音楽なしモードで逃走を開始しました。",3000);
}
$("run-pause-resume")?.addEventListener("click",()=>{
  if(!game?.levelBang)return;
  resumeRunSequence();
});
$("run-pause-fallback")?.addEventListener("click",startManualRunSequence);
function resumeRunSequence(){
  if(!game?.levelBang||!game.trackSync||!gameActive)return;
  const sync=game.trackSync;
  if(game.multiplayer&&!isHost){
    if(!sync.remoteAuthoritative||!sync.started||!sync.playing){
      setRunPauseScreen(true,sync.started
        ?"ホストが音楽を一時停止しています。再開されるまでお待ちください。"
        :"ホストがRUN FOR YOUR LIFEを開始するまでお待ちください。");
      setRunTrackStatus(sync.started?"HOST // TRACK PAUSED":"HOST // WAITING TO START");
      return;
    }
    if(!runTrackWidget||!runTrackWidgetReady){
      setRunPauseScreen(true,"ホストは逃走中です。SoundCloudの準備ができたらボタンを押して音楽を同期してください。");
      setRunTrackStatus("HOST LIVE // SOUNDCLOUD PLAYER PREPARING");
      return;
    }
    try{
      sync.localAudioRequested=true;
      runTrackWidget.seekTo(sync.remotePositionMs||0);
      runTrackWidget.play();
      setRunTrackStatus("SOUNDCLOUD // SYNCING TO HOST");
    }catch(error){
      sync.localAudioRequested=false;
      setRunTrackStatus("LOCAL AUDIO ERROR // HOST RUN CONTINUES");
    }
    return;
  }
  if(sync.playing){
    gamePaused=false;setRunPauseScreen(false);return;
  }
  if(sync.audioFinished||sync.finished){
    sync.playing=true;sync.started=true;gamePaused=false;
    setRunFallbackAvailable(false);setRunPauseScreen(false);
    setRunTrackStatus("TRACK COMPLETE // KEEP RUNNING");
    broadcastRunMusicSync(true);refreshRunTrackMeta();return;
  }
  if(sync.manual){
    sync.playing=true;sync.started=true;sync.finished=false;sync.audioFinished=false;
    gamePaused=false;setRunFallbackAvailable(false);setRunPauseScreen(false);
    setRunTrackStatus("MANUAL CLOCK // RESUMED");
    broadcastRunMusicSync(true);refreshRunTrackMeta();return;
  }
  if(!runTrackWidget||!runTrackWidgetReady){
    if(!runTrackWidget){
      initRunTrackWidget();
      return;
    }
    if(runTrackWidgetFailed&&typeof runTrackWidget.load==="function"){
      runTrackWidgetReady=false;runTrackWidgetFailed=false;
      setRunTrackStatus("SOUNDCLOUD // RELOADING TRACK");
      setRunPauseScreen(true,"SoundCloudプレイヤーを再読み込みしています...");
      setRunFallbackAvailable(false);
      try{
        runTrackWidget.load("https://soundcloud.com/vystelmusic/level-but-its-actually-a-soundtrack-remastered-remix",{
          auto_play:false,color:"#b42c26",hide_related:true,show_comments:false,
          show_user:true,show_reposts:false,show_teaser:false,visual:false,
          callback:()=>{
            runTrackWidgetReady=true;runTrackWidgetFailed=false;
            if(runTrackWidgetReadyTimer){clearTimeout(runTrackWidgetReadyTimer);runTrackWidgetReadyTimer=null;}
            runTrackWidget.setVolume(78);
            const button=$("run-pause-resume");if(button){button.disabled=false;button.textContent="▶　SoundCloudで再生";}
            setRunTrackStatus("READY // SOUNDCLOUD PLAY");
            setRunPauseScreen(true,"SoundCloudの準備ができました。もう一度ボタンを押して再生してください。");
          }
        });
        runTrackWidgetReadyTimer=setTimeout(()=>{
          if(!runTrackWidgetReady){
            runTrackWidgetFailed=true;
            setRunFallbackAvailable(true);
            setRunPauseScreen(true,"SoundCloudの再読み込みが完了しません。再読み込みするか、音楽なしで開始できます。");
          }
        },15000);
      }catch(error){
        runTrackWidgetFailed=true;
        setRunFallbackAvailable(true);
        setRunPauseScreen(true,"SoundCloudを再読み込みできませんでした。ページを再読み込みしてください。");
        console.warn("SoundCloud widget reload:",error);
      }
      return;
    }
    const message=runTrackWidgetFailed
      ?"SoundCloudを読み込めません。もう一度試すか、音楽なしで開始できます。"
      :"SoundCloudプレイヤーを準備しています。準備完了後、もう一度ボタンを押してください。";
    setRunTrackStatus(runTrackWidgetFailed?"SOUNDCLOUD ERROR // RETRY":"SOUNDCLOUD // PREPARING");
    setRunPauseScreen(true,message);
    setRunFallbackAvailable(runTrackWidgetFailed);
    const button=$("run-pause-resume");if(button){button.disabled=false;button.textContent="▶　SoundCloudを再試行";}
    return;
  }
  if(game.runStartQueued)return;
  game.runStartQueued=true;
  const startButton=$("run-pause-resume");
  if(startButton){startButton.disabled=true;startButton.textContent="再生を開始しています...";}
  setRunPauseScreen(true,"SoundCloudの音楽を開始しています...");
  setRunTrackStatus("SOUNDCLOUD // REQUESTING PLAYBACK");
  try{
    // play() is called directly from the button/Space interaction so the browser
    // can recognize the user's gesture for the cross-origin audio iframe.
    runTrackWidget.play();
    clearRunStartWatchdog();
    game.runStartWatchdog=setTimeout(()=>{
      if(game?.levelBang&&gameActive&&game.runStartQueued&&!game.trackSync?.playing){
        game.runStartQueued=false;
        const button=$("run-pause-resume");if(button){button.disabled=false;button.textContent="▶　SoundCloudを再試行";}
        setRunFallbackAvailable(true);
        setRunPauseScreen(true,"SoundCloudから再生開始の応答がありません。再試行するか、音楽なしで逃走を開始できます。");
        setRunTrackStatus("SOUNDCLOUD PLAY TIMEOUT // FALLBACK AVAILABLE");
      }
    },12000);
  }catch(error){
    clearRunStartWatchdog();game.runStartQueued=false;
    const button=$("run-pause-resume");if(button){button.disabled=false;button.textContent="▶　SoundCloudを再試行";}
    setRunFallbackAvailable(true);
    setRunPauseScreen(true,"SoundCloudの再生を開始できませんでした。もう一度試してください。");
    setRunTrackStatus("SOUNDCLOUD PLAY REQUEST FAILED");
    toast("SoundCloudの再生を開始できませんでした。",3500);
    console.warn("SoundCloud play request:",error);
  }
}
function initRunTrackWidget(){
  const panel=$("run-track-panel");
  if(!game?.levelBang||!panel)return;
  panel.classList.remove("hidden");
  panel.setAttribute("aria-hidden","true");
  const startButton=$("run-pause-resume");
  if(startButton){startButton.disabled=false;startButton.textContent="▶　SoundCloudで再生";}
  setRunFallbackAvailable(runTrackWidgetFailed&&(!game.multiplayer||isHost));
  setRunPauseScreen(true,runTrackWidgetFailed
    ?"SoundCloudを読み込めませんでした。再試行するか、音楽なしで開始できます。"
    :"ボタンを押すとSoundCloudの音楽を再生して逃走を開始します。");
  const sync=game.trackSync;
  setRunTrackStatus(game.multiplayer&&!isHost?"HOST // WAITING FOR SOUNDTRACK":"SOUNDCLOUD // PREPARING");
  refreshRunTrackMeta();
  loadRunTrackApi().then(SC=>{
    createRunTrackWidget(SC);
    if(!runTrackWidgetBound){
      const E=SC.Widget.Events;
      const handleReady=()=>{
        if(runTrackWidgetReadyTimer){clearTimeout(runTrackWidgetReadyTimer);runTrackWidgetReadyTimer=null;}
        runTrackWidgetReady=true;runTrackWidgetFailed=false;
        runWaveformSamples=null;runWaveformLoading=false;loadRunTrackWaveform();
        try{runTrackWidget.setVolume(78);}catch(error){}
        runTrackWidget.getDuration(duration=>{
          if(game?.levelBang&&game.trackSync&&Number(duration)>0)game.trackSync.durationMs=Number(duration);
          refreshRunTrackMeta();
        });
        const button=$("run-pause-resume");
        if(button){
          button.disabled=false;
          button.textContent=game.multiplayer&&!isHost?"▶　SoundCloudを同期":"▶　SoundCloudで再生";
        }
        setRunFallbackAvailable(false);
        setRunTrackStatus(game.trackSync?.manual?"MANUAL CLOCK // NO EXTERNAL AUDIO":"READY // SOUNDCLOUD PLAY");
      };
      runTrackWidget.bind(E.READY,handleReady);
      runTrackWidget.bind(E.PLAY,()=>{
        if(!game?.levelBang||!game.trackSync||!gameActive)return;
        const state=game.trackSync;
        runTrackWidgetReady=true;runTrackWidgetFailed=false;
        clearRunStartWatchdog();game.runStartQueued=false;
        if(state.manual){
          try{runTrackWidget.pause();}catch(error){}
          return;
        }
        if(game.multiplayer&&!isHost){
          state.localAudioPlaying=true;state.localAudioRequested=false;
          gamePaused=false;setRunPauseScreen(false);
          setRunTrackStatus("SOUNDCLOUD AUDIO // HOST SYNC");
          return;
        }
        state.manual=false;state.remoteAuthoritative=false;state.localAudioRequested=false;state.audioFinished=false;
        state.started=true;state.playing=true;state.finished=false;gamePaused=false;
        const button=$("run-pause-resume");if(button)button.disabled=false;
        setRunFallbackAvailable(false);setRunPauseScreen(false);
        setRunTrackStatus("LIVE // SOUNDCLOUD PLAYING");
        broadcastRunMusicSync(true);refreshRunTrackMeta();
      });
      runTrackWidget.bind(E.PAUSE,()=>{
        if(!game?.levelBang||!game.trackSync||!gameActive)return;
        const state=game.trackSync;
        if(state.manual){state.localAudioPlaying=false;state.localAudioRequested=false;return;}
        if(state.audioFinished){setRunTrackStatus("TRACK COMPLETE // KEEP RUNNING");return;}
        if(game.multiplayer&&!isHost){
          state.localAudioPlaying=false;state.localAudioRequested=false;
          return;
        }
        state.playing=false;gamePaused=true;
        const button=$("run-pause-resume");if(button){button.disabled=false;button.textContent="▶　SoundCloudを再開";}
        setRunPauseScreen(true);
        setRunTrackStatus("TRACK PAUSED // PRESS SPACE TO RESUME");
        broadcastRunMusicSync(true);refreshRunTrackMeta();
      });
      runTrackWidget.bind(E.PLAY_PROGRESS,event=>{
        if(!game?.levelBang||!game.trackSync||game.multiplayer&&!isHost)return;
        const state=game.trackSync;
        if(Number.isFinite(event.currentPosition))state.positionMs=event.currentPosition;
        state.lastProgressAt=performance.now();
        if(Number.isFinite(event.relativePosition))state.progress=Math.max(0,Math.min(1,event.relativePosition));
        else if(state.durationMs)state.progress=Math.max(0,Math.min(1,state.positionMs/state.durationMs));
        refreshRunTrackMeta();
      });
      runTrackWidget.bind(E.SEEK,event=>{
        if(!game?.levelBang||!game.trackSync||game.multiplayer&&!isHost)return;
        const state=game.trackSync;
        if(Number.isFinite(event.currentPosition))state.positionMs=event.currentPosition;
        state.lastProgressAt=performance.now();
        if(Number.isFinite(event.relativePosition))state.progress=Math.max(0,Math.min(1,event.relativePosition));
        state.cueIndex=RUN_MUSIC_CUES.findIndex(c=>c.at>state.progress);
        if(state.cueIndex<0)state.cueIndex=RUN_MUSIC_CUES.length;
        state.beatIndex=Math.floor((state.positionMs||0)/RUN_SONG_BEAT_MS);
        refreshRunTrackMeta();broadcastRunMusicSync(true);
      });
      runTrackWidget.bind(E.FINISH,()=>{
        if(!game?.levelBang||!game.trackSync||game.multiplayer&&!isHost)return;
        const state=game.trackSync;
        state.positionMs=state.durationMs||state.positionMs;state.progress=1;
        state.playing=true;state.finished=true;state.audioFinished=true;
        state.cueIndex=RUN_MUSIC_CUES.length;
        setRunTrackStatus("TRACK COMPLETE // KEEP RUNNING");
        broadcastRunMusicSync(true);refreshRunTrackMeta();
      });
      runTrackWidget.bind(E.ERROR,()=>{
        if(!game?.levelBang||!gameActive)return;
        clearRunStartWatchdog();game.runStartQueued=false;
        runTrackWidgetReady=false;runTrackWidgetFailed=true;
        const button=$("run-pause-resume");if(button){button.disabled=false;button.textContent="▶　SoundCloudを再試行";}
        if(game.multiplayer&&!isHost){
          const state=game.trackSync;
          state.localAudioPlaying=false;state.localAudioRequested=false;
          if(state.remoteAuthoritative&&state.playing){
            gamePaused=false;setRunPauseScreen(false);
            setRunTrackStatus("LOCAL AUDIO ERROR // HOST RUN CONTINUES");
          }else{
            setRunPauseScreen(true,"ホストの開始を待っています。");
            setRunTrackStatus("LOCAL SOUNDCLOUD ERROR // WAIT FOR HOST");
          }
          return;
        }
        game.trackSync.playing=false;gamePaused=true;
        setRunFallbackAvailable(true);
        setRunPauseScreen(true,"SoundCloudの音楽を読み込めませんでした。再試行するか、音楽なしで逃走を開始できます。");
        setRunTrackStatus("SOUNDCLOUD ERROR // FALLBACK AVAILABLE");
        broadcastRunMusicSync(true);refreshRunTrackMeta();
      });
      runTrackWidgetBound=true;
      runTrackWidgetReadyTimer=setTimeout(()=>{
        if(!runTrackWidgetReady&&game?.levelBang&&gameActive){
          runTrackWidgetFailed=true;
          setRunFallbackAvailable(!game.multiplayer||isHost);
          setRunPauseScreen(true,"SoundCloudプレイヤーの準備が完了しません。再読み込みするか、音楽なしで開始できます。");
          setRunTrackStatus("SOUNDCLOUD READY TIMEOUT // FALLBACK AVAILABLE");
        }
      },15000);
    }
    if(runTrackWidgetReady){
      runTrackWidget.seekTo(0);
      runTrackWidget.getDuration(duration=>{
        if(game?.levelBang&&game.trackSync&&Number(duration)>0)game.trackSync.durationMs=Number(duration);
        refreshRunTrackMeta();
      });
    }
  }).catch(error=>{
    console.warn("SoundCloud Widget API unavailable:",error);
    runTrackWidgetFailed=true;
    if(game?.levelBang&&gameActive){
      game.runStartQueued=false;clearRunStartWatchdog();
      const button=$("run-pause-resume");if(button){button.disabled=false;button.textContent="▶　SoundCloudを再試行";}
      setRunFallbackAvailable(!game.multiplayer||isHost);
      setRunPauseScreen(true,"SoundCloudのプレイヤーAPIを読み込めません。再読み込みするか、音楽なしで逃走を開始できます。");
      setRunTrackStatus("SOUNDCLOUD API ERROR // FALLBACK READY");
    }
  });
}
function resetRunTrackForNonRunStage(){
  $("run-track-panel")?.classList.add("hidden");
  if(runTrackWidget&&runTrackWidgetReady){try{runTrackWidget.pause();}catch(e){}}
}
function buildRunStage(){
  const players=game.playerCount||1,extra=Math.max(0,Math.min(7,players)-1),rng=seededRandom((game.multiplayer?activeServer?.id:"solo-run")+"|level-!");
  const runLength=1080+extra*18,runEnd=28-runLength,runWidth=7.4+extra*.42;
  game.runEnd=runEnd;game.runHalfWidth=runWidth/2-.9;game.runHospitalMaterials=null;game.runHospitalGeometry=null;
  game.levelBang=true;game.fuses=0;game.required=0;game.relayRequired=0;game.runLightCount=0;
  game.pickups=[];game.relays=[];game.batteryCells=[];game.flickers=[];game.obstacles=[];game.hazards=[];
  game.mission={phase:"escape",item_count:0,item_target:0,relay_count:0,relay_target:0,activated_relays:[],collected_items:[],key_found:true};
  game.trackSync={positionMs:0,durationMs:199000,progress:0,playing:false,started:false,manual:false,remoteAuthoritative:false,cueIndex:0,beatIndex:-1,beatPulse:0,lastBroadcastAt:0,uiTimer:0,finished:false,audioFinished:false};
  game.runIntensity=.82;game.runIntensityTarget=.82;game.runRedPulse=0;game.runLightThrob=0;
  scene.background=new THREE.Color(0x080203);game.sceneRedWash=scene.background;scene.fog=new THREE.Fog(0x260608,15,96);
  const floorTex=makeRunCarpetTexture();
  const floorMat=new THREE.MeshStandardMaterial({map:floorTex,color:0xb8b5ac,roughness:.86,metalness:.015});
  const runWallTex=makeRunWallTexture();
  const wallMat=new THREE.MeshStandardMaterial({map:runWallTex,bumpMap:runWallTex,bumpScale:.018,color:0xffffff,roughness:.94,metalness:.02});
  const runCenter=(28+runEnd)/2;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(runWidth,runLength),floorMat);
  floor.rotation.x=-Math.PI/2;floor.position.set(0,-.08,runCenter);floor.receiveShadow=true;scene.add(floor);
  const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(runWidth,runLength),new THREE.MeshStandardMaterial({color:0x191718,roughness:.96}));
  ceiling.rotation.x=Math.PI/2;ceiling.position.set(0,4.48,runCenter);scene.add(ceiling);
  const leftWall=new THREE.Mesh(new THREE.BoxGeometry(.52,4.56,runLength+.8),wallMat);
  const rightWall=leftWall.clone();leftWall.position.set(-runWidth/2,2.2,runCenter);rightWall.position.set(runWidth/2,2.2,runCenter);
  leftWall.castShadow=rightWall.castShadow=true;leftWall.receiveShadow=rightWall.receiveShadow=true;scene.add(leftWall,rightWall);
  // Hospital crash rails, red emergency guide strips and exposed ceiling conduits.
  const baseMat=new THREE.MeshStandardMaterial({color:0x303536,metalness:.48,roughness:.7});
  const handrailMat=new THREE.MeshStandardMaterial({color:0x858b86,metalness:.72,roughness:.38});
  const redGuideMat=new THREE.MeshStandardMaterial({color:0x8f2724,emissive:0x8d0907,emissiveIntensity:.72,roughness:.52});
  for(const side of [-1,1]){
    const base=new THREE.Mesh(new THREE.BoxGeometry(.12,.32,runLength),baseMat);
    base.position.set(side*(runWidth/2-.57),.08,runCenter);scene.add(base);
    const redLine=new THREE.Mesh(new THREE.BoxGeometry(.06,.13,runLength),redGuideMat);
    redLine.position.set(side*(runWidth/2-.49),.34,runCenter);scene.add(redLine);
    const handrail=new THREE.Mesh(new THREE.BoxGeometry(.12,.085,runLength),handrailMat);
    handrail.position.set(side*(runWidth/2-.27),1.02,runCenter);scene.add(handrail);
    const lowerBumper=new THREE.Mesh(new THREE.BoxGeometry(.09,.22,runLength),baseMat);
    lowerBumper.position.set(side*(runWidth/2-.3),.37,runCenter);scene.add(lowerBumper);
    addRunConduit(side*(runWidth/2-.65),runEnd,runLength);
  }
  // Patient-room doors, observation windows and ward signs.

  let doorIndex=0;
  for(let z=18;z>runEnd+18;z-=25+rng()*5){
    const side=doorIndex%2===0?-1:1;
    addRunDoor(side,z,doorIndex,runWidth);
    if(doorIndex%3===1)addRunDoor(-side,z-9,doorIndex+1,runWidth);
    doorIndex++;
  }
  // Red emergency ceiling lamps flicker independently, leaving deep crimson pools of light.
  let fixtureIndex=0;
  for(let z=25;z>runEnd+10;z-=10.2+rng()*1.6){
    const x=(fixtureIndex%2===0?-.62:.62);
    addRunFluorescent(z,x,"emergency");
    if(fixtureIndex%3===1){
      addRunFluorescent(z-3,(fixtureIndex%2===0?-1:1)*(runWidth/2-.7),"alarm");
    }
    fixtureIndex++;
  }
  const wardLabels=["WARD A / 101","ICU // RESTRICTED","NURSE STATION","SURGICAL WARD","WARD B / 204","EMERGENCY ROUTE"];
  let panelIndex=0;
  for(let z=12;z>runEnd+20;z-=37+rng()*12){
    const side=panelIndex%2===0?-1:1;
    const plate=new THREE.Mesh(new THREE.BoxGeometry(.13,.54,.84),new THREE.MeshStandardMaterial({color:0x313b39,metalness:.32,roughness:.7}));
    plate.position.set(side*(runWidth/2-.29),1.82,z);scene.add(plate);
    const display=new THREE.Mesh(new THREE.PlaneGeometry(.72,.25),makeRunSign(wardLabels[panelIndex%wardLabels.length],"#ffaaa0"));
    display.position.set(side*(runWidth/2-.205),2.55,z);display.rotation.y=-side*Math.PI/2;scene.add(display);
    panelIndex++;
  }
  // Narrow ceiling utility trays, vents, and structural cross-members break up the long perspective.
  const industrial=new THREE.MeshStandardMaterial({color:0x171a19,metalness:.55,roughness:.64});
  for(let z=8;z>runEnd;z-=37+rng()*8){
    const vent=new THREE.Mesh(new THREE.BoxGeometry(2.5,.16,.95),industrial);vent.position.set(0,4.34,z);scene.add(vent);
    for(let x of [-.95,-.62,-.29,.04,.37,.7,.99]){
      const fin=new THREE.Mesh(new THREE.BoxGeometry(.035,.07,.78),new THREE.MeshStandardMaterial({color:0x343836,metalness:.6,roughness:.45}));
      fin.position.set(x,4.235,z);scene.add(fin);
    }
    const beam=new THREE.Mesh(new THREE.BoxGeometry(runWidth,.11,.16),industrial);beam.position.set(0,4.38,z-1.2);scene.add(beam);
  }
  const floorMarkMat=new THREE.MeshStandardMaterial({color:0x57201f,emissive:0x330908,emissiveIntensity:.22,roughness:.85});
  for(let z=-14;z>runEnd;z-=27){
    const mark=new THREE.Mesh(new THREE.BoxGeometry(1.65,.012,.055),floorMarkMat);mark.position.set(0,.012,z);scene.add(mark);
    const sideLine=new THREE.Mesh(new THREE.BoxGeometry(.055,.012,20),floorMarkMat);
    sideLine.position.set(0,.012,z-10);scene.add(sideLine);
  }
  const hazardMetal=new THREE.MeshStandardMaterial({color:0x343633,metalness:.62,roughness:.46});
  const hazardWarning=new THREE.MeshStandardMaterial({color:0x6f211b,emissive:0xff2819,emissiveIntensity:1.3,roughness:.4});
  const obstacleCount=58+extra*3;
  for(let i=0;i<obstacleCount;i++){
    const z=2-i*((runLength-74)/Math.max(1,obstacleCount-1)),side=i%2===0?-1:1;
    game.obstacles.push(addRunObstacle(z,side,i,rng));
  }
  const hazardCount=8+extra;
  for(let i=0;i<hazardCount;i++){
    const z=-12-i*((runLength-92)/Math.max(1,hazardCount-1));
    const kind=i%2===0?"falling-beam":"crossing-cart",group=new THREE.Group();
    if(kind==="falling-beam"){
      const beam=new THREE.Mesh(new THREE.BoxGeometry(3.5,.34,.62),hazardMetal);beam.castShadow=true;beam.receiveShadow=true;group.add(beam);
      for(const x of [-1.58,1.58]){const bracket=new THREE.Mesh(new THREE.BoxGeometry(.12,.42,.16),hazardWarning);bracket.position.set(x,.26,0);group.add(bracket);}
      group.position.set(i%4===0?-2.7:2.7,3.48,z);
    }else{
      const body=new THREE.Mesh(new THREE.BoxGeometry(1.55,1.08,1.25),hazardMetal);body.position.y=.62;body.castShadow=true;body.receiveShadow=true;group.add(body);
      const lamp=new THREE.Mesh(new THREE.BoxGeometry(.72,.12,.05),hazardWarning);lamp.position.set(0,.78,-.64);group.add(lamp);
      const wheelGeo=new THREE.CylinderGeometry(.16,.16,.12,10);
      for(const x of [-.62,.62])for(const zOff of [-.42,.42]){const wheel=new THREE.Mesh(wheelGeo,hazardMetal);wheel.rotation.z=Math.PI/2;wheel.position.set(x,.18,zOff);group.add(wheel);}
      group.position.set((i%4===1?1:-1)*(game.runHalfWidth-1.2),0,z);
    }
    scene.add(group);
    const warning=new THREE.Mesh(new THREE.RingGeometry(.75,1.15,24),new THREE.MeshBasicMaterial({color:0xff3a26,transparent:true,opacity:.38,side:THREE.DoubleSide,depthWrite:false}));
    warning.rotation.x=-Math.PI/2;warning.position.set(group.position.x,.025,z);warning.visible=false;scene.add(warning);
    game.hazards.push({kind,group,warning,phase:"idle",timer:0,progress:0,originX:group.position.x,
      musicAt:.105+(i/Math.max(1,hazardCount-1))*.76,
      hx:kind==="falling-beam"?1.95:1.0,hz:kind==="falling-beam"?.48:.9,active:false,hitbox:false,seed:rng()*10});
  }
  camera.position.set(0,1.65,28);yaw=0;pitch=0;camera.rotation.set(0,0,0,"YXZ");
  // Level ! is a pure survival sprint. There are no signal fragments, relays, keys or battery pickups.
  game.exit=createExit(0,runEnd,0xff6154);
  spawnRunEnemies();
  scene.add(new THREE.HemisphereLight(0xd57872,0x090304,.19));
  const fill=new THREE.PointLight(0xff1712,.92,82,2);fill.position.set(0,2.35,runEnd/2);scene.add(fill);
  const exitGlow=new THREE.PointLight(0xff281e,1.35,20,2);exitGlow.position.set(0,2,runEnd+4);scene.add(exitGlow);
}
function startGame(stage,multiplayer){
  if(!renderer||!scene)return toast("3Dエンジンがまだ準備できていません。");
  if(!stage)stage="level-0";
  if(camera)camera.children.slice().filter(o=>["playerTorch","playerTorchTarget","playerTorchBeam","playerTorchFill"].includes(o.name)).forEach(o=>camera.remove(o));
  disposeScene();scene=new THREE.Scene();scene.add(camera);
  gameMode=multiplayer?"multi":"solo";gamePaused=false;
  game={stage,multiplayer,playerCount:multiplayer?Math.max(1,activeServer?.current_players||1):1,hp:100,stamina:100,battery:100,batteryCells:[],fuses:0,required:3,abilityCooldown:0,abilityTime:0,scanTime:0,scanMarkers:[],monster:null,enemies:[],hazards:[],exit:null,pickups:[],relays:[],flickers:[],obstacles:[],exhausted:false,downed:false,downTimer:0,downDuration:25,reviveTarget:null,reviveProgress:0,reviveSendTimer:0,reviveInvuln:0,eliminated:false,horrorTimer:4+Math.random()*5,horrorPulseTimer:0,torchGlitchTimer:7+Math.random()*7,torchGlitch:0,levelBang:false,sendTimer:0,heartbeat:0,stepTimer:0,hitCooldown:0,escaped:false,mission:null,bobPhase:0,threatScale:localStorage.getItem("br_threat")==="casual"?.82:localStorage.getItem("br_threat")==="nightmare"?1.4:1};
  remotes.clear();gameActive=true;
  camera.fov=75;camera.updateProjectionMatrix();
  if(stage==="level-!")buildRunStage();else buildMazeStage(stage);
  if(stage==="level-!")initRunTrackWidget();else resetRunTrackForNonRunStage();
  toggleFlashlight(true);
  $("hud-level").textContent=stageNames[stage]||stage.toUpperCase();
  $("hud-character").textContent=stage==="level-!"?"RUN SEQUENCE / ALWAYS SPRINT":(characterNames[selectedCharacter]||"MIKA")+" / "+({mika:"AFTERIMAGE",ren:"CLAIRVOYANCE",yui:"SANCTUARY"}[selectedCharacter]);
  $("game-ui").classList.toggle("run-mode",stage==="level-!");
  $("touch-controls")?.classList.toggle("run-mode",stage==="level-!");
  const help=$("hud-help");if(help)help.innerHTML=stage==="level-!"?"W A S D　MOVE // ALWAYS SPRINT<br>N　MOUSE LOCK　/　F　FLASHLIGHT<br>SPACE　START / RESUME MUSIC + RUN　/　E　INTERACT　/　ESC　PAUSE":"W A S D　MOVE<br>SHIFT　SPRINT　/　CTRL　CROUCH / QUIET<br>N　MOUSE LOCK　/　F　FLASHLIGHT<br>Q　SKILL　/　E　INTERACT<br>ESC　PAUSE";
  updateHUD();renderPerformanceToggle();$("game-ui").classList.remove("hidden");$("game-result").classList.add("hidden");$("shell").classList.add("hidden");
  if(settings.audio&&!game.levelBang)startAmbient();
  if(navigator.vibrate&&quality!=="low")navigator.vibrate(20);
  if(multiplayer){
    loadSharedMission();
    if(realtimeChannel)syncPresence();
  }
  toast(stage==="level-!"?"W A S D：常時ダッシュ / SPACE：音楽スタート／再開 / N：マウス固定 / F：ライト / Qスキル無効":"N：マウス固定 / F：ライト / Q："+({mika:"AFTERIMAGE",ren:"CLAIRVOYANCE",yui:"SANCTUARY"}[selectedCharacter]),3800);
}
function blocked(x,z){
  if(!game)return true;
  if(game.levelBang){
    if(Math.abs(x)>(game.runHalfWidth||5.2)||z>62||z<(game.runEnd||-410)-12)return true;
    const debris=game.obstacles.some(o=>o.active!==false&&Math.abs(x-o.x)<o.hx&&Math.abs(z-o.z)<o.hz);
    const hazards=(game.hazards||[]).some(o=>o.hitbox&&Math.abs(x-o.group.position.x)<o.hx&&Math.abs(z-o.group.position.z)<o.hz);
    return debris||hazards;
  }
  const {grid,gridSize:n,tile}=game;
  const samples=[[0,0],[.28,0],[-.28,0],[0,.28],[0,-.28]];
  return samples.some(([dx,dz])=>{
    const c=Math.round((x+dx)/tile+(n-1)/2),r=Math.round((z+dz)/tile+(n-1)/2);
    return r<0||c<0||r>=n||c>=n||grid[r][c]===1;
  });
}
function applyMissionSnapshot(row){
  if(!game||!row)return;
  if(game.levelBang){
    game.mission={phase:"escape",item_count:0,item_target:0,relay_count:0,relay_target:0,activated_relays:[],collected_items:[],key_found:true};
    updateHUD();return;
  }
  const previous=game.mission?.phase;
  game.mission={
    ...row,
    activated_relays:Array.isArray(row.activated_relays)?row.activated_relays:[],
    collected_items:Array.isArray(row.collected_items)?row.collected_items:[]
  };
  game.fuses=Number(row.item_count)||0;game.required=Number(row.item_target)||game.required;
  game.relayRequired=Number(row.relay_target)||game.relayRequired;
  game.pickups.forEach(p=>{
    const collected=game.mission.phase!=="collect"||game.mission.collected_items.includes(p.id);
    if(collected&&!p.collected){p.collected=true;scene.remove(p.group);}
  });
  game.relays.forEach(r=>{
    r.activated=game.mission.activated_relays.includes(r.id);
    r.group.visible=game.mission.phase==="relay";
    r.group.traverse(o=>{if(o.material?.emissive){o.material.emissive.set(r.activated?0x4d5a55:0x8cf2a3);o.material.emissiveIntensity=r.activated?.18:1.4;}});
    if(r.gate)r.gate.visible=!r.activated;
  });
  if(game.keyItem)game.keyItem.group.visible=game.mission.phase==="key";
  if(previous&&previous!==game.mission.phase){
    const labels={collect:"SIGNAL FRAGMENTS",relay:"REACTIVATE THE RELAYS",key:"FIND THE MASTER KEY",escape:"REACH THE EXIT"};
    toast("MISSION UPDATED // "+(labels[game.mission.phase]||game.mission.phase.toUpperCase()),4200);
    playTone(game.mission.phase==="escape"?740:540,.16);
  }
  updateHUD();
}
async function loadSharedMission(){
  if(!activeServer||!game?.multiplayer||game.levelBang)return;
  const {data,error}=await supabase.from("backrooms_missions").select("*").eq("server_id",activeServer.id).maybeSingle();
  if(error){console.warn("mission sync:",error.message);return;}
  if(data)applyMissionSnapshot(data);
}
async function advanceMission(kind,objectiveId=null){
  if(!game?.mission||game.levelBang)return;
  if(game.multiplayer&&activeServer){
    const {data,error}=await supabase.rpc("backrooms_progress_mission",{p_server:activeServer.id,p_kind:kind,p_objective_id:objectiveId});
    if(error){toast("MISSION SYNC ERROR // "+error.message,3600);return;}
    if(data)applyMissionSnapshot(data);
    return;
  }
  const m=game.mission;
  if(kind==="item"&&m.phase==="collect"&&objectiveId){
    if(!Array.isArray(m.collected_items))m.collected_items=[];
    if(!m.collected_items.includes(objectiveId)){
      m.collected_items.push(objectiveId);
      m.item_count=Math.min(m.item_target,m.item_count+1);game.fuses=m.item_count;
      if(m.item_count>=m.item_target)m.phase="relay";
    }
  }else if(kind==="relay"&&m.phase==="relay"&&!m.activated_relays.includes(objectiveId)){
    m.activated_relays.push(objectiveId);m.relay_count++;
    if(m.relay_count>=m.relay_target)m.phase="key";
  }else if(kind==="key"&&m.phase==="key"){m.key_found=true;m.phase="escape";}
  applyMissionSnapshot(m);
}
function sendRoomEvent(event,payload){
  if(!game?.multiplayer||!realtimeChannel)return;
  realtimeChannel.send({type:"broadcast",event,payload:{...payload,senderId:user?.id,ts:Date.now()}});
}
function persistMemberState(extra={}){
  if(!game?.multiplayer||!activeServer||!user)return;
  const patch={
    x:camera?.position.x||0,z:camera?.position.z||0,yaw,
    hp:Math.max(0,Math.round(game.hp||0)),alive:!game.eliminated,
    downed:!!game.downed,downed_at:game.downed?new Date().toISOString():null,
    last_seen:new Date().toISOString(),...extra
  };
  supabase.from("backrooms_members").update(patch).eq("server_id",activeServer.id).eq("user_id",user.id)
    .then(({error})=>{if(error)console.warn("member state sync:",error.message);});
}
function setRemoteDowned(uid,downed,progress=0,reviverId=null){
  const remote=remotes.get(uid);if(!remote)return;
  remote.downed=!!downed;remote.reviveProgress=Number(progress)||0;remote.reviveBy=reviverId;
  if(remote.actor)remote.actor.rotation.z=remote.downed?-Math.PI/2:0;
  if(remote.nameSprite){
    remote.nameSprite.rotation.z=0;
    remote.nameSprite.position.y=remote.downed?1.52:2;
  }
  if(remote.nameCtx&&remote.tex){
    const ctx=remote.nameCtx;ctx.clearRect(0,0,256,64);
    ctx.fillStyle=remote.downed?"rgba(38,7,7,.92)":"rgba(4,7,6,.72)";ctx.fillRect(0,8,256,48);
    ctx.strokeStyle=remote.downed?"rgba(220,94,82,.85)":"rgba(186,204,158,.42)";ctx.strokeRect(5,9,246,46);
    ctx.fillStyle=remote.downed?"#ff9e91":"#e4eadb";ctx.font=remote.downed?"bold 17px monospace":"24px sans-serif";ctx.textAlign="center";
    ctx.fillText(remote.downed?"DOWNED // "+String(remote.name).slice(0,10):String(remote.name).slice(0,18),128,40);
    remote.tex.needsUpdate=true;
  }
  if(remote.body?.material){
    remote.body.material.color.set(remote.downed?0x6e3934:(remote.charId==="ren"?0x7b9b9c:remote.charId==="yui"?0xc1b7a0:0x98a67c));
  }
}
function enterDownedState(){
  if(!game||game.downed||!gameActive)return;
  if(!game.multiplayer||game.playerCount<2){finishGame(false);return;}
  game.downed=true;game.hp=0;game.stamina=0;game.exhausted=true;
  game.downDuration=25;game.downTimer=25;game.reviveProgress=0;game.reviveInvuln=0;
  $("downed-overlay")?.classList.remove("hidden");
  const timer=$("downed-timer");if(timer)timer.textContent="25";
  if(camera){camera.position.y=.72;camera.rotation.z=.12;}
  sendRoomEvent("player_state",{userId:user.id,username,characterId:selectedCharacter,downed:true,x:camera.position.x,z:camera.position.z,yaw});
  realtimeChannel?.track({user_id:user.id,username,character_id:selectedCharacter,downed:true,online_at:new Date().toISOString()});
  persistMemberState({hp:0,alive:true,downed:true,downed_at:new Date().toISOString()});
  playTone(42,.48,"sawtooth");toast("DOWNED // WAIT FOR YOUR TEAM",3200);updateHUD();
}
function reviveLocalPlayer(){
  if(!game?.downed)return;
  game.downed=false;game.hp=55;game.stamina=42;game.exhausted=false;
  game.downTimer=0;game.reviveProgress=0;game.reviveInvuln=3.5;
  $("downed-overlay")?.classList.add("hidden");
  if(camera){camera.position.y=1.22;camera.rotation.z=0;}
  realtimeChannel?.track({user_id:user.id,username,character_id:selectedCharacter,downed:false,online_at:new Date().toISOString()});
  persistMemberState({hp:55,alive:true,downed:false,downed_at:null});
  playTone(520,.34,"sine");toast("REVIVED // GET BACK UP",2600);updateHUD();
}
function handleRemotePlayerState(payload){
  if(!payload?.userId||payload.userId===user?.id)return;
  const remote=ensureRemote(payload.userId,payload.username||"SURVIVOR",payload.characterId||"mika");
  if(Number.isFinite(payload.x)&&Number.isFinite(payload.z))remote.group.position.set(payload.x,0,payload.z);
  setRemoteDowned(payload.userId,!!payload.downed,0,null);
}
function handleReviveProgress(payload){
  if(!payload?.targetId||!payload?.reviverId)return;
  const progress=Math.max(0,Math.min(1,Number(payload.progress)||0));
  if(payload.targetId===user?.id&&game?.downed){
    game.reviveProgress=progress;
    const bar=$("downed-progress");if(bar)bar.style.width=(progress*100)+"%";
    const hint=$("downed-help");if(hint)hint.textContent="救助中 — "+Math.round(progress*100)+"%";
  }else{
    setRemoteDowned(payload.targetId,true,progress,payload.reviverId);
  }
}
function handleReviveCancel(payload){
  if(!payload?.targetId)return;
  if(payload.targetId===user?.id&&game?.downed){
    game.reviveProgress=0;
    const bar=$("downed-progress");if(bar)bar.style.width="0%";
    const hint=$("downed-help");if(hint)hint.textContent="仲間が近くに来たら救助できます";
  }else{
    const remote=remotes.get(payload.targetId);
    if(remote&&remote.reviveBy===payload.reviverId)setRemoteDowned(payload.targetId,true,0,null);
  }
}
function handleReviveComplete(payload){
  if(!payload?.targetId)return;
  if(payload.targetId===user?.id)reviveLocalPlayer();
  else setRemoteDowned(payload.targetId,false,0,null);
}
function cancelRevive(){
  if(!game?.reviveTarget||game.reviveCompleting)return;
  sendRoomEvent("revive_cancel",{targetId:game.reviveTarget,reviverId:user.id});
  const remote=remotes.get(game.reviveTarget);
  if(remote&&remote.reviveBy===user.id)setRemoteDowned(game.reviveTarget,true,0,null);
  game.reviveTarget=null;game.reviveProgress=0;game.reviveSendTimer=0;
}
async function completeRevive(targetId){
  if(!game?.reviveTarget||game.reviveTarget!==targetId||game.reviveCompleting)return;
  game.reviveCompleting=true;
  try{
    const {data,error}=await supabase.rpc("backrooms_revive_member",{p_server:activeServer.id,p_target:targetId});
    if(error)throw error;
    if(data!==true)throw new Error("対象プレイヤーはすでに復活しているか、救助できません。");
    sendRoomEvent("revive_complete",{targetId,reviverId:user.id});
    setRemoteDowned(targetId,false,0,null);
    const remote=remotes.get(targetId);
    toast("RESCUE COMPLETE // "+(remote?.name||"SURVIVOR").toUpperCase(),2600);
    if($("revive-hud"))$("revive-hud").classList.add("hidden");
  }catch(error){
    toast("救助に失敗しました: "+(error?.message||"通信エラー"),3600);
    const remote=remotes.get(targetId);if(remote)setRemoteDowned(targetId,true,0,null);
    const bar=$("revive-progress");if(bar)bar.style.width="0%";
  }finally{
    game.reviveTarget=null;game.reviveProgress=0;game.reviveSendTimer=0;game.reviveCompleting=false;
  }
}
function updateRevive(dt){
  const hud=$("revive-hud"),bar=$("revive-progress"),label=$("revive-label");
  if(!game?.multiplayer||game.downed){
    if(hud)hud.classList.add("hidden");
    if(game?.reviveTarget)cancelRevive();
    return;
  }
  let best=null;
  for(const [uid,remote] of remotes){
    if(!remote.downed)continue;
    const distance=Math.hypot(camera.position.x-remote.group.position.x,camera.position.z-remote.group.position.z);
    if(distance<3.4&&(!best||distance<best.distance))best={uid,remote,distance};
  }
  if(!best){
    if(game.reviveTarget)cancelRevive();
    if(hud)hud.classList.add("hidden");
    return;
  }
  if(hud)hud.classList.remove("hidden");
  if(label)label.textContent=best.remote.reviveBy&&best.remote.reviveBy!==user.id?"仲間が救助中":"E を長押しして救助";
  if(!keys.KeyE){
    if(game.reviveTarget)cancelRevive();
    if(bar)bar.style.width=(Math.max(0,best.remote.reviveProgress||0)*100)+"%";
    return;
  }
  if(best.remote.reviveBy&&best.remote.reviveBy!==user.id)return;
  if(game.reviveTarget&&game.reviveTarget!==best.uid)cancelRevive();
  if(!game.reviveTarget){game.reviveTarget=best.uid;game.reviveProgress=0;best.remote.reviveBy=user.id;}
  game.reviveProgress=Math.min(1,game.reviveProgress+dt/4.2);
  best.remote.reviveProgress=game.reviveProgress;
  if(bar)bar.style.width=(game.reviveProgress*100)+"%";
  game.reviveSendTimer=(game.reviveSendTimer||0)-dt;
  if(game.reviveSendTimer<=0){
    game.reviveSendTimer=.18;
    sendRoomEvent("revive_progress",{targetId:best.uid,reviverId:user.id,progress:game.reviveProgress});
  }
  if(game.reviveProgress>=1&&!game.reviveCompleting){
    completeRevive(best.uid);
  }
}
function updateHUD(){
  if(!game)return;
  $("hp-fill").style.width=game.hp+"%";$("stamina-fill").style.width=game.stamina+"%";
  if(game.levelBang){
    const routeLength=Math.max(1,28-(game.runEnd||-1031));
    const progress=Math.max(0,Math.min(1,(28-camera.position.z)/routeLength));
    $("hud-objective-title").textContent="RUN FOR YOUR LIFE // ESCAPE";
    $("hud-objective-text").textContent="音楽に合わせて走り続けろ。出口まで逃げ切れ。";
    const phaseEl=$("mission-phase"),progressText=$("mission-progress-text"),bar=$("mission-progress-bar");
    if(phaseEl)phaseEl.textContent="PURSUIT // ACTIVE";
    if(progressText)progressText.textContent=Math.floor(progress*100)+"% // ROUTE CLEARED";
    if(bar)bar.style.width=(progress*100)+"%";
    const lamp=$("hud-light-state"),skill=$("hud-skill-state"),battery=$("battery-fill");
    const drive=Math.max(0,Math.min(1,((game.runIntensity??.82)-.82)/.8));
    const fatigue=$("hud-fatigue");if(fatigue)fatigue.textContent=game.downed?"DOWNED // WAIT FOR REVIVE":"MUSIC DRIVE // "+Math.round(drive*100)+"%";
    if(lamp)lamp.textContent=(game.flashlight?.visible?"LIGHT // ON":"LIGHT // OFF")+" · BAT "+Math.ceil(game.battery)+"%";
    if(skill)skill.textContent="SKILLS // DISABLED";
    if(battery)battery.style.width=Math.max(0,Math.min(100,game.battery))+"%";
    const enemyCount=$("hud-enemy-count");if(enemyCount)enemyCount.textContent=String(game.enemies?.length||0).padStart(2,"0");
    const party=$("hud-party-count");if(party)party.textContent=String(game.playerCount||1).padStart(2,"0");
    const hpValue=$("hp-value");if(hpValue)hpValue.textContent=Math.ceil(game.hp)+"";
    const staminaValue=$("stamina-value");if(staminaValue)staminaValue.textContent=Math.ceil(game.stamina)+"";
    const batteryValue=$("battery-value");if(batteryValue)batteryValue.textContent=Math.ceil(game.battery)+"%";
    refreshRunTrackMeta();return;
  }
  const m=game.mission||{phase:"collect",item_count:game.fuses||0,item_target:game.required||3,relay_count:0,relay_target:game.relayRequired||3};
  const labels={collect:["01 / RECOVER","残留シグナルを回収"],relay:["02 / RESTORE","中継装置を再起動"],key:["03 / MASTER KEY","マスターキーを探す"],escape:["04 / ESCAPE","出口まで移動する"],complete:["COMPLETE","脱出成功"]};
  const [phase,title]=labels[m.phase]||labels.collect;
  $("hud-objective-title").textContent=game.levelBang?"RUN FOR YOUR LIFE // "+title:title;
  let count=0,total=1,detail="";
  if(m.phase==="collect"){count=m.item_count;total=m.item_target;detail=count+" / "+total+" 信号片";}
  else if(m.phase==="relay"){count=m.relay_count;total=m.relay_target;detail=count+" / "+total+" 中継装置";}
  else if(m.phase==="key"){count=m.key_found?1:0;total=1;detail="マスターキーを回収";}
  else{count=1;total=1;detail="出口を目指せ";}
  $("hud-objective-text").textContent=(game.levelBang?"追跡者を振り切れ　・　":"")+detail;
  const phaseEl=$("mission-phase"),progressText=$("mission-progress-text"),bar=$("mission-progress-bar"),lamp=$("hud-light-state"),skill=$("hud-skill-state"),battery=$("battery-fill");
  const fatigue=$("hud-fatigue");if(fatigue)fatigue.textContent=game.downed?"DOWNED // WAIT FOR REVIVE":game.levelBang?(game.exhausted?"EXHAUSTED // RECOVER STAMINA":game.stamina<28?"LOW STAMINA // PACE YOUR SPRINTS":"SPRINT METER // MANAGE YOUR BREATH"):"";
  if(phaseEl)phaseEl.textContent=phase;
  if(progressText)progressText.textContent=detail;
  if(bar)bar.style.width=Math.max(0,Math.min(100,count/Math.max(1,total)*100))+"%";
  if(lamp)lamp.textContent=(game.flashlight?.visible?"LIGHT // ON":"LIGHT // OFF")+" · BAT "+Math.ceil(game.battery)+"%";
  if(skill){const remaining=Math.ceil(Math.max(0,game.abilityCooldown||0));skill.textContent="Q // "+(remaining>0?"RECHARGE "+remaining+"s":"READY");}
  if(battery)battery.style.width=Math.max(0,Math.min(100,game.battery))+"%";
  const enemyCount=$("hud-enemy-count");if(enemyCount)enemyCount.textContent=String(game.enemies?.length||0).padStart(2,"0");
  const party=$("hud-party-count");if(party)party.textContent=String(game.playerCount||1).padStart(2,"0");
  const hpValue=$("hp-value");if(hpValue)hpValue.textContent=Math.ceil(game.hp)+"";
  const staminaValue=$("stamina-value");if(staminaValue)staminaValue.textContent=Math.ceil(game.stamina)+"";
  const batteryValue=$("battery-value");if(batteryValue)batteryValue.textContent=Math.ceil(game.battery)+"%";
}
function interact(){
  if(!game||!gameActive||game.downed)return;
  if(game.multiplayer){
    const downedMate=[...remotes.values()].some(r=>r.downed&&Math.hypot(camera.position.x-r.group.position.x,camera.position.z-r.group.position.z)<3.4);
    if(downedMate){toast("E を長押しして仲間を救助");return;}
  }
  const p=new THREE.Vector2(camera.position.x,camera.position.z);
  if(game.mission?.phase==="relay"){
    const relay=game.relays.filter(r=>!r.activated).map(entry=>({entry,distance:p.distanceTo(new THREE.Vector2(entry.group.position.x,entry.group.position.z))})).sort((a,b)=>a.distance-b.distance)[0];
    if(relay&&relay.distance<3.5){relay.entry.activated=true;advanceMission("relay",relay.entry.id);toast("RELAY ONLINE // "+relay.entry.id.toUpperCase());playTone(610,.18);return;}
    toast("近くに起動できる中継装置がない。");return;
  }
  const e=new THREE.Vector2(game.exit.position.x,game.exit.position.z);
  if(p.distanceTo(e)<4.2){
    if(game.levelBang||game.mission?.phase==="escape"||game.mission?.phase==="complete")finishGame(true);
    else toast("出口はロックされている。現在の目標を完了しろ。");
  }else toast("調べられるものが近くにない。");
}
function clearScanMarkers(){
  if(!game?.scanMarkers)return;
  game.scanMarkers.forEach(marker=>{scene.remove(marker);marker.material?.map?.dispose();marker.material?.dispose();});
  game.scanMarkers=[];
}
function addScanMarker(x,z,label,color="#c6e9a8"){
  const canvas=document.createElement("canvas");canvas.width=256;canvas.height=88;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="rgba(5,12,9,.86)";ctx.fillRect(4,4,248,80);
  ctx.strokeStyle=color;ctx.lineWidth=3;ctx.strokeRect(5,5,246,78);
  ctx.fillStyle=color;ctx.font="bold 30px monospace";ctx.textAlign="center";ctx.fillText(label,128,57);
  const texture=new THREE.CanvasTexture(canvas);
  const material=new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false,opacity:.94});
  const sprite=new THREE.Sprite(material);sprite.position.set(x,2.75,z);sprite.scale.set(1.45,.5,1);sprite.renderOrder=20;scene.add(sprite);
  game.scanMarkers.push(sprite);
}
function useAbility(){
  if(!game||!gameActive||game.levelBang)return;
  if(game.downed){toast("DOWNED // ABILITY UNAVAILABLE");return;}
  if(game.abilityCooldown>0){toast("ABILITY RECHARGING // "+Math.ceil(game.abilityCooldown)+"s");return;}
  if(selectedCharacter==="mika"){game.abilityTime=5.2;game.abilityCooldown=27;game.stamina=Math.min(100,game.stamina+38);toast("AFTERIMAGE // VELOCITY UNBOUND");playTone(265,.24,"sawtooth");}
  else if(selectedCharacter==="ren"){
    clearScanMarkers();game.scanTime=7.5;game.abilityCooldown=31;
    game.pickups.filter(p=>!p.collected).forEach(p=>{p.group.traverse(o=>{if(o.material?.emissive)o.material.emissiveIntensity=5;});addScanMarker(p.group.position.x,p.group.position.z,"SIGNAL");});
    game.relays.filter(r=>!r.activated).forEach(r=>{r.group.traverse(o=>{if(o.material?.emissive)o.material.emissiveIntensity=5;});addScanMarker(r.group.position.x,r.group.position.z,"RELAY","#92d9bc");});
    if(game.keyItem&&!game.keyItem.collected)addScanMarker(game.keyItem.group.position.x,game.keyItem.group.position.z,"MASTER KEY","#f3d58a");
    (game.enemies||[]).forEach((enemy,index)=>{enemy.group.traverse(o=>{if(o.material?.emissive){o.material.emissive.set(0xff1717);o.material.emissiveIntensity=2;}});addScanMarker(enemy.group.position.x,enemy.group.position.z,"ENTITY "+(index+1),"#ff756a");});
    toast("CLAIRVOYANCE // ECHO REVEALED");playTone(690,.28);
  }else if(selectedCharacter==="yui"){game.hp=Math.min(100,game.hp+42);game.stamina=Math.min(100,game.stamina+28);game.abilityCooldown=39;toast("SANCTUARY // VITALITY RESTORED");playTone(455,.32);}
  updateHUD();
}
function playTone(freq=300,duration=.1,type="sine"){
  if(!settings.audio)return;
  try{const ctx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();audioCtx=ctx;const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(.035,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+duration);o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+duration);}catch(e){}
}
function startAmbient(){
  if(!settings.audio)return;
  try{
    if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    audioCtx.resume();
    if(ambientOsc)return;
    ambientOsc=audioCtx.createOscillator();ambientOsc.type="sawtooth";ambientOsc.frequency.value=48;
    const filter=audioCtx.createBiquadFilter();filter.type="lowpass";filter.frequency.value=125;
    ambientGain=audioCtx.createGain();ambientGain.gain.value=.018;
    ambientOsc.connect(filter);filter.connect(ambientGain);ambientGain.connect(audioCtx.destination);ambientOsc.start();
  }catch(e){}
}
function stopAmbient(){
  try{if(ambientGain)ambientGain.gain.setTargetAtTime(0,audioCtx.currentTime,.08);if(ambientOsc){ambientOsc.stop(audioCtx.currentTime+.4);ambientOsc=null;ambientGain=null;}}catch(e){}
}
function finishGame(success){
  if(!game||!gameActive)return;
  gameActive=false;gamePaused=false;
  if(game.levelBang){
    clearRunStartWatchdog();game.runStartQueued=false;
    setRunPauseScreen(false);setRunFallbackAvailable(false);
    $("run-track-panel")?.classList.add("hidden");
    try{if(runTrackWidgetReady)runTrackWidget?.pause();}catch(e){}
  }
  if(game.multiplayer&&!success){game.eliminated=true;persistMemberState({hp:0,alive:false,downed:false,downed_at:null});}
  $("downed-overlay")?.classList.add("hidden");$("revive-hud")?.classList.add("hidden");
  if(game.flashlight)game.flashlight.visible=false;
  if(game.flashlightBeam)game.flashlightBeam.visible=false;
  if(game.flashlightFill)game.flashlightFill.visible=false;
  $("game-ui")?.classList.remove("light-active");
  if(document.pointerLockElement)document.exitPointerLock();
  stopAmbient();$("game-ui").classList.add("hidden");$("game-result").classList.remove("hidden");
  $("result-eyebrow").textContent=game.levelBang?(success?"RUN COMPLETE":"RUN FAILED"):(success?"SIGNAL RESTORED":"SIGNAL LOST");
  $("result-title").textContent=success?"ESCAPED.":"CAUGHT.";
  $("result-text").textContent=game.levelBang
    ?(success?"LEVEL ! の終点まで走り切った。":"追跡者に捕まった。息を整えて、もう一度走れ。")
    :(success?"あなたは "+(stageNames[game.stage]||game.stage)+" から脱出した。生還記録が更新された。":"暗闇の中で足音が止まった。もう一度挑戦するか、別の経路を探せ。");
  const nextStage=success?getNextStageId(game.stage):null;
  const nextButton=$("result-next");
  if(nextButton){nextButton.classList.toggle("hidden",!nextStage||(game.multiplayer&&!isHost));nextButton.disabled=false;}
  if(success&&nextStage){
    $("result-text").textContent=game.multiplayer
      ?(isHost?"クリア！ 次は "+stageNames[nextStage]+"。パーティ全員を次のステージへ進めますか？":"クリア！ ホストが次のステージへ進むと、自動的に合流します。")
      :"クリア！ 次は "+stageNames[nextStage]+"。次のステージへ進みますか？";
  }else if(success){
    $("result-text").textContent="全ステージをクリアした。ここで終了するか、もう一度挑戦できる。";
  }
  $("result-retry").textContent="もう一度挑戦";
  playTone(success?520:75,.55,success?"sine":"triangle");
  if(success&&game.multiplayer&&realtimeChannel)realtimeChannel.send({type:"broadcast",event:"event",payload:{type:"escaped",userId:user.id,username}});
}
async function advanceToNextStage(){
  if(!game)return;
  const nextStage=getNextStageId(game.stage);
  if(!nextStage)return toast("ALL STAGES CLEARED // おめでとう！",3200);
  const multiplayer=!!game.multiplayer;
  if(multiplayer&&!isHost)return toast("次のステージはホストが選択します。",3000);
  const button=$("result-next");if(button)button.disabled=true;
  try{
    if(multiplayer){
      const serverId=activeServer?.id;
      if(!serverId||!realtimeChannel)throw new Error("セッション接続を確認できません。");
      if(nextStage!=="level-!"){
        const {error:missionError}=await supabase.rpc("backrooms_init_mission",{p_server:serverId,p_stage:nextStage});
        if(missionError)throw missionError;
      }
      activeServer.stage_id=nextStage;activeServer.status="playing";
      selectedStage=nextStage;
      startGame(nextStage,true);
      if(!gameActive||game?.stage!==nextStage)throw new Error("次のステージを開始できませんでした。");
      let broadcastFailed=false;
      try{await realtimeChannel.send({type:"broadcast",event:"stage_transition",payload:{stage:nextStage,hostId:user?.id}});}
      catch(error){broadcastFailed=true;console.warn("stage broadcast:",error);}
      const {error:updateError}=await supabase.from("backrooms_servers").update({stage_id:nextStage,status:"playing"}).eq("id",serverId).eq("owner_id",user.id);
      if(updateError){console.warn("stage server update:",updateError.message);toast("ステージは開始しましたが、サーバー情報の保存に失敗しました。",4500);}
      else if(broadcastFailed)toast("ステージは開始しました。参加者の同期を確認してください。",4000);
      else toast("NEXT STAGE // "+stageNames[nextStage],2600);
    }else{
      selectedStage=nextStage;startGame(nextStage,false);
    }
  }catch(error){
    console.error("next stage transition:",error);
    if(button)button.disabled=false;
    toast("次のステージへ進めませんでした: "+(error?.message||error),4500);
  }
}
function findMazePath(fromX,fromZ,toX,toZ){
  const {grid,n,tile}=game,cell=(x,z)=>({c:Math.round(x/tile+(n-1)/2),r:Math.round(z/tile+(n-1)/2)});
  const start=cell(fromX,fromZ),goal=cell(toX,toZ);
  if(start.r<0||start.c<0||goal.r<0||goal.c<0||start.r>=n||start.c>=n||goal.r>=n||goal.c>=n)return [];
  const key=(r,c)=>r*n+c,queue=[[start.r,start.c]],parent=new Int32Array(n*n).fill(-1),seen=new Uint8Array(n*n);
  seen[key(start.r,start.c)]=1;
  for(let head=0;head<queue.length;head++){
    const [r,c]=queue[head];if(r===goal.r&&c===goal.c)break;
    for(const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nr=r+dr,nc=c+dc,k=key(nr,nc);
      if(nr<0||nc<0||nr>=n||nc>=n||grid[nr][nc]!==0||seen[k])continue;
      seen[k]=1;parent[k]=key(r,c);queue.push([nr,nc]);
    }
  }
  const target=key(goal.r,goal.c);if(!seen[target])return [];
  const path=[];let cur=target;
  while(cur!==-1){const r=Math.floor(cur/n),c=cur%n;path.push(gridWorld(r,c,n,tile));cur=parent[cur];}
  return path.reverse();
}
function updateRunHazards(dt){
  if(!game?.hazards?.length)return;
  const playerZ=camera.position.z,now=performance.now()*.001;
  const musicProgress=game.trackSync?.progress||0;
  for(const hazard of game.hazards){
    if(hazard.phase==="idle"&&musicProgress>=hazard.musicAt){
      hazard.group.position.z=playerZ-(20+Math.random()*9);
      hazard.warning.position.set(hazard.group.position.x,.025,hazard.group.position.z);
      hazard.originX=hazard.group.position.x;
      hazard.phase="warning";hazard.timer=1.05;hazard.warning.visible=true;
      toast(hazard.kind==="falling-beam"?"WARNING // STRUCTURE COLLAPSE":"WARNING // MOVING DEBRIS",1450);
    }
    if(hazard.phase==="warning"){
      hazard.timer-=dt;
      hazard.warning.material.opacity=.18+.34*(.5+.5*Math.sin(now*15+hazard.seed));
      hazard.warning.scale.setScalar(1+.16*Math.sin(now*8+hazard.seed));
      if(hazard.timer<=0){hazard.phase="moving";hazard.progress=0;hazard.hitbox=true;playTone(hazard.kind==="falling-beam"?68:92,.25,"sawtooth");}
    }else if(hazard.phase==="moving"){
      if(hazard.kind==="falling-beam"){
        hazard.progress=Math.min(1,hazard.progress+dt*.78);
        const t=hazard.progress,ease=t*t*(3-2*t);
        hazard.group.position.y=3.48-2.58*ease;
        hazard.group.rotation.z=(hazard.originX>0?-1:1)*.56*ease;
        if(t>=1){hazard.phase="settled";hazard.timer=3.5;}
      }else{
        hazard.progress=Math.min(1,hazard.progress+dt*.72);
        const t=hazard.progress,ease=t*t*(3-2*t);
        const direction=hazard.originX>0?-1:1;
        hazard.group.position.x=hazard.originX+direction*(Math.max(0,game.runHalfWidth-1.7)*2*ease);
        hazard.group.rotation.z=Math.sin(t*Math.PI*5)*.08;
        if(t>=1){hazard.phase="settled";hazard.timer=2.8;}
      }
      hazard.warning.material.opacity=.12;
    }else if(hazard.phase==="settled"){
      hazard.timer-=dt;
      if(hazard.timer<=0){hazard.phase="cleared";hazard.hitbox=false;hazard.warning.visible=false;if(hazard.kind==="crossing-cart")hazard.group.visible=false;}
    }
  }
}
function updateGame(dt){
  if(!game||!gameActive||gamePaused)return;
  if(game.levelBang){
    updateRunMusicSync(dt);
    if(!game.trackSync?.playing){updateHUD();return;}
  }
  if(game.downed){
    game.downTimer=Math.max(0,game.downTimer-dt);
    const timer=$("downed-timer");if(timer)timer.textContent=String(Math.ceil(game.downTimer));
    if(game.downTimer<=0){
      game.eliminated=true;persistMemberState({hp:0,alive:false,downed:false,downed_at:null});
      $("downed-overlay")?.classList.add("hidden");finishGame(false);return;
    }
  }
  if(game.reviveInvuln>0)game.reviveInvuln=Math.max(0,game.reviveInvuln-dt);
  const runMode=!!game.levelBang;
  const runDrive=runMode?THREE.MathUtils.clamp(((game.runIntensity??.82)-.82)/.8,0,1):0;
  const sprintInput=!game.downed&&(keys.ShiftLeft||keys.ShiftRight);
  const crouch=!runMode&&(keys.ControlLeft||keys.ControlRight);
  if(runMode){game.stamina=100;game.exhausted=false;}
  const sprint=!game.downed&&(runMode||(sprintInput&&game.stamina>0));
  // The chorus pushes the survivor to almost 2x the base Run For Your Life speed.
  let speed=game.downed?1.05:runMode?(9.8+runDrive*8.8):(crouch?2.35:sprint?9.25:5.25);
  if(game.abilityTime>0&&!runMode){game.abilityTime-=dt;if(selectedCharacter==="mika")speed*=1.65;}
  if(game.scanTime>0&&!runMode){game.scanTime-=dt;if(game.scanTime<=0){clearScanMarkers();game.pickups.forEach(p=>p.group.traverse(o=>{if(o.material?.emissive)o.material.emissiveIntensity=1.7;}));game.relays.forEach(r=>r.group.traverse(o=>{if(o.material?.emissive)o.material.emissiveIntensity=r.activated?.18:1.4;}));}}
  if(game.dust)game.dust.rotation.y+=dt*.004;
  if(game.levelBang)updateRunHazards(dt);
  if(game.flashlight?.visible&&game.battery>0){
    game.battery=Math.max(0,game.battery-.24*dt);
    game.torchGlitchTimer-=dt;
    if(game.torchGlitchTimer<=0){
      game.torchGlitchTimer=8+Math.random()*15;
      if(Math.random()<.66)game.torchGlitch=.055+Math.random()*.24;
    }
    if(game.torchGlitch>0)game.torchGlitch=Math.max(0,game.torchGlitch-dt);
    const charge=game.battery/100;
    const unstable=charge<.14?(.72+.28*Math.abs(Math.sin(performance.now()*.047))):1;
    const baseIntensity=quality==="low"?240:quality==="medium"?310:370;
    const stutter=game.torchGlitch>0?(Math.floor(performance.now()/42)%2===0?.045:.62):1;
    const musicFlash=runMode?Math.max(0,game.trackSync?.beatPulse||0)*(.35+runDrive*.72):0;
    game.flashlight.intensity=baseIntensity*(.72+.28*charge)*unstable*stutter*(1+musicFlash);
    if(game.flashlightBeam?.material)game.flashlightBeam.material.opacity=((quality==="low"?.022:.026)+.008*charge)*stutter*(1+musicFlash*.16);
    if(game.flashlightFill)game.flashlightFill.intensity=(quality==="low"?1.1:1.35)*(.72+.28*charge)*(1+musicFlash*.24);
    if(game.battery<=0){toggleFlashlight(false);toast("FLASHLIGHT BATTERY EMPTY // FIND CELLS");}
  }
  if(!runMode&&game.abilityCooldown>0)game.abilityCooldown-=dt;
  if(runMode){game.stamina=100;game.exhausted=false;}
  else if(!game.downed){
    if(sprint)game.stamina=Math.max(0,game.stamina-30*dt);
    else game.stamina=Math.min(100,game.stamina+23*dt);
  }
  const fwd=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion);fwd.y=0;fwd.normalize();
  const right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);right.y=0;right.normalize();
  const move=new THREE.Vector3();
  if(keys.KeyW||keys.ArrowUp)move.add(fwd);if(keys.KeyS||keys.ArrowDown)move.sub(fwd);
  if(keys.KeyD||keys.ArrowRight)move.add(right);if(keys.KeyA||keys.ArrowLeft)move.sub(right);
  if(move.lengthSq()>0){
    move.normalize().multiplyScalar(speed*dt);
    const nx=camera.position.x+move.x,nz=camera.position.z+move.z;
    if(!blocked(nx,camera.position.z))camera.position.x=nx;
    if(!blocked(camera.position.x,nz))camera.position.z=nz;
    game.stepTimer-=dt;
    if(game.stepTimer<=0){game.stepTimer=runMode ? (.34-runDrive*.08) : sprint ? .31 : .5;if(settings.audio)playTone(42+Math.random()*20,.035,"triangle");}
  }
  game.bobPhase+=dt*(sprint?14:crouch?6:9);
  const targetFov=game.downed?72:runMode?77+runDrive*8:sprint?80:crouch?70:75,previousFov=camera.fov;
  camera.fov=THREE.MathUtils.damp(camera.fov,targetFov,7,dt);
  if(Math.abs(camera.fov-previousFov)>.08)camera.updateProjectionMatrix();
  camera.position.y=game.downed?.72:(crouch?1.18:1.65)+(move.lengthSq()>0?Math.sin(game.bobPhase)*(sprint ? .055 : crouch ? .012 : .025):0);
  if(runMode&&!game.downed&&camera.position.z<=game.runEnd+3.2){finishGame(true);return;}
  const player2=new THREE.Vector2(camera.position.x,camera.position.z);
  if(!game.downed&&game.mission?.phase==="collect"){
    game.pickups.forEach(item=>{
      if(item.collected)return;
      item.group.rotation.y+=dt*1.3;item.group.position.y=item.baseY+Math.sin(performance.now()*.002+item.index)*.12;
      if(player2.distanceTo(new THREE.Vector2(item.group.position.x,item.group.position.z))<1.55){
        item.collected=true;scene.remove(item.group);playTone(710,.12);advanceMission("item",item.id);
      }
    });
  }
  if(!game.downed&&game.mission?.phase==="relay"){
    game.relays.forEach(relay=>{
      if(!relay.activated){relay.group.rotation.y+=dt*.45;const core=relay.group.children[2];if(core)core.rotation.y+=dt*1.8;}
    });
  }
  if(!game.downed&&game.mission?.phase==="key"&&game.keyItem&&!game.keyItem.collected){
    game.keyItem.group.visible=true;game.keyItem.group.rotation.y+=dt*1.8;game.keyItem.group.position.y=.95+Math.sin(performance.now()*.0025)*.12;
    if(player2.distanceTo(new THREE.Vector2(game.keyItem.group.position.x,game.keyItem.group.position.z))<1.8){
      game.keyItem.collected=true;scene.remove(game.keyItem.group);advanceMission("key");playTone(880,.22);
    }
  }
  if(!game.downed)game.batteryCells.forEach(cell=>{
    if(cell.collected)return;
    cell.group.rotation.y+=dt*1.2;cell.group.position.y=.85+Math.sin(performance.now()*.002+cell.id.length)*.1;
    if(player2.distanceTo(new THREE.Vector2(cell.group.position.x,cell.group.position.z))<1.5){
      cell.collected=true;scene.remove(cell.group);game.battery=Math.min(100,game.battery+35);toast("BATTERY CELL // +35%");playTone(920,.16);
    }
  });
  const enemies=game.enemies||[];
  for(const enemy of enemies){
    const group=enemy.group,m=group.position,monsterTime=performance.now()*.005+enemy.phase;
    const gaitRate=enemy.kind==="crawler"?10.5:enemy.kind==="warden"?5.4:enemy.kind==="hollow"?6.8:8.2;
    const gaitBlend=Math.max(.18,Math.min(1,(enemy.movingSpeed||0)/2.8));
    if(group.userData.arms)group.userData.arms.forEach((arm,i)=>{
      const side=arm.userData.side;
      arm.rotation.z=side*(.08+Math.sin(monsterTime*gaitRate+i*Math.PI)*.24);
      arm.rotation.x=(enemy.kind==="crawler"?-.42:.16)+Math.sin(monsterTime*gaitRate+i*Math.PI)*.34*gaitBlend;
    });
    if(group.userData.legs)group.userData.legs.forEach((leg,i)=>{
      leg.rotation.x=Math.sin(monsterTime*gaitRate+i*Math.PI)*(.5*gaitBlend);
      leg.rotation.z=leg.userData.side*.08;
    });
    if(group.userData.torso){
      group.userData.torso.rotation.z=Math.sin(monsterTime*2.4+enemy.phase)*.045+(enemy.kind==="crawler"?.12:0);
      group.userData.torso.rotation.x=-.12+Math.sin(monsterTime*1.8)*.035;
    }
    if(group.userData.head){
      group.userData.head.rotation.y=Math.sin(monsterTime*1.25+enemy.phase)*.18;
      group.userData.head.rotation.x=Math.sin(monsterTime*2.1+enemy.phase)*.055;
    }
    group.position.y=(enemy.kind==="crawler"?.015:.025)+Math.abs(Math.sin(monsterTime*gaitRate*2))*.025*gaitBlend;
    const playerDist=Math.hypot(camera.position.x-m.x,camera.position.z-m.z);
    const detectionRange=(crouch?7.5:sprint?32:20)*enemy.detection;
    if(game.levelBang)enemy.alert=999;
    else if(playerDist<detectionRange)enemy.alert=7;
    else enemy.alert=Math.max(0,enemy.alert-dt);
    const chasing=game.levelBang||enemy.alert>0;
    let tx,tz;
    if(chasing){tx=camera.position.x;tz=camera.position.z;}
    else{
      tx=enemy.patrol.x+Math.sin(monsterTime*.34)*.72;
      tz=enemy.patrol.z+Math.cos(monsterTime*.28)*.72;
      if(blocked(tx,tz)){tx=enemy.patrol.x;tz=enemy.patrol.z;}
    }
    if(game.grid&&!game.levelBang&&chasing){
      enemy.pathTimer-=dt;
      if(enemy.pathTimer<=0){enemy.pathTimer=.72;enemy.path=findMazePath(m.x,m.z,tx,tz).slice(1);}
      const next=enemy.path?.[0];
      if(next){tx=next.x;tz=next.z;if(Math.hypot(tx-m.x,tz-m.z)<.48)enemy.path.shift();}
    }
    const dx=tx-m.x,dz=tz-m.z,dist=Math.hypot(dx,dz);
    group.lookAt(chasing?camera.position.x:tx,1.2,chasing?camera.position.z:tz);
    const difficulty=game.stage==="level-37"?1.82:2.15;
    const runThreatScale=game.levelBang?Math.min(game.threatScale||1,1.12):game.threatScale;
    let base=(game.levelBang?(5.25+runDrive*8.0):chasing?difficulty+(game.fuses>=3?.3:0):.76)*runThreatScale*enemy.speed;
    if(enemy.kind==="crawler")base*=.84+.3*(.5+.5*Math.sin(monsterTime*.8));
    if(enemy.kind==="hollow")base*=.78+.16*Math.sin(monsterTime*.42);
    if(enemy.kind==="warden")base*=.92;
    if(game.levelBang)base*=(1+runDrive*.08)*(enemy.musicBoost||1);
    const desiredX=dist>.45?dx/Math.max(dist,.01)*base:0;
    const desiredZ=dist>.45?dz/Math.max(dist,.01)*base:0;
    const accel=chasing?(enemy.kind==="crawler"?5.8:enemy.kind==="warden"?2.2:3.8):1.15;
    enemy.vx=THREE.MathUtils.damp(enemy.vx||0,desiredX,accel,dt);
    enemy.vz=THREE.MathUtils.damp(enemy.vz||0,desiredZ,accel,dt);
    enemy.movingSpeed=Math.hypot(enemy.vx,enemy.vz);
    const nx=m.x+enemy.vx*dt,nz=m.z+enemy.vz*dt;
    if(game.levelBang){
      m.x=THREE.MathUtils.clamp(nx,-(game.runHalfWidth||5.2)+.5,(game.runHalfWidth||5.2)-.5);
      m.z=THREE.MathUtils.clamp(nz,(game.runEnd||-410)+8,59);
    }else{
      if(!blocked(nx,m.z))m.x=nx;else enemy.vx=0;
      if(!blocked(m.x,nz))m.z=nz;else enemy.vz=0;
    }
    if(group.userData.eyeLights)group.userData.eyeLights.forEach(light=>light.intensity=chasing?.9:.34);
    if(chasing&&!game.downed&&game.reviveInvuln<=0&&playerDist<1.42&&game.hitCooldown<=0){
      // Two enemy strikes are enough to down a survivor.
      const damage=game.stage==="level-!"?52:50;
      game.hp=Math.max(0,game.hp-damage);game.hitCooldown=1.9;
      playTone(54,.38,"sawtooth");
      if(game.hp<=0){enterDownedState();if(!game.downed)return;}
    }
  }
  if(game.hitCooldown>0)game.hitCooldown-=dt;
  game.flickers.forEach(o=>{
    o.timer=(o.timer??1)-dt;
    if(o.burst>0){
      o.burst-=dt;o.step=(o.step??0)-dt;
      if(o.step<=0){o.value=Math.random()<.34?.018:.16+Math.random()*.52;o.step=.022+Math.random()*.075;}
    }else{
      o.value=game.levelBang?.78+.22*Math.sin(performance.now()*.004+o.seed):.9+.08*Math.sin(performance.now()*.004+o.seed);
      if(o.timer<=0){
        o.timer=game.levelBang?.28+Math.random()*(1.15-runDrive*.55):.55+Math.random()*3.7;
        const burstChance=game.levelBang?.30+runDrive*.54:.74;
        if(Math.random()<burstChance){o.burst=.055+Math.random()*(game.levelBang?.22+runDrive*.16:.22);o.step=0;}
      }
    }
    const beatLift=game.levelBang?Math.max(0,game.trackSync?.beatPulse||0)*(.38+runDrive*.82):0;
    const musicWave=game.levelBang&&game.trackSync?.playing?Math.pow(Math.max(0,Math.sin(((game.trackSync.positionMs||0)/RUN_SONG_BEAT_MS)*Math.PI*2)),8)*(.08+runDrive*.42):0;
    const chorus=game.levelBang&&game.trackSync?.playing?THREE.MathUtils.smoothstep(runDrive,.12,.62):0;
    const audioRed=game.levelBang?Math.max(.82,chorus,game.runAudioLevel||0):0;
    const redMix=game.levelBang?THREE.MathUtils.clamp(audioRed+beatLift*.08+(game.runAlarmPulse||0)*.08,0,1):0;
    const blackout=game.levelBang&&game.powerBlackout>0?.22:1;
    const musicPulse=1+beatLift+musicWave+chorus*.48;
    if(o.light){
      o.light.intensity=o.base*(game.levelBang?Math.max(.42,o.value):o.value)*musicPulse*blackout;
      if(game.levelBang&&o.light.color){
        const target=o.kind==="emergency"?new THREE.Color(0xff1710):new THREE.Color(0xff3025);
        const base=o.kind==="emergency"?new THREE.Color(0xff2119):new THREE.Color(0xd9dfd1);
        o.light.color.copy(base).lerp(target,redMix);
      }
    }
    if(o.material){
      o.material.emissiveIntensity=o.materialBase*(game.levelBang?Math.max(.48,o.value):o.value)*musicPulse*blackout;
      if(game.levelBang&&o.material.emissive){
        const base=o.kind==="emergency"?new THREE.Color(0xff2119):new THREE.Color(0xbac2bd);
        o.material.emissive.copy(base).lerp(new THREE.Color(0xff120b),redMix);
      }
    }
  });
  if(game.multiplayer)updateRevive(dt);
  game.sendTimer-=dt;
  if(game.multiplayer&&realtimeChannel&&game.sendTimer<=0){
    game.sendTimer=.1;realtimeChannel.send({type:"broadcast",event:"position",payload:{userId:user.id,username,characterId:selectedCharacter,x:camera.position.x,z:camera.position.z,yaw,downed:!!game.downed,ts:Date.now()}});
  }
  game.heartbeat-=dt;
  if(game.multiplayer&&game.heartbeat<=0&&activeServer){
    game.heartbeat=9;
    persistMemberState({x:camera.position.x,z:camera.position.z,yaw,hp:Math.max(0,Math.round(game.hp)),alive:!game.eliminated,downed:!!game.downed});
  }
  // The HUD never reports enemy distance, direction, or proximity warnings.
  const overlay=$("threat-overlay"),horror=$("horror-layer"),alert=$("hud-alert");
  if(overlay)overlay.style.opacity=".035";
  if(alert){alert.textContent="SIGNAL // UNSTABLE";alert.dataset.danger="";}
  game.horrorTimer-=dt;
  if(game.horrorTimer<=0){
    game.horrorTimer=4.5+Math.random()*8.5;
    if(Math.random()<.72)playTone(36+Math.random()*150,.16+Math.random()*.42,Math.random()<.5?"sawtooth":"triangle");
    if(horror){game.horrorPulseTimer=.14+Math.random()*.22;horror.classList.add("pulse");}
  }
  if(game.horrorPulseTimer>0){
    game.horrorPulseTimer-=dt;if(game.horrorPulseTimer<=0&&horror)horror.classList.remove("pulse");
  }
  if(horror){
    const beatFlash=game.levelBang?Math.max(0,game.runBeatFlash||0)*.075:0;
    const alarmFlash=game.levelBang?Math.max(0,game.runAlarmPulse||0)*.055:0;
    horror.style.opacity=String(Math.min(.2,(game.horrorPulseTimer>0?.12:.025)+beatFlash+alarmFlash));
  }
  updateHUD();
}
function animate(){
  requestAnimationFrame(animate);
  const now=performance.now(),dt=Math.min(.05,(now-lastFrame)/1000||.016);lastFrame=now;
  fpsAverage=fpsAverage*.95+(1/dt)*.05;
  if(gameActive&&fpsAverage<24&&quality!=="low"){lowFpsTime+=dt;if(lowFpsTime>5){quality="low";applyQuality();lowFpsTime=0;toast("負荷を検知したため描画品質を軽量に調整しました。",3200);}}else lowFpsTime=0;
  if(gameActive)updateGame(dt);
  else if(camera&&scene&&!activeServer){camera.position.x=Math.sin(now*.00016)*.25;camera.position.y=1.72+Math.sin(now*.0005)*.025;camera.rotation.y=Math.sin(now*.00012)*.025;}
  if(renderer&&scene&&camera)renderer.render(scene,camera);
}
document.addEventListener("keydown",e=>{
  if(e.code==="KeyN"&&gameActive&&!e.repeat){
    e.preventDefault();
    if(document.pointerLockElement===$("world-canvas")){document.exitPointerLock();toast("MOUSE UNLOCKED");}
    else{
      try{const request=$("world-canvas").requestPointerLock?.();if(request?.then)request.catch(()=>toast("マウス固定を許可してください。"));}
      catch(error){toast("マウス固定を許可してください。");}
      toast("MOUSE LOCKED // LOOK WITH MOUSE");
    }
    return;
  }
  if(gameActive&&game?.levelBang&&e.code==="Space"){
    e.preventDefault();
    if(!e.repeat)resumeRunSequence();
    return;
  }
  keys[e.code]=true;
  if(gameActive){
    if(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(e.code))e.preventDefault();
    if(e.code==="KeyF"&&!e.repeat)toggleFlashlight();
    if(e.code==="KeyQ"&&!e.repeat&&!game.levelBang)useAbility();
    if(e.code==="KeyE"&&!e.repeat)interact();
    if(e.code==="Escape"&&!e.repeat){
      if(game.levelBang){
        if(game.multiplayer&&!isHost)toast("ホストが音楽を停止すると全員が一時停止します。");
        else if(game.trackSync?.manual){game.trackSync.playing=false;gamePaused=true;setRunPauseScreen(true);setRunTrackStatus("MANUAL CLOCK PAUSED // PRESS SPACE");broadcastRunMusicSync(true);}
        else{try{runTrackWidget?.pause();}catch(error){}game.trackSync.playing=false;gamePaused=true;setRunPauseScreen(true);setRunTrackStatus("TRACK PAUSED // PRESS SPACE TO RESUME");broadcastRunMusicSync(true);}
      }else gamePaused=true;
      if(document.pointerLockElement)document.exitPointerLock();
    }
  }
});
document.addEventListener("keyup",e=>{keys[e.code]=false;});
document.querySelectorAll("#touch-controls button").forEach(b=>{
  const action=b.dataset.action;
  if(action){
    if(action==="revive"){
      b.addEventListener("pointerdown",e=>{e.preventDefault();keys.KeyE=true;b.setPointerCapture?.(e.pointerId);});
      ["pointerup","pointercancel","lostpointercapture"].forEach(ev=>b.addEventListener(ev,()=>{keys.KeyE=false;}));
      return;
    }
    b.addEventListener("click",e=>{
      e.preventDefault();
      if(action==="ability")useAbility();
      if(action==="interact")interact();
      if(action==="flashlight")toggleFlashlight();
    });
    return;
  }
  const code=b.dataset.key;
  if(!code)return;
  b.addEventListener("pointerdown",e=>{e.preventDefault();keys[code]=true;b.setPointerCapture?.(e.pointerId);});
  ["pointerup","pointercancel","lostpointercapture"].forEach(ev=>b.addEventListener(ev,()=>{keys[code]=false;}));
});
let gamePaused=false;
function syncFlashlightQuality(){
  if(!game?.flashlight)return;
  const low=quality==="low";
  game.flashlight.intensity=low?240:quality==="medium"?310:370;
  game.flashlight.distance=low?44:52;
  game.flashlight.angle=.68;
  game.flashlight.penumbra=.84;
  game.flashlight.decay=1.2;
  game.flashlight.castShadow=!low;
  if(game.flashlightFill){
    game.flashlightFill.intensity=low?1.1:1.35;
    game.flashlightFill.distance=low?8.5:10;
  }
  if(game.flashlightBeam?.material)game.flashlightBeam.material.opacity=low?.026:.03;
}
function toggleFlashlight(force=null){
  if(!camera||!game)return;
  if(force!==false&&game.battery<=0&&(!game.flashlight||!game.flashlight.visible)){toast("BATTERY EMPTY // FIND A CELL");return;}
  if(!game.flashlight){
    const intensity=quality==="low"?240:quality==="medium"?310:370;
    const light=new THREE.SpotLight(0xffecd8,intensity,quality==="low"?44:52,.68,.84,1.2);
    light.position.set(0,-.015,.035);light.target.position.set(0,0,-1);
    light.name="playerTorch";light.target.name="playerTorchTarget";light.castShadow=quality!=="low";
    light.shadow.mapSize.set(quality==="high"?1024:512,quality==="high"?1024:512);
    light.shadow.bias=-.00025;light.shadow.normalBias=.025;light.shadow.radius=quality==="high"?6:4;
    light.shadow.camera.near=.08;light.shadow.camera.far=54;
    const beam=new THREE.Mesh(new THREE.ConeGeometry(18,38,56,1,true),new THREE.MeshBasicMaterial({color:0xffecd8,transparent:true,opacity:.028,depthWrite:false,depthTest:true,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
    beam.name="playerTorchBeam";beam.rotation.x=Math.PI/2;beam.position.set(0,0,-19);beam.renderOrder=2;
    const fill=new THREE.PointLight(0xffe8d8,1.35,10,1.35);fill.name="playerTorchFill";fill.position.set(0,-.02,-.18);
    camera.add(light);camera.add(light.target);camera.add(beam);camera.add(fill);
    game.flashlight=light;game.flashlightBeam=beam;game.flashlightFill=fill;
    syncFlashlightQuality();
  }
  const visible=force===null?!game.flashlight.visible:!!force;
  game.flashlight.visible=visible;if(game.flashlightBeam)game.flashlightBeam.visible=visible;if(game.flashlightFill)game.flashlightFill.visible=visible;
  $("game-ui")?.classList.toggle("light-active",visible);
  const button=$("hud-lamp");if(button){button.textContent=visible?"F  LIGHT  ON":"F  LIGHT  OFF";button.setAttribute("aria-pressed",String(visible));}
  const lamp=$("hud-light-state");if(lamp)lamp.textContent=visible?"LIGHT // ON":"LIGHT // OFF";
  toast(visible?"FLASHLIGHT // ON":"FLASHLIGHT // OFF");
  if(settings.audio)playTone(visible?640:180,.055, "triangle");
}
$("hud-lamp")?.addEventListener("click",()=>toggleFlashlight());
$("world-canvas").addEventListener("click",()=>{if(gameActive&&!document.pointerLockElement)toast("Nキーでマウスを固定してください。");});
document.addEventListener("pointerlockchange",()=>{mouseDrag=false;});
document.addEventListener("mousemove",e=>{
  if(!gameActive)return;
  if(document.pointerLockElement===$("world-canvas")){
    yaw-=e.movementX*.0022*settings.sensitivity;pitch-=e.movementY*.0022*settings.sensitivity;
    pitch=Math.max(-1.35,Math.min(1.35,pitch));camera.rotation.set(pitch,yaw,0,"YXZ");
  }
});
$("world-canvas").addEventListener("pointerdown",e=>{
  if(!gameActive||e.pointerType==="mouse")return;mouseDrag=true;lastPointer={x:e.clientX,y:e.clientY};
});
$("world-canvas").addEventListener("pointermove",e=>{
  if(!mouseDrag||!gameActive||!lastPointer)return;
  yaw-=(e.clientX-lastPointer.x)*.004*settings.sensitivity;pitch-=(e.clientY-lastPointer.y)*.004*settings.sensitivity;
  pitch=Math.max(-1.35,Math.min(1.35,pitch));camera.rotation.set(pitch,yaw,0,"YXZ");lastPointer={x:e.clientX,y:e.clientY};
});
["pointerup","pointercancel","pointerleave"].forEach(ev=>$("world-canvas").addEventListener(ev,()=>{mouseDrag=false;lastPointer=null;}));
document.addEventListener("visibilitychange",()=>{if(document.hidden&&gameActive)stopAmbient();else if(!document.hidden&&gameActive&&settings.audio)startAmbient();});

async function bootApplication(){
  try{
    $("auth-error").textContent="ゲームエンジンを起動しています...";
    await ensureLibraries();
    init3D();
    prewarmRunTrackWidget();
    window.__BACKROOMS_MODULE_READY__=true;
    $("auth-error").textContent="";
    await restoreSession();
    animate();
  }catch(error){
    console.error("BACKROOMS boot error:",error);
    showAuth();
    window.__BACKROOMS_MODULE_READY__=true;
    const message=error?.message||"起動時にエラーが発生しました。";
    $("auth-error").textContent=message;
    toast(message,7000);
  }
}
bootApplication();