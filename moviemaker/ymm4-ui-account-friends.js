/* YMM4-style layout, inline middle-point workflow, auth form and friend inbox fixes.
   Non-destructive UI patch: existing project state, assets and cloud rows are untouched. */
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const frame = () => 1 / Math.max(1, Number(state.fps) || 30);
  const propKeys = ['x','y','width','height','scale','opacity','rotation','volume','pan','speed','vertexCount','roundness','strokeWidth'];
  const propLabels = {x:'X',y:'Y',width:'幅',height:'高さ',scale:'拡大率',opacity:'不透明度',rotation:'回転',volume:'音量',pan:'パン',speed:'再生速度',vertexCount:'頂点数',roundness:'丸み',strokeWidth:'線の太さ'};
  const pointTimes = (item) => {
    const values = [];
    for (const points of Object.values(item?.points || {})) {
      for (const point of points || []) {
        if (point.t > frame() * 0.25 && point.t < Number(item.dur || 0) - frame() * 0.25) values.push(Number(point.t));
      }
    }
    return [...new Set(values.map(t => Math.round(t / frame()) * frame()))].sort((a,b)=>a-b);
  };
  const deletePointAt = (item, localTime) => {
    if (!item) return false;
    const tolerance = frame() * 0.6;
    let removed = false;
    for (const [prop, points] of Object.entries(item.points || {})) {
      if (!Array.isArray(points)) continue;
      const before = points.length;
      item.points[prop] = points.filter(p =>
        !(p.t > frame() * 0.25 &&
          p.t < Number(item.dur || 0) - frame() * 0.25 &&
          Math.abs(p.t - localTime) <= tolerance)
      );
      if (item.points[prop].length !== before) removed = true;
    }
    return removed;
  };
  const nearestPoint = (item, localTime) => {
    const times = pointTimes(item);
    if (!times.length) return null;
    return times.reduce((best,t)=>Math.abs(t-localTime)<Math.abs(best-localTime)?t:best,times[0]);
  };

  // Keyboard shortcuts must never steal browser-native text editing.
  const originalKeyHandler = handleKey;
  window.removeEventListener('keydown', originalKeyHandler);
  handleKey = function (event) {
    const active = document.activeElement;
    const editing = !!active && (
      ['INPUT','TEXTAREA','SELECT'].includes(active.tagName) ||
      active.isContentEditable ||
      active.closest?.('[contenteditable="true"]')
    );
    if (editing) return;
    if (event.key === ',' && selectedItem()) {
      event.preventDefault(); addMiddle(); return;
    }
    if (event.key === '.' && selectedItem()) {
      event.preventDefault();
      const item = selectedItem();
      const nearest = nearestPoint(item, state.playhead - item.start);
      if (nearest != null && deletePointAt(item, nearest)) {
        snapshot(); renderAll(); toast('中間点を削除しました');
      } else toast('再生位置の近くに中間点がありません');
      return;
    }
    originalKeyHandler(event);
  };
  window.addEventListener('keydown', handleKey);

  // Rebuild the top edge like a desktop editor menu bar, retaining the old toolbar.
  if (!$('.mm-ymm-menubar') && $('.topbar')) {
    const menu = document.createElement('div');
    menu.className = 'mm-ymm-menubar';
    const menus = [
      ['ファイル(F)',[
        ['新規プロジェクト',()=>$('#newProject')?.click()],
        ['開く',()=>$('#openProject')?.click()],
        ['保存',()=>$('#saveProject')?.click()],
        ['動画出力',()=>$('#exportBtn')?.click()]
      ]],
      ['編集(E)',[
        ['元に戻す  Ctrl+Z',()=>undo()],
        ['やり直す  Ctrl+Shift+Z',()=>redo()],
        ['コピー  Ctrl+C',()=>copySelected()],
        ['貼り付け  Ctrl+V',()=>pasteSelected()],
        ['再生位置で分割  Ctrl+B',()=>splitAt(state.playhead)],
        ['中間点を追加',()=>addMiddle()]
      ]],
      ['表示(V)',[
        ['タイムライン全体を表示',()=>fitTimeline()],
        ['プレビュー全体表示',()=>$('#fitPreview')?.click()],
        ['波形表示切替',()=>$('#waveBtn')?.click()]
      ]],
      ['ツール(T)',[
        ['ボイスを追加',()=>addItem('voice')],
        ['テキストを追加',()=>addItem('text')],
        ['画像素材を追加',()=>{$('#fileInput').dataset.target='image';$('#fileInput').click()}],
        ['動画素材を追加',()=>{$('#fileInput').dataset.target='video';$('#fileInput').click()}],
        ['音声素材を追加',()=>{$('#fileInput').dataset.target='audio';$('#fileInput').click()}]
      ]],
      ['ヘルプ(H)',[
        ['操作ガイド',()=>showDialog('MovieMaker Web 操作ガイド',Object.assign(document.createElement('div'),{innerHTML:'<p><b>再生</b> Space　 <b>分割</b> Ctrl+B　 <b>元に戻す</b> Ctrl+Z</p><p><b>中間点追加</b> , またはアイテム上で中クリック</p><p><b>中間点削除</b> . または中間点を右クリック</p><p><b>再生位置</b> 赤いバーをドラッグ。左右キーで1フレーム移動。</p><p>入力欄にフォーカス中はCtrl+C/Vなどの標準編集操作が使えます。</p>'}),[['閉じる',closeDialog]])]
      ]]
    ];
    for (const [label,items] of menus) {
      const group = document.createElement('div'); group.className='mm-ymm-menu-group';
      const trigger = document.createElement('button'); trigger.type='button'; trigger.textContent=label;
      const popup = document.createElement('div'); popup.className='mm-ymm-menu-popup hidden';
      for (const [caption,action] of items) {
        const entry=document.createElement('button'); entry.type='button'; entry.textContent=caption;
        entry.onclick=()=>{popup.classList.add('hidden');action()};
        popup.append(entry);
      }
      trigger.onclick=()=>{ $$('.mm-ymm-menu-popup').forEach(x=>{if(x!==popup)x.classList.add('hidden')}); popup.classList.toggle('hidden'); };
      group.append(trigger,popup); menu.append(group);
    }
    $('.topbar').parentNode.insertBefore(menu,$('.topbar'));
    document.addEventListener('pointerdown',(e)=>{if(!e.target.closest('.mm-ymm-menu-group'))$$('.mm-ymm-menu-popup').forEach(x=>x.classList.add('hidden'))});
  }

  // YMM4-like arrangement: compact asset dock, large preview, right inspector,
  // full-width multi-layer timeline underneath.
  const style = document.createElement('style');
  style.id='mm-ymm-layout-auth-friends';
  style.textContent = [
    'body{background:#d6d6d6!important;color:#202124!important;font:12px/1.45 "Meiryo","Noto Sans JP",sans-serif!important}',
    '.workspace{display:grid!important;grid-template-columns:minmax(150px,190px) 5px minmax(340px,1fr) 5px minmax(285px,330px)!important;min-height:300px!important}',
    '.dock,.stage-area,.timeline{background:#ededed!important;color:#222!important;border-color:#b9b9b9!important}',
    '.dock-title,.stage-head,.timeline-top,.timeline-foot,.transport{background:#e3e3e3!important;color:#242424!important;border-color:#b8b8b8!important}',
    '.dock-title{font-weight:600!important}',
    '.dock-body{background:#f2f2f2!important;color:#222!important}',
    '.stage-wrap{background:#171717!important}',
    '.track-scroll{background:#fff!important}',
    '.track-heads,.track-head,.track-head-spacer{background:#e8e8e8!important;color:#222!important;border-color:#bdbdbd!important}',
    '.track-row{background-color:#fff!important;border-bottom:1px solid #d1d1d1!important}',
    '.track-row:nth-child(even){background-color:#f8f8f8!important}',
    '.ruler{background:#eaeaea!important;color:#222!important;border-color:#b8b8b8!important}',
    '.tick{color:#454545!important;border-color:#b8b8b8!important}',
    '.tick.minor{border-color:#ddd!important}',
    '.timeline-foot{color:#343434!important}',
    '.prop-head{display:none!important}',
    '.dock.right .dock-body{overflow:auto!important;background:#f4f4f4!important}',
    '.prop-section{background:#f1f1f1!important;border:1px solid #c7c7c7!important;border-radius:2px!important;margin:3px 4px 6px!important}',
    '.prop-section>summary{background:#e7e7e7!important;color:#202020!important;padding:5px 8px!important;font-weight:600!important;border-bottom:1px solid #ccc}',
    '.prop-content{padding:4px 7px!important}',
    '.prop-row label,.prop-slider-row label{color:#252525!important}',
    '.prop-row input,.prop-row select,.prop-slider-row input[type=number],.mm-ymm-middle input,.mm-ymm-middle select{background:#fff!important;color:#161616!important;border:1px solid #aaa!important;border-radius:2px!important}',
    '.prop-slider-row{grid-template-columns:76px minmax(60px,1fr) 62px 24px!important}',
    'button{border-radius:2px!important}',
    '.mm-ymm-menubar{height:25px;display:flex;align-items:stretch;gap:1px;padding:0 5px;background:#eee;border-bottom:1px solid #bdbdbd;color:#222;flex:none;position:relative;z-index:70}',
    '.mm-ymm-menu-group{position:relative;display:flex;align-items:stretch}',
    '.mm-ymm-menu-group>button{border:1px solid transparent!important;background:transparent!important;color:#222!important;padding:2px 9px!important;font-size:12px!important}',
    '.mm-ymm-menu-group>button:hover{background:#d8e7f7!important;border-color:#9ab8d8!important}',
    '.mm-ymm-menu-popup{position:absolute;top:24px;left:0;z-index:8000;min-width:190px;padding:3px;background:#f4f4f4;border:1px solid #999;box-shadow:0 4px 14px #0004;display:flex;flex-direction:column}',
    '.mm-ymm-menu-popup.hidden{display:none}',
    '.mm-ymm-menu-popup button{text-align:left;white-space:nowrap;background:transparent!important;border:0!important;color:#222!important;padding:5px 12px!important}',
    '.mm-ymm-menu-popup button:hover{background:#cfe4fb!important}',
    '.mm-ymm-middle{margin-top:5px!important}',
    '.mm-ymm-middle .prop-content{display:flex;flex-direction:column;gap:5px}',
    '.mm-ymm-middle-toolbar{display:flex;gap:5px;flex-wrap:wrap;align-items:center}',
    '.mm-ymm-middle-toolbar select{min-width:105px;flex:1}',
    '.mm-ymm-point-row{display:grid;grid-template-columns:72px minmax(55px,1fr) minmax(90px,1fr) 28px 28px;gap:4px;align-items:center;padding:4px;border-bottom:1px solid #ddd}',
    '.mm-ymm-point-row button{min-width:25px;padding:2px!important}',
    '.mm-ymm-point-row small{color:#555}',
    '.mm-ymm-point{position:absolute;top:1px;transform:translateX(-50%);width:10px;height:13px;border:1px solid #725c1c;background:#f7d66b;clip-path:polygon(50% 0,100% 42%,50% 100%,0 42%);z-index:12;cursor:ew-resize;box-shadow:0 0 1px #fff;touch-action:none}',
    '.mm-ymm-point:hover{background:#ffef9b;transform:translateX(-50%) scale(1.25)}',
    '.mm-ymm-point:focus{outline:2px solid #347fc0}',
    '.mm-auth-field input,.mm-auth-field textarea,.mm-auth-field select{user-select:text!important;-webkit-user-select:text!important;pointer-events:auto!important}',
    '#mmAuthGate,#mmAuthGate *{user-select:text!important;-webkit-user-select:text!important}',
    '.mm-password-shell{display:flex;gap:5px;align-items:stretch;width:100%}',
    '.mm-password-shell input{flex:1;min-width:0;width:100%!important}',
    '.mm-password-toggle{flex:none;min-width:58px;padding:4px 9px!important}',
    '@media(max-width:950px){.workspace{grid-template-columns:140px 4px minmax(280px,1fr) 4px 270px!important}}'
  ].join('\n');
  document.head.append(style);

  // Remove the tab row completely. Item settings remain in one continuous,
  // scrollable inspector, as in YMM4's item-detail pane.
  $('.prop-head')?.remove();
  state.activeTab='item';
  const baseRenderProperties=renderProperties;
  renderProperties=function(){
    state.activeTab='item';
    baseRenderProperties();
    const item=selectedItem();
    const body=$('#propertyBody');
    if(!item||!body)return;
    const panel=document.createElement('details');
    panel.className='prop-section mm-ymm-middle';
    panel.open=true;
    const heading=document.createElement('summary');
    heading.textContent='中間点・補間移動';
    const content=document.createElement('div');content.className='prop-content';
    const toolbar=document.createElement('div');toolbar.className='mm-ymm-middle-toolbar';
    const selector=document.createElement('select');
    const shapeOnlyProps=new Set(['vertexCount','roundness','strokeWidth']);
    const excludedNumericProps=new Set(['start','dur','layer','sceneIndex','trackIndex','inPoint','outPoint','assetDuration','revision']);
    const dynamicNumericProps=Object.keys(item).filter(key=>
      !propKeys.includes(key)&&!excludedNumericProps.has(key)&&typeof item[key]==='number'&&Number.isFinite(item[key])
    );
    const availableProps=[...propKeys.filter(key=>!shapeOnlyProps.has(key)||item.type==='shape'),...dynamicNumericProps];
    availableProps.forEach(key=>{const option=document.createElement('option');option.value=key;option.textContent=propLabels[key]||key;selector.append(option)});
    if(!availableProps.includes(state.selectedProp))state.selectedProp='x';
    selector.value=state.selectedProp||'x';
    selector.onchange=()=>{state.selectedProp=selector.value;renderProperties();renderTimeline()};
    const addAll=document.createElement('button');addAll.type='button';addAll.textContent='＋ 中間点';
    addAll.title='現在位置に全パラメータの中間点を追加';addAll.onclick=()=>addMiddle();
    const addOne=document.createElement('button');addOne.type='button';addOne.textContent='この値だけ＋';
    addOne.title='選択パラメータだけに中間点を追加';addOne.onclick=()=>addPointForProp(state.selectedProp);
    toolbar.append(selector,addAll,addOne);content.append(toolbar);
    const info=document.createElement('div');info.className='muted tiny';
    info.textContent='タイムライン上の黄色い ◆ をドラッグして位置を調整。中クリックで追加、右クリックで削除。';
    content.append(info);
    const list=document.createElement('div');
    const points=(item.points?.[state.selectedProp]||[]).slice().sort((a,b)=>a.t-b.t);
    const middle=points.filter(p=>p.t>frame()*0.25&&p.t<Number(item.dur||0)-frame()*0.25);
    if(!middle.length){const empty=document.createElement('div');empty.className='muted tiny';empty.textContent='このパラメータには中間点がありません。再生位置を途中に合わせて「＋ 中間点」を押してください。';list.append(empty)}
    middle.forEach((point)=>{
      const row=document.createElement('div');row.className='mm-ymm-point-row';
      const time=document.createElement('input');time.type='number';time.step=String(frame());time.min=String(frame());time.max=String(Math.max(frame(),item.dur-frame()));time.value=Number(point.t.toFixed(3));time.title='アイテム開始からの時間（秒）';
      time.onchange=()=>{const next=clamp(Math.round(Number(time.value||point.t)/frame())*frame(),frame(),Math.max(frame(),item.dur-frame()));snapshot();point.t=next;item.points[state.selectedProp].sort((a,b)=>a.t-b.t);renderAll()};
      const value=document.createElement('input');value.type='number';value.step='any';value.value=point.v;value.title='この中間点の値';
      value.onchange=()=>{snapshot();point.v=Number(value.value);renderPreview();renderTimeline();drawGraph()};
      const ease=document.createElement('select');EASES.forEach(name=>{const op=document.createElement('option');op.value=name;op.textContent=EASE_LABELS[name];ease.append(op)});ease.value=point.ease||'linear';
      ease.onchange=()=>{snapshot();point.ease=ease.value;renderPreview();drawGraph()};
      const jump=document.createElement('button');jump.type='button';jump.textContent='↦';jump.title='この中間点へ移動';jump.onclick=()=>seek(item.start+point.t);
      const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.title='この中間点を削除';remove.onclick=()=>{snapshot();deletePointAt(item,point.t);renderAll();toast('中間点を削除しました')};
      const timeWrap=document.createElement('div');timeWrap.append(time);const valueWrap=document.createElement('div');valueWrap.append(value);
      row.append(timeWrap,valueWrap,ease,jump,remove);list.append(row);
    });
    content.append(list);
    const graph=document.createElement('div');graph.className='graph-wrap';
    graph.innerHTML='<div class="tiny muted" style="margin:0 0 4px">イージングカーブ（ハンドルをドラッグ）</div><canvas id="easeGraph" width="600" height="240"></canvas>';
    content.append(graph);
    const presets=document.createElement('div');presets.className='preset-grid';
    ['linear','easeIn','easeOut','easeInOut','cubicIn','cubicOut','cubicInOut','backOut','elasticOut','bounceOut','custom'].forEach(name=>{
      const button=document.createElement('button');button.type='button';button.textContent=EASE_LABELS[name];button.onclick=()=>applyEasePreset({ease:name,c1:[.25,.1],c2:[.25,1]});presets.append(button);
    });
    content.append(presets);
    panel.append(heading,content);body.append(panel);
    requestAnimationFrame(()=>drawGraph());
  };

  // Draw YMM4-like diamond markers for every animated parameter, not only the
  // currently selected property. Middle-clicking an item adds a point.
  const baseRenderTimeline=renderTimeline;
  renderTimeline=function(){
    baseRenderTimeline();
    $$('.clip').forEach(clip=>{
      const item=state.items.find(x=>x.id===clip.dataset.id);
      if(!item)return;
      clip.querySelectorAll('.middle-mark').forEach(mark=>mark.remove());
      clip.querySelectorAll('.mm-ymm-point').forEach(mark=>mark.remove());
      pointTimes(item).forEach(localTime=>{
        const marker=document.createElement('button');marker.type='button';marker.className='mm-ymm-point';
        marker.style.left=(localTime/Math.max(.001,item.dur)*100)+'%';
        marker.title='中間点 '+fmtTime(localTime)+'（ドラッグで移動／右クリックで削除）';
        marker.setAttribute('aria-label','中間点 '+fmtTime(localTime));
        marker.addEventListener('pointerdown',event=>{
          if(event.button!==0)return;
          event.preventDefault();event.stopPropagation();
          const startX=event.clientX,originalTime=localTime;
          const otherTimes=pointTimes(item).filter(t=>Math.abs(t-originalTime)>frame()*.25);
          let moved=false;
          const move=ev=>{
            const dx=ev.clientX-startX;
            if(Math.abs(dx)<2&&!moved)return;
            if(!moved){snapshot();moved=true}
            let next=Math.round((originalTime+dx/Math.max(1,state.zoom))/frame())*frame();
            next=clamp(next,frame(),Math.max(frame(),item.dur-frame()));
            const other=otherTimes;
            const lower=Math.max(0,...other.filter(t=>t<originalTime));
            const upper=Math.min(item.dur,...other.filter(t=>t>originalTime));
            next=clamp(next,Math.max(frame(),lower+frame()),Math.min(item.dur-frame(),upper-frame()));
            for(const arr of Object.values(item.points||{})){
              const point=arr.find(p=>Math.abs(p.t-originalTime)<=frame()*.6);
              if(point)point.t=next;
              arr.sort((a,b)=>a.t-b.t);
            }
            marker.style.left=(next/Math.max(.001,item.dur)*100)+'%';
            marker.title='中間点 '+fmtTime(next);renderPreview();
          };
          const up=()=>{
            window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);
            if(moved){renderAll();toast('中間点を移動しました')}
            else{state.selected=[item.id];seek(item.start+originalTime);renderProperties();renderTimeline()}
          };
          window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true});window.addEventListener('pointercancel',up,{once:true});
        });
        marker.addEventListener('contextmenu',event=>{
          event.preventDefault();event.stopPropagation();
          const menu=$('#contextMenu');menu.innerHTML='';
          const jump=document.createElement('button');jump.textContent='この中間点へ移動';jump.onclick=()=>{menu.classList.add('hidden');state.selected=[item.id];seek(item.start+localTime);renderProperties()};
          const remove=document.createElement('button');remove.textContent='中間点を削除';remove.onclick=()=>{menu.classList.add('hidden');snapshot();deletePointAt(item,localTime);renderAll();toast('中間点を削除しました')};
          menu.append(jump,remove);menu.style.left=Math.min(event.clientX,innerWidth-210)+'px';menu.style.top=Math.min(event.clientY,innerHeight-120)+'px';menu.classList.remove('hidden');
        });
        marker.addEventListener('click',event=>{event.preventDefault();event.stopPropagation()});
        clip.append(marker);
      });
      if(!clip.dataset.middleClickAdded){
        clip.dataset.middleClickAdded='true';
        clip.addEventListener('auxclick',event=>{
          if(event.button!==1)return;
          event.preventDefault();event.stopPropagation();state.selected=[item.id];addMiddle();
        });
      }
    });
  };

  // Add a delete-middle-point action to the normal item context menu.
  const baseShowContext=showContext;
  showContext=function(x,y,type,id){
    baseShowContext(x,y,type,id);
    if(type!=='clip')return;
    const item=state.items.find(entry=>entry.id===id)||selectedItem();
    if(!item)return;
    const nearest=nearestPoint(item,state.playhead-item.start);
    const menu=$('#contextMenu');
    const remove=document.createElement('button');remove.textContent='再生位置付近の中間点を削除';
    remove.onclick=()=>{menu.classList.add('hidden');if(nearest!=null){snapshot();deletePointAt(item,nearest);renderAll();toast('中間点を削除しました')}else toast('近くに中間点がありません')};
    menu.append(remove);
  };

  // Password visibility and reliable copy/paste in the username and password fields.
  const password=$('#mmPassword');
  if(password&&!$('.mm-password-toggle')){
    const field=password.closest('.mm-auth-field');
    const label=field?.querySelector('span');
    if(label)label.textContent='パスワード';
    const shell=document.createElement('div');shell.className='mm-password-shell';
    password.parentNode.insertBefore(shell,password);shell.append(password);
    const toggle=document.createElement('button');toggle.type='button';toggle.className='mm-password-toggle';toggle.textContent='表示';
    toggle.setAttribute('aria-label','パスワードを表示');toggle.setAttribute('aria-pressed','false');
    toggle.onclick=()=>{
      const show=password.type==='password';password.type=show?'text':'password';
      toggle.textContent=show?'隠す':'表示';toggle.setAttribute('aria-label',show?'パスワードを隠す':'パスワードを表示');toggle.setAttribute('aria-pressed',String(show));
    };
    shell.append(toggle);
    const userLabel=$('#mmUsername')?.closest('.mm-auth-field')?.querySelector('span');
    if(userLabel)userLabel.textContent='ユーザーID（Username）';
    const userInput=$('#mmUsername');if(userInput)userInput.autocapitalize='none';
  }

  // Separate account creation from the follow-up login so a successful registration
  // is never misreported as a failed creation when the second step has a network issue.
  mmSubmitAuth=async function(event){
    event.preventDefault();
    const button=$('#mmAuthSubmit');
    button.disabled=true;
    mmSetAuthError('');
    const username=$('#mmUsername').value.trim().toLowerCase();
    const passwordValue=$('#mmPassword').value;
    const displayName=$('#mmDisplayName').value.trim()||username;
    const registering=mmAuthMode==='register';
    try{
      if(!/^[a-z0-9_]{3,24}$/.test(username))throw new Error('ユーザーIDは英小文字・数字・_の3〜24文字で入力してください。');
      if(passwordValue.length<8||passwordValue.length>72)throw new Error('パスワードは8〜72文字で入力してください。');
      mmSetTrustedPreference();
      if(registering){
        const registration=await mmAccountRequest('register',{username,password:passwordValue,displayName});
        if(!registration?.ok)throw new Error(registration?.error||'アカウントを作成できませんでした。');
      }
      let login;
      try{
        login=await mmAccountRequest('login',{username,password:passwordValue});
      }catch(loginError){
        if(registering){
          mmSetAuthMode('login');
          mmSetAuthError('アカウントは作成済みです。ログインに失敗しました。ユーザーIDとパスワードを確認して、もう一度ログインしてください。詳細: '+(loginError.message||'接続エラー'));
          return;
        }
        throw loginError;
      }
      await mmCompleteSession(login.session);
      $('#mmPassword').value='';
      toast(registering?'アカウントを作成してログインしました':'ログインしました');
    }catch(error){
      mmSetAuthError(error.message||'認証に失敗しました。ネットワークを確認してください。');
    }finally{
      button.disabled=false;
    }
  };

  // Friend inbox real-time subscriptions and a low-frequency recovery poll.
  let mmFriendChannel=null, mmFriendPoll=0;
  const seenIncoming=new Set();
  async function checkFriendInbox(notify){
    if(!mmClient||!mmUser)return;
    const {data,error}=await mmClient.from('friendships').select('user_id,created_at').eq('friend_id',mmUser.id).eq('status','pending');
    if(error)throw error;
    const present=new Set((data||[]).map(row=>row.user_id));
    if(notify){
      for(const id of present){
        if(!seenIncoming.has(id)){
          seenIncoming.add(id);toast('新しいフレンド申請が届きました');
          const status=$('#mmCommunityStatus');if(status)status.textContent='フレンド申請あり';
        }
      }
    }else present.forEach(id=>seenIncoming.add(id));
    for(const id of [...seenIncoming])if(!present.has(id))seenIncoming.delete(id);
    if(mmCommunityTab==='friends')mmRenderFriends().catch(mmToastError);
  }
  function onFriendRowChange(payload,side){
    const row=payload?.new||{};
    if(side==='in'&&payload.eventType==='INSERT'&&row.friend_id===mmUser?.id&&row.status==='pending'){
      if(!seenIncoming.has(row.user_id)){seenIncoming.add(row.user_id);toast('新しいフレンド申請が届きました')}
      const status=$('#mmCommunityStatus');if(status)status.textContent='フレンド申請あり';
    }
    if(side==='out'&&payload.eventType==='UPDATE'&&row.user_id===mmUser?.id&&row.status==='accepted')toast('フレンド申請が承認されました');
    if(mmCommunityTab==='friends')mmRenderFriends().catch(mmToastError);
    if(mmCommunityTab==='dm'&&row.status==='accepted')mmRenderDMList().catch(mmToastError);
  }
  function startFriendRealtime(){
    if(!mmClient||!mmUser)return;
    if(mmFriendChannel){try{mmClient.removeChannel(mmFriendChannel)}catch{}mmFriendChannel=null}
    mmFriendChannel=mmClient.channel('mm-friend-inbox-'+mmUser.id)
      .on('postgres_changes',{event:'*',schema:'public',table:'friendships',filter:'friend_id=eq.'+mmUser.id},payload=>onFriendRowChange(payload,'in'))
      .on('postgres_changes',{event:'*',schema:'public',table:'friendships',filter:'user_id=eq.'+mmUser.id},payload=>onFriendRowChange(payload,'out'))
      .subscribe();
    checkFriendInbox(false).catch(mmToastError);
    clearInterval(mmFriendPoll);
    mmFriendPoll=setInterval(()=>{if(document.visibilityState==='visible')checkFriendInbox(true).catch(()=>{})},15000);
  }
  const baseCompleteSession=mmCompleteSession;
  mmCompleteSession=async function(session){await baseCompleteSession(session);startFriendRealtime()};
  const baseLogout=mmLogout;
  mmLogout=async function(){
    clearInterval(mmFriendPoll);mmFriendPoll=0;
    if(mmFriendChannel){try{await mmClient.removeChannel(mmFriendChannel)}catch{}mmFriendChannel=null}
    seenIncoming.clear();return baseLogout();
  };

  // Treat reciprocal incoming requests as acceptance rather than a duplicate error.
  mmSearchFriend=async function(){
    const input=$('#mmFriendSearch'),result=$('#mmFriendSearchResult');
    const username=input.value.trim().toLowerCase();
    if(!username){result.textContent='ユーザー名を入力してください。';return}
    result.textContent='検索中…';
    try{
      const {data:profile,error}=await mmClient.from('profiles').select('id,username,display_name,avatar_url').eq('username',username).maybeSingle();
      if(error)throw error;
      if(!profile||profile.id===mmUser.id){result.textContent='ユーザーが見つかりません。';return}
      const [{data:outgoing,error:e1},{data:incoming,error:e2}]=await Promise.all([
        mmClient.from('friendships').select('status').eq('user_id',mmUser.id).eq('friend_id',profile.id).maybeSingle(),
        mmClient.from('friendships').select('status').eq('user_id',profile.id).eq('friend_id',mmUser.id).maybeSingle()
      ]);
      if(e1)throw e1;if(e2)throw e2;
      let label='フレンド申請',disabled=false,mode='send';
      if(outgoing?.status==='accepted'||incoming?.status==='accepted'){label='フレンド';disabled=true;mode='done'}
      else if(incoming?.status==='pending'){label='届いている申請を承認';mode='accept'}
      else if(outgoing?.status==='pending'){label='申請中';disabled=true;mode='pending'}
      result.innerHTML='<div class="mm-user-row"><div class="mm-user-avatar">'+mmAvatar(profile)+'</div><div class="mm-user-name"><b>'+mmEsc(profile.display_name||profile.username)+'</b><small>@'+mmEsc(profile.username)+'</small></div><button id="mmFriendAction" class="primary small" '+(disabled?'disabled':'')+'>'+label+'</button></div>';
      $('#mmFriendAction').onclick=async()=>{
        const button=$('#mmFriendAction');button.disabled=true;
        try{
          if(mode==='accept'){
            const {error}=await mmClient.from('friendships').update({status:'accepted'}).eq('user_id',profile.id).eq('friend_id',mmUser.id);
            if(error)throw error;toast('フレンドになりました');
          }else if(mode==='send'){
            const {error}=await mmClient.from('friendships').insert({user_id:mmUser.id,friend_id:profile.id,status:'pending'});
            if(error)throw error;toast('フレンド申請を送信しました');
          }
          await mmRenderFriends();
          result.textContent=mode==='send'?'フレンド申請を送信しました。相手がオンラインなら通知されます。':'フレンド申請を承認しました。';
        }catch(error){button.disabled=false;mmToastError(error)}
      };
    }catch(error){result.textContent=error.message||'ユーザー検索に失敗しました。'}
  };

  const loginForm=$('#mmAuthForm');
  if(loginForm){loginForm.onsubmit=mmSubmitAuth;loginForm.addEventListener('paste',()=>{},true);}
  const usernameField=$('#mmUsername');
  if(usernameField){usernameField.setAttribute('autocomplete','username');usernameField.spellcheck=false}
  const passField=$('#mmPassword');
  if(passField){passField.setAttribute('autocomplete','current-password');passField.spellcheck=false}
})();