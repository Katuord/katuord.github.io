/* MovieMaker Web: verified publishing links + authenticated global chat. */
(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const CHAT_TABLE='moviemaker_global_messages';
  let globalChannel=null,globalPoll=0,lastGlobalSend=0,renderToken=0,routeOpenRunning=false;

  // Make community projects safe to open: another creator's project becomes
  // an editable local copy, never an attempted update to the owner's cloud row.
  if(typeof mmLoadCloudProject==='function'){
    const baseLoadCloudProject=mmLoadCloudProject;
    mmLoadCloudProject=async function(id,...args){
      if(!mmRequireUser())return;
      const {data:row,error}=await mmClient.from('moviemaker_projects')
        .select('id,owner_id,title,visibility').eq('id',id).single();
      if(error)throw error;
      const result=await baseLoadCloudProject.call(this,id,...args);
      if(row.owner_id!==mmUser.id){
        state.cloudProjectId=null;
        state.title=(row.title||state.title||'作品')+' (コピー)';
        try{updateProjectTitle()}catch{}
        toast('他のユーザーの作品をコピーとして開きました。自分の作品として保存できます。');
      }
      stopGlobalChat();
      return result;
    };
  }

  if($('#mmShareBtn'))$('#mmShareBtn').onclick=mmSharePrompt;

  // A successful cloud save must be visible in the database with the requested
  // visibility. The old update path could return an id even when zero rows changed.
  if(typeof mmSaveCloud==='function'){
    const baseSaveCloud=mmSaveCloud;
    mmSaveCloud=async function(visibility='private',description=''){
      const id=await baseSaveCloud.call(this,visibility,description);
      if(!id)throw new Error('クラウド保存を開始できませんでした。ログイン状態を確認してください。');
      const {data:row,error}=await mmClient.from('moviemaker_projects')
        .select('id,owner_id,visibility,revision').eq('id',id).maybeSingle();
      if(error)throw error;
      if(!row||row.owner_id!==mmUser.id)throw new Error('作品の保存結果を確認できません。所有者権限を確認してください。');
      if(row.visibility!==visibility)throw new Error('公開設定を保存できませんでした。もう一度お試しください。');
      return id;
    };
  }

  function projectShareUrl(id){
    const url=new URL(location.href);
    url.searchParams.set('project',id);
    return url.toString();
  }
  async function copyText(value){
    try{await navigator.clipboard.writeText(value);toast('共有リンクをコピーしました');return true}
    catch{
      const box=document.createElement('textarea');box.value=value;box.setAttribute('readonly','');
      box.style.cssText='position:fixed;left:-9999px;top:0';
      document.body.append(box);box.select();
      let copied=false;try{copied=document.execCommand('copy')}catch{}
      box.remove();if(copied)toast('共有リンクをコピーしました');else toast('リンク欄を選択してコピーしてください');
      return copied;
    }
  }
  function showShareLink(id,visibility){
    const url=projectShareUrl(id),box=document.createElement('div');
    const message=document.createElement('p');
    message.textContent=visibility==='public'
      ?'公開作品一覧に表示されます。リンクを知っている人は作品を開けます。'
      :'限定公開です。公開作品一覧には表示されず、リンクを知っている人だけが開けます。';
    const input=document.createElement('input');input.type='text';input.readOnly=true;input.value=url;
    input.style.cssText='width:100%;box-sizing:border-box;margin:8px 0;padding:9px';
    const copy=document.createElement('button');copy.type='button';copy.className='primary';copy.textContent='リンクをコピー';
    copy.onclick=()=>copyText(url);
    const open=document.createElement('button');open.type='button';open.textContent='共有ページを開く';
    open.style.marginLeft='6px';open.onclick=()=>window.open(url,'_blank','noopener');
    box.append(message,input,copy,open);
    showDialog('作品を共有しました',box,[['閉じる',closeDialog]]);
    input.focus();input.select();
  }
  mmSharePrompt=function(){
    if(!mmRequireUser())return;
    const box=document.createElement('div');
    const info=document.createElement('p');
    info.className='muted';
    info.textContent='作品データと素材をクラウドに保存し、共有範囲を設定します。';
    const visibilityLabel=document.createElement('label');visibilityLabel.textContent='公開範囲';
    const visibility=document.createElement('select');visibility.style.cssText='display:block;width:100%;margin:5px 0 12px;height:34px';
    [['public','公開 — コミュニティ一覧に掲載'],['unlisted','限定公開 — リンクを知っている人のみ']].forEach(([value,label])=>{
      const o=document.createElement('option');o.value=value;o.textContent=label;visibility.append(o);
    });
    const descriptionLabel=document.createElement('label');descriptionLabel.textContent='作品の説明';
    const description=document.createElement('textarea');description.rows=4;description.maxLength=2000;
    description.placeholder='作品について紹介しよう';description.style.cssText='display:block;width:100%;box-sizing:border-box;margin-top:5px';
    box.append(info,visibilityLabel,visibility,descriptionLabel,description);
    showDialog('作品を公開・共有',box,[
      ['キャンセル',closeDialog],
      ['公開する',async()=>{
        const scope=visibility.value,desc=description.value;
        closeDialog();
        try{const id=await mmSaveCloud(scope,desc);showShareLink(id,scope)}
        catch(error){mmToastError(error)}
      },'primary']
    ]);
  };

  // Shared-project links open after login. RLS still decides whether the project
  // is public/unlisted; private projects cannot be fetched by another account.
  if(typeof mmCompleteSession==='function'){
    const baseCompleteSession=mmCompleteSession;
    mmCompleteSession=async function(session,...args){
      const result=await baseCompleteSession.call(this,session,...args);
      if(routeOpenRunning)return result;
      const url=new URL(location.href),id=url.searchParams.get('project');
      if(id&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)){
        routeOpenRunning=true;
        try{
          await mmLoadCloudProject(id);
          url.searchParams.delete('project');
          history.replaceState(history.state,'',url.pathname+url.search+url.hash);
        }catch(error){mmToastError(error)}
        finally{routeOpenRunning=false}
      }
      return result;
    };
  }

  function stopGlobalChat(){
    if(globalPoll){clearInterval(globalPoll);globalPoll=0}
    if(globalChannel&&mmClient){try{mmClient.removeChannel(globalChannel)}catch{}}
    globalChannel=null;
  }
  function onlineCount(){
    if(!globalChannel)return 0;
    try{return Object.values(globalChannel.presenceState()||{}).reduce((n,list)=>n+(Array.isArray(list)?list.length:0),0)}
    catch{return 0}
  }
  function setOnlineStatus(text){
    const node=$('#mmGlobalOnline');if(node)node.textContent=text;
  }
  async function renderGlobalMessages(preserveScroll=false){
    if(mmCommunityTab!=='global'||!mmRequireUser())return;
    const messagesNode=$('#mmGlobalMessages');if(!messagesNode)return;
    const token=++renderToken;
    const nearBottom=messagesNode.scrollHeight-messagesNode.scrollTop-messagesNode.clientHeight<90;
    const previousTop=messagesNode.scrollTop;
    const {data:rows,error}=await mmClient.from(CHAT_TABLE)
      .select('id,user_id,content,created_at').order('created_at',{ascending:false}).limit(100);
    if(error)throw error;
    if(token!==renderToken||mmCommunityTab!=='global')return;
    const ordered=(rows||[]).reverse(),profiles=await mmGetProfiles(ordered.map(m=>m.user_id));
    if(token!==renderToken||mmCommunityTab!=='global')return;
    messagesNode.innerHTML=ordered.map(m=>{
      const profile=profiles[m.user_id]||{},mine=m.user_id===mmUser.id;
      const who=profile.display_name||profile.username||'user';
      const time=new Date(m.created_at).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
      return '<article class="mm-global-message'+(mine?' mine':'')+'">'
        +'<div class="mm-global-avatar">'+mmAvatar(profile)+'</div>'
        +'<div class="mm-global-message-main"><div class="mm-global-message-meta"><b>'+mmEsc(who)+'</b><span>@'+mmEsc(profile.username||'user')+'</span><time>'+mmEsc(time)+'</time>'
        +(mine?'<button type="button" class="mm-global-delete" data-mm-global-delete="'+mmEsc(m.id)+'" title="自分の投稿を削除">削除</button>':'')
        +'</div><p>'+mmEsc(m.content).replace(/\n/g,'<br>')+'</p></div></article>';
    }).join('')||'<div class="mm-community-empty">まだ投稿はありません。最初のメッセージを送ってみよう。</div>';
    if(!preserveScroll||nearBottom)messagesNode.scrollTop=messagesNode.scrollHeight;
    else messagesNode.scrollTop=previousTop;
    messagesNode.querySelectorAll('[data-mm-global-delete]').forEach(button=>{
      button.onclick=async()=>{
        button.disabled=true;
        try{
          const {error}=await mmClient.from(CHAT_TABLE).delete().eq('id',button.dataset.mmGlobalDelete).eq('user_id',mmUser.id);
          if(error)throw error;
          await renderGlobalMessages(true);
        }catch(error){button.disabled=false;mmToastError(error)}
      };
    });
  }
  async function sendGlobalMessage(){
    if(!mmRequireUser())return;
    const input=$('#mmGlobalInput'),button=$('#mmGlobalSend');
    const content=String(input?.value||'').trim();
    if(!content)return;
    if(content.length>500){toast('メッセージは500文字以内にしてください');return}
    const now=Date.now();if(now-lastGlobalSend<650){toast('少し待ってから送信してください');return}
    lastGlobalSend=now;if(button)button.disabled=true;
    try{
      const {error}=await mmClient.from(CHAT_TABLE).insert({user_id:mmUser.id,content});
      if(error)throw error;
      input.value='';await renderGlobalMessages(false);
    }catch(error){mmToastError(error)}
    finally{if(button)button.disabled=false;input?.focus()}
  }
  function startGlobalChat(){
    if(globalChannel||!mmRequireUser())return;
    try{
      globalChannel=mmClient.channel('mm-global-chat-presence',{
        config:{presence:{key:mmUser.id}}
      }).on('postgres_changes',{
        event:'*',schema:'public',table:CHAT_TABLE
      },()=>{
        if(mmCommunityTab==='global')renderGlobalMessages(true).catch(mmToastError);
      }).on('presence',{event:'sync'},()=>{
        setOnlineStatus('オンライン '+onlineCount()+' 人');
      }).subscribe(async status=>{
        if(status==='SUBSCRIBED'){
          try{
            await globalChannel.track({
              user_id:mmUser.id,
              username:mmProfile?.username||'user',
              online_at:new Date().toISOString()
            });
            setOnlineStatus('オンライン '+onlineCount()+' 人');
          }catch(error){setOnlineStatus('チャット接続中')}
        }else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'){
          setOnlineStatus('再接続中…');
        }
      });
    }catch(error){console.warn('Global chat realtime unavailable',error);setOnlineStatus('更新確認中')}
    if(!globalPoll)globalPoll=setInterval(()=>{
      if(mmCommunityTab==='global')renderGlobalMessages(true).catch(mmToastError);
    },15000);
  }
  function renderGlobalChat(){
    const body=$('#mmCommunityBody');if(!body)return;
    body.innerHTML='<section class="mm-global-chat">'
      +'<header class="mm-global-chat-head"><div><b>グローバルチャット</b><small>MovieMaker Web のユーザー全員が参加できます</small></div><span id="mmGlobalOnline">接続中…</span><button type="button" id="mmGlobalRefresh" class="small">更新</button></header>'
      +'<div id="mmGlobalMessages" class="mm-global-messages" aria-live="polite"><div class="mm-community-empty">メッセージを読み込んでいます…</div></div>'
      +'<form id="mmGlobalForm" class="mm-global-form"><textarea id="mmGlobalInput" maxlength="500" rows="2" placeholder="メッセージを入力…（Enterで送信、Shift+Enterで改行）"></textarea><button id="mmGlobalSend" class="primary" type="submit">送信</button></form>'
      +'<div class="mm-global-footer">最大500文字 · 他の人への個人情報や迷惑行為の投稿は控えてください。</div>'
      +'</section>';
    $('#mmGlobalForm').onsubmit=e=>{e.preventDefault();sendGlobalMessage()};
    $('#mmGlobalInput').addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();sendGlobalMessage()}
    });
    $('#mmGlobalRefresh').onclick=()=>renderGlobalMessages(false).catch(mmToastError);
    startGlobalChat();renderGlobalMessages(false).catch(error=>{
      const node=$('#mmGlobalMessages');if(node)node.innerHTML='<div class="mm-community-empty">読み込みに失敗しました。<br>'+mmEsc(error.message)+'<br><button id="mmGlobalRetry" class="small">再試行</button></div>';
      $('#mmGlobalRetry')?.addEventListener('click',()=>renderGlobalMessages(false).catch(mmToastError));
    });
  }

  // Add a real tab to the existing community navigation.
  const firstTab=$('[data-mm-tab]');
  if(firstTab&&!$('[data-mm-tab="global"]')){
    const tab=document.createElement('button');
    tab.type='button';tab.dataset.mmTab='global';
    tab.className=firstTab.className.split(/\s+/).filter(name=>name&&name!=='active').join(' ');
    tab.textContent='グローバルチャット';
    tab.onclick=()=>mmSwitchCommunityTab('global');
    firstTab.parentElement.append(tab);
  }
  const baseSwitch=mmSwitchCommunityTab;
  mmSwitchCommunityTab=async function(tab){
    if(tab==='global'){
      if(!mmRequireUser())return;
      mmCommunityTab='global';
      $$('[data-mm-tab]').forEach(button=>button.classList.toggle('active',button.dataset.mmTab==='global'));
      renderGlobalChat();return;
    }
    stopGlobalChat();
    return baseSwitch.call(this,tab);
  };
  const closeButton=$('#mmCommunityClose');
  closeButton?.addEventListener('click',()=>{
    if(!$('#mmCommunityOverlay')?.classList.contains('show'))stopGlobalChat();
  });
  // Rebind the logout button after wrapping the logout path.
  if($('#mmLogoutBtn'))$('#mmLogoutBtn').addEventListener('click',stopGlobalChat);

  const style=document.createElement('style');style.id='mm-community-publishing-chat-style';
  style.textContent=[
    '.mm-global-chat{display:flex;flex-direction:column;gap:10px;min-height:0;height:min(68vh,680px)}',
    '.mm-global-chat-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--mm-border,#555);border-radius:9px;background:var(--mm-panel-2,#303135)}',
    '.mm-global-chat-head>div{display:flex;flex:1;min-width:160px;flex-direction:column}',
    '.mm-global-chat-head small,.mm-global-footer{font-size:11px;color:var(--mm-muted,#9aa0a6)}',
    '#mmGlobalOnline{font-size:11px;color:var(--mm-accent,#70c9a0)}',
    '.mm-global-messages{flex:1;min-height:180px;overflow:auto;padding:10px;border:1px solid var(--mm-border,#555);border-radius:9px;background:var(--mm-panel,#232428);overscroll-behavior:contain}',
    '.mm-global-message{display:flex;gap:9px;padding:9px 4px;border-bottom:1px solid var(--mm-border-soft,#3b3c42)}',
    '.mm-global-message:last-child{border-bottom:0}',
    '.mm-global-avatar{flex:0 0 32px;width:32px;height:32px;overflow:hidden;display:grid;place-items:center;border-radius:50%;background:var(--mm-accent,#446f9f);font-weight:700}',
    '.mm-global-avatar img{width:100%;height:100%;object-fit:cover}',
    '.mm-global-message-main{flex:1;min-width:0}',
    '.mm-global-message-meta{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:11px}',
    '.mm-global-message-meta span,.mm-global-message-meta time{color:var(--mm-muted,#9298a2)}',
    '.mm-global-message-meta time{margin-left:auto}',
    '.mm-global-message-main p{white-space:normal;overflow-wrap:anywhere;margin:4px 0 0;line-height:1.55}',
    '.mm-global-delete{border:0;background:none;color:var(--mm-muted,#9aa0a6);font-size:10px;cursor:pointer;padding:2px 5px}',
    '.mm-global-form{display:flex;gap:8px;align-items:stretch}',
    '.mm-global-form textarea{flex:1;min-width:0;resize:vertical;min-height:42px;max-height:130px;padding:9px;border:1px solid var(--mm-border,#555);border-radius:8px;background:var(--mm-control,#303136);color:var(--mm-control-text,#eee);font:inherit}',
    '.mm-global-form button{min-width:66px}',
    '.mm-global-footer{padding:0 3px}'
  ].join('\n');
  document.head.append(style);
})();