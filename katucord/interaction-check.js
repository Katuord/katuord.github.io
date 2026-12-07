
const $=s=>document.querySelector(s); const $$=s=>[...document.querySelectorAll(s)];
const uid=()=>Math.random().toString(36).slice(2,10); const now=()=>new Date().toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'});
const seed={profile:{name:'Guest',tag:'guest',about:'',avatar:'G',status:'オンライン'},space:'home',serverId:null,channelId:null,servers:[],friends:[],dms:[],customEmoji:[],roles:[],rooms:[],friendRequests:[]};
let state;try{state=JSON.parse(localStorage.getItem('katucord_state'))||structuredClone(seed)}catch{state=structuredClone(seed)}
state.servers=[];state.friends=[];state.dms=[];state.serverId=null;state.channelId=null;state.dmId=null;
let currentMode='chat', activeRoom=null, drawCtx=null, micOn=false, localStream=null, isVoice=false;
function save(){localStorage.setItem('katucord_state',JSON.stringify(state))}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function avatarHTML(letter,bg){return `<div class="avatar" ${bg?`style="background:${bg}"`:''}>${esc(letter||'?')}</div>`}
function currentServer(){return state.servers.find(s=>s.id===state.serverId)||state.servers[0]}
function currentChannel(){let s=currentServer();return s?.categories.flatMap(g=>g.channels).find(c=>c.id===state.channelId)}
function toast(t){let el=$('#toast');el.textContent=t;el.classList.add('show');clearTimeout(window._toastTimer);window._toastTimer=setTimeout(()=>el.classList.remove('show'),2400)}
function setSpace(space){state.space=space;state.dmId=null;if(space==='home')state.channelId='c1';render()}
function render(){renderRail();renderSide();renderMain();$('#emojiGrid').innerHTML=emojis.concat(state.customEmoji||[]).map(e=>`<button onclick="insertEmoji('${e}')">${e}</button>`).join('');save();$('#userName').textContent=state.profile.name;$('#userTag').textContent='@'+state.profile.tag+' · '+state.profile.status;$('#userAvatar').textContent=state.profile.avatar;$('#topAvatar').textContent=state.profile.avatar}
function renderRail(){let html='';state.servers.forEach(s=>html+=`<button class="railbtn ${state.space==='server'&&state.serverId===s.id?'active':''}" title="${esc(s.name)}" onclick="openServer('${s.id}')">${s.icon_url?`<img src="${esc(s.icon_url)}" alt="">`:esc(s.icon||s.name[0])}</button>`);$('#serverRail').innerHTML=html;$$('.railbtn[data-space]').forEach(b=>b.classList.toggle('active',b.dataset.space===state.space))}
function renderSide(){let root=$('#sideContent'); if(state.space==='friends'||state.space==='home'){ $('#sideTitle').textContent=state.space==='friends'?'フレンド':'ホーム';let f=state.friends.map(x=>`<div class="friendrow" onclick="openDM('${x.id}')">${avatarHTML(x.avatar)}<div style="min-width:0;flex:1"><div>${esc(x.name)}</div><small>${esc(x.status)}</small></div><i class="dot"></i></div>`).join('');root.innerHTML=`<button class="navitem ${state.space==='home'?'active':''}" onclick="setSpace('home')"><span class="navico">⌂</span>ホーム</button><button class="navitem ${state.space==='friends'?'active':''}" onclick="setSpace('friends')"><span class="navico">♧</span>フレンド <span class="tag" style="margin-left:auto">${state.friends.length}</span></button><button class="navitem" onclick="focusKatucordSearch()"><span class="navico">⌕</span>プレイヤーを検索</button><button class="navitem" onclick="openModal('addfriend')"><span class="navico">＋</span>フレンドを追加</button><div class="side-section">ダイレクトメッセージ <button onclick="openModal('addfriend')">＋</button></div>${state.dms.map(d=>`<div class="friendrow ${state.dmId===d.id?'active':''}" onclick="openDMById('${d.id}')">${avatarHTML(d.friend[0])}<div style="flex:1">${esc(d.friend)}<small>ダイレクトメッセージ</small></div></div>`).join('')||'<div style="padding:8px;color:#747d98;font-size:10px">まだDMはありません</div>'}<div class="side-section">フレンド一覧</div>${f}`;}else{let s=currentServer();$('#sideTitle').textContent=s?.name||'サーバー';root.innerHTML=`<button class="navitem" onclick="openModal('invite')"><span class="navico">↗</span>サーバーに招待</button><button class="navitem" onclick="openModal('role')"><span class="navico">✧</span>ロールを管理</button><button class="navitem" onclick="openModal('server')"><span class="navico">⚙</span>サーバー設定</button>`+s.categories.map(g=>`<div class="group-label" onclick="toggleGroup('${g.id}')">⌄ ${esc(g.name)}<button onclick="event.stopPropagation();openModal('channel','${g.id}')">＋</button></div><div id="group-${g.id}">${g.channels.map(c=>`<div class="chan ${c.id===state.channelId?'active':''}" onclick="openChannel('${c.id}')"><span class="${c.type==='voice'?'voice':'hash'}">${c.type==='voice'?'◖))':c.type==='game'?'🎮':'#'}</span><span>${esc(c.name)}</span>${c.type==='voice'?'<span style="margin-left:auto;color:#65dba6;font-size:9px">●</span>':''}</div>`).join('')}</div>`).join('');}}
function renderMain(){let stage=$('#stage');if(state.space==='games'){showGames();return}if(state.dmId){let d=state.dms.find(x=>x.id===state.dmId);$('#channelIcon').textContent='✉';$('#mainTitle').textContent=d?.friend||'DM';$('#mainSubtitle').textContent='ダイレクトメッセージ';$('#composer').placeholder='メッセージを送信';$('#composerWrap').classList.remove('hidden');stage.innerHTML=`<div class="welcome"><div class="eyebrow">DIRECT MESSAGE</div><h1>${esc(d?.friend||'フレンド')} と話そう</h1><p>ここはあなたと${esc(d?.friend||'フレンド')}だけの会話です。通話や一緒に遊ぶ招待も送れます。</p><div class="welcome-actions"><button class="primary" onclick="startVoice()">♬ 通話を開始</button><button class="secondary" onclick="openModal('games')">🎮 ゲームに招待</button></div></div>${renderMessages(d?.messages||[])}`;return}
if(state.space==='friends'||state.space==='home'){ $('#channelIcon').textContent='⌂';$('#mainTitle').textContent=state.space==='friends'?'フレンド':'Katucordへようこそ';$('#mainSubtitle').textContent='友達とつながって、一緒に遊ぼう。';$('#composerWrap').classList.add('hidden');stage.innerHTML=`<div class="welcome"><div class="eyebrow">YOUR COMMUNITY SPACE</div><h1>つながる。話す。いっしょに遊ぶ。<br>Welcome to Katucord.</h1><p>サーバーを作って、自分だけのコミュニティを始めよう。チャンネルやVC、ゲームルームまで一か所に。</p><div class="welcome-actions"><button class="primary" onclick="openModal('settings');settingsTab('account',$$('.tabs button')[1])">ログイン / アカウント作成</button><button class="secondary" onclick="openModal('server')">＋ サーバーを作成</button><button class="secondary" onclick="openModal('discover')">🔎 公開サーバーを探す</button><button class="secondary" onclick="openModal('joinserver')">コードで参加</button><button class="secondary" onclick="setSpace('games')">🎮 ゲームを探す</button><button class="secondary" onclick="setSpace('games')">🎮 ゲームを探す</button></div></div><div class="gridcards"><div class="feature-card"><span class="emoji">💬</span><strong>会話を始める</strong><p>テキストチャンネルやDMで、気軽にメッセージ。</p><button class="secondary" onclick="openModal('addfriend')">フレンドを追加</button></div><div class="feature-card"><span class="emoji">🎙️</span><strong>ボイスチャンネル</strong><p>マイク・カメラを使ってフレンドと通話。</p><button class="secondary" onclick="startVoice()">通話を試す</button></div><div class="feature-card"><span class="emoji">🎨</span><strong>いっしょにお絵描き</strong><p>同じキャンバスに描いて、作品を作ろう。</p><button class="secondary" onclick="openDrawing()">描き始める</button></div><div class="feature-card"><span class="emoji">⌨️</span><strong>タイピングバトル</strong><p>制限時間を決めて、友達とスコア勝負。</p><button class="secondary" onclick="openTyping()">勝負する</button></div></div>`;return;}
let c=currentChannel();if(!c){$('#mainTitle').textContent='チャンネル';$('#stage').innerHTML='<div class="empty">チャンネルがありません</div>';return}$('#channelIcon').textContent=c.type==='voice'?'◖))':c.type==='game'?'🎮':'#';$('#mainTitle').textContent=c.name;$('#mainSubtitle').textContent=c.type==='voice'?'ボイスチャンネル · クリックして参加':c.type==='game'?'ゲームと共有コンテンツ':'メッセージチャンネル';$('#composer').placeholder='# '+c.name+' にメッセージを送信';$('#composerWrap').classList.toggle('hidden',c.type==='voice'||c.type==='game'); if(c.type==='voice'){stage.innerHTML=`<div class="empty"><div class="big">🎙️</div><strong>${esc(c.name)}</strong><p>ボイス機能のUIプレビューです。複数人通話はWebRTC接続の追加後に利用できます。</p><button class="primary" onclick="startVoice()">ボイスチャンネルに参加</button></div>`;return}if(c.type==='game'){stage.innerHTML=`<div class="game-stage"><div class="welcome"><div class="eyebrow">ACTIVITY CHANNEL</div><h1>みんなで遊ぼう！</h1><p>このチャンネルからゲームを起動したり、YouTubeを共有したりできます。</p><div class="welcome-actions"><button class="primary" onclick="openModal('games')">🎮 ゲームを選ぶ</button><button class="secondary" onclick="openModal('youtube')">▶ YouTubeを共有</button><button class="secondary" onclick="openDrawing()">🎨 お絵描き</button></div></div></div>`;return}stage.innerHTML=`<div class="welcome"><div class="eyebrow">TEXT CHANNEL</div><h1># ${esc(c.name)}</h1><p>ここは #${esc(c.name)} チャンネルの始まりです。気軽にメッセージを送ってみよう。</p></div>${renderMessages(c.messages||[])}`;}
function renderMessages(items){return `<div class="messages"><div class="date-divider">今日</div>${items.map(m=>`<div class="msg">${avatarHTML(m.avatar)}<div class="msgbody"><div class="msgline"><strong>${esc(m.user)}</strong>${m.role?`<span class="rolepill">${esc(m.role)}</span>`:''}<span class="time">${esc(m.time)}</span></div><div class="msgtext">${renderChatText(m.text)}</div>${(m.attachments||[]).map(a=>a.type?.startsWith('video/')?`<video src="${esc(a.url)}" controls style="max-width:100%;max-height:320px;border-radius:12px"></video>`:`<a href="${esc(a.url)}" target="_blank" rel="noopener"><img src="${esc(a.url)}" alt="attachment" style="max-width:min(420px,100%);max-height:320px;object-fit:contain;border-radius:12px;display:block;margin-top:8px"></a>`).join('')}<div class="msg-actions">${(m.reactions||[]).map(r=>`<button class="reaction" onclick="reactMessage('${m.id}','${esc(r.split(' ')[0])}')">${esc(r)}</button>`).join('')}<button class="reaction" onclick="reactMessage('${m.id}','💜')">＋☺</button></div></div></div>`).join('')}</div>`}
function openServer(id){state.space='server';state.serverId=id;let s=currentServer();state.channelId=s.categories[0]?.channels[0]?.id;state.dmId=null;render()}
function openChannel(id){state.channelId=id;state.dmId=null;state.space='server';render()}
function openDM(friendId){let f=state.friends.find(x=>x.id===friendId);if(!f)return;let d=state.dms.find(x=>x.friend===f.name);if(!d){d={id:uid(),friend:f.name,messages:[]};state.dms.push(d)}state.dmId=d.id;state.space='friends';render()}
function openDMById(id){state.dmId=id;state.space='friends';render()}
function sendMessage(){let t=$('#composer').value.trim();if(!t)return;let target=state.dmId?state.dms.find(x=>x.id===state.dmId):currentChannel();if(!target){toast('送信先がありません');return}if(!target.messages)target.messages=[];target.messages.push({id:uid(),user:state.profile.name,avatar:state.profile.avatar,role:'',time:now(),text:t,reactions:[]});$('#composer').value='';$('#composer').style.height='26px';renderMain();$('#stage').scrollTop=$('#stage').scrollHeight;save()}
function reactMessage(id,emoji){let target=state.dmId?state.dms.find(x=>x.id===state.dmId):currentChannel();let m=target?.messages.find(x=>x.id===id);if(!m)return;m.reactions=m.reactions||[];let i=m.reactions.findIndex(x=>x.startsWith(emoji));if(i>=0){let n=parseInt(m.reactions[i].split(' ')[1]||'0')+1;m.reactions[i]=emoji+' '+n}else m.reactions.push(emoji+' 1');renderMain()}
const emojis=['😀','😄','😁','😂','🥹','😍','🤔','😎','😭','😡','👍','👎','👏','🙏','💜','❤️','💙','💚','✨','🌟','🔥','🎉','🎮','🎨','🎧','💯','👀','🫶','🐈','🌈','🍀','🚀','☕','🎵','💤'];$('#emojiGrid').innerHTML=emojis.concat(state.customEmoji||[]).map(e=>`<button onclick="insertEmoji('${e}')">${e}</button>`).join('');function toggleEmoji(){$('#emojiPop').classList.toggle('show')}function insertEmoji(e){let t=$('#composer');t.value+=e;t.focus();$('#emojiPop').classList.remove('show')}
$('#composer').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendMessage()}});$('#composer').addEventListener('input',e=>{e.target.style.height='auto';e.target.style.height=Math.min(e.target.scrollHeight,120)+'px'});
function openModal(type,arg){let m=$('#modal');let html='';if(type==='server')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>サーバーを作成</h3><p class="desc">画像・GIF・URLをサーバーアイコンに設定できます。</p><div class="field"><label>サーバー名</label><input id="serverName" placeholder="My community" maxlength="40"></div><div class="field"><label>アイコン画像をアップロード</label><input id="serverIconFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div><div class="field"><label>または画像URL</label><input id="serverIconUrl" placeholder="https://..."></div><div class="field"><label>公開範囲</label><select id="serverVisibility"><option value="private">限定公開（コードを知っている人）</option><option value="public">公開（検索に表示）</option></select></div><div class="field"><label>サーバータグ（カンマ区切り）</label><input id="serverTags" placeholder="gaming, art, japanese"></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">キャンセル</button><button class="primary" onclick="createServer()">作成する</button></div>`;
else if(type==='gif')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>GIFを検索</h3><div class="field"><label>検索ワード</label><input id="gifQuery" placeholder="funny cat, celebration"></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">閉じる</button><button class="primary" onclick="searchGif()">検索</button></div><p class="hint">GIPHYでGIFを選び、URLをメッセージへ貼り付けて共有できます。</p>`;
else if(type==='joingame')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>ゲームルームに参加</h3><div class="field"><label>ルームコード</label><input id="gameJoinCode" placeholder="AB12CD34"></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">キャンセル</button><button class="primary" onclick="joinGameRoomByCode()">参加する</button></div>`;
else if(type==='discover')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>公開サーバーを探す</h3><div class="field"><label>サーバー名・タグで検索</label><input id="discoverQuery" placeholder="gaming, art, community" oninput="searchPublicServers()"></div><div id="discoverResults" class="discover-results">検索語を入力してください。</div>`;
else if(type==='joinserver')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>サーバーコードで参加</h3><p class="desc">フレンドでなくてもコードがあれば参加できます。</p><div class="field"><label>サーバーコード</label><input id="joinServerCode" placeholder="例: A1B2C3D4"></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">キャンセル</button><button class="primary" onclick="joinServerByCode()">参加する</button></div>`;
else if(type==='gif')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>GIFを検索</h3><div class="field"><label>検索ワード</label><input id="gifQuery" placeholder="funny cat, celebration"></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">閉じる</button><button class="primary" onclick="searchGif()">検索</button></div><p class="hint">GIPHYでGIFを選び、URLをメッセージへ貼り付けて共有できます。</p>`;
else if(type==='category')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>チャンネルグループを作成</h3><p class="desc">チャンネルをカテゴリーごとに整理できます。</p><div class="field"><label>グループ名</label><input id="categoryName" placeholder="COMMUNITY" maxlength="32"></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">キャンセル</button><button class="primary" onclick="createCategory()">作成する</button></div>`;
else if(type==='channel')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>チャンネルを追加</h3><p class="desc">カテゴリーの中にチャンネルを作成します。</p><div class="field"><label>チャンネル名</label><input id="channelName" placeholder="new-channel"></div><div class="field"><label>種類</label><select id="channelType"><option value="text">テキスト</option><option value="voice">ボイス</option><option value="game">アクティビティ</option></select></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">キャンセル</button><button class="primary" onclick="createChannel('${arg}')">作成する</button></div>`;
else if(type==='profile')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>プロフィールを編集</h3><div class="field"><label>表示名</label><input id="profileName" value="${esc(state.profile.name)}" maxlength="24" autocomplete="nickname"></div><div class="field"><label>ユーザー名（変更時のみ）</label><input id="profileTag" value="${esc(state.profile.tag)}" maxlength="24" autocomplete="username"></div><div class="field"><label>ユーザー名変更時の現在のパスワード</label><input id="profilePassword" type="password" autocomplete="current-password"></div><div class="field"><label>プロフィール画像 URL</label><input id="profileAvatarUrl" placeholder="https://..."></div><div class="field"><label>画像をアップロード</label><input id="profileAvatarFile" type="file" accept="image/*"></div><div class="field"><label>自己紹介</label><textarea id="profileAbout">${esc(state.profile.about)}</textarea></div><div class="field"><label>ステータス</label><select id="profileStatus"><option>オンライン</option><option>離席中</option><option>取り込み中</option><option>オフライン</option></select></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">キャンセル</button><button class="primary" onclick="saveProfile()">保存</button></div>`;
else if(type==='addfriend')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>フレンドを追加</h3><p class="desc">Katucordタグを入力してフレンドを追加できます。ログイン後はKatucordのユーザー名で検索してフレンド申請できます。</p><div class="field"><label>ユーザー名</label><input id="friendName" placeholder="friend-name"></div><div class="field"><label>メッセージ（任意）</label><input id="friendNote" placeholder="一緒に遊ぼう！"></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">キャンセル</button><button class="primary" onclick="addFriend()">招待を送信</button></div>`;
else if(type==='role')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>ロールを作成</h3><p class="desc">グラデーションカラーのロールを作成できます。</p><div class="field"><label>ロール名</label><input id="roleName" placeholder="CREATOR"></div><div class="field"><label>グラデーションカラー</label><div style="display:flex;gap:10px"><input type="color" id="roleFrom" value="#52cfe0" style="height:42px;padding:4px"><input type="color" id="roleTo" value="#9d75ef" style="height:42px;padding:4px"></div><div class="role-preview" id="rolePreview"></div></div><div class="field"><label>ロール権限</label><div class="permission-grid"><label class="permission-item"><input type="checkbox" class="role-permission" value="manage_server"> サーバー管理</label><label class="permission-item"><input type="checkbox" class="role-permission" value="manage_channels"> チャンネル管理</label><label class="permission-item"><input type="checkbox" class="role-permission" value="manage_roles"> ロール管理</label><label class="permission-item"><input type="checkbox" class="role-permission" value="invite_members"> 招待の作成</label><label class="permission-item"><input type="checkbox" class="role-permission" value="manage_messages"> メッセージ管理</label><label class="permission-item"><input type="checkbox" class="role-permission" value="manage_emojis"> 絵文字・スタンプ管理</label><label class="permission-item"><input type="checkbox" class="role-permission" value="kick_members"> メンバー管理</label><label class="permission-item"><input type="checkbox" class="role-permission" value="manage_voice"> VC管理</label></div></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">キャンセル</button><button class="primary" onclick="createRole()">ロールを作成</button></div>`;
else if(type==='invite')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>サーバーに招待</h3><p class="desc">フレンドでなくても、サーバーコードがあれば参加できます。</p><div class="field"><label>このサーバーの参加コード</label><div style="display:flex;gap:8px"><input id="serverJoinCode" readonly value="${esc(currentServer()?.join_code||'作成時に発行')}"><button class="secondary" onclick="copyServerCode()">コピー</button></div></div><div class="field"><label>サーバーコードで参加</label><input id="joinServerCode" placeholder="コードを入力"></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">閉じる</button><button class="primary" onclick="joinServerByCode()">コードで参加</button></div>`;
else if(type==='settings')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>Katucord 設定</h3><p class="desc">アカウント、セキュリティ、外観を設定できます。</p><div class="tabs"><button class="active" onclick="settingsTab('connection',this)">オンライン接続</button><button onclick="settingsTab('account',this)">アカウント</button><button onclick="settingsTab('appearance',this)">外観</button></div><div id="settingsPane"><div class="field"><label>Supabase Project URL</label><input id="sbUrl" placeholder="https://xxxx.supabase.co"></div><div class="field"><label>Supabase Publishable / anon Key</label><input id="sbKey" placeholder="sb_publishable_..." autocomplete="off"></div><div class="field"><label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="trusted" checked style="width:auto"> このブラウザにログイン状態を保持する</label></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">あとで</button><button class="primary" onclick="connectBackend()">接続する</button></div><p style="font-size:10px;color:#7d86a2;line-height:1.7;margin-top:13px">SQLファイルをSupabase SQL Editorで実行してから接続してください。パスワード認証またはメールリンク認証はSupabase Authを利用します。</p></div>`;
else if(type==='youtube')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>YouTubeを共有</h3><p class="desc">動画URLを埋め込んでチャンネルに共有します。同期再生にはオンライン接続後の共有操作が必要です。</p><div class="field"><label>YouTube URL</label><input id="ytUrl" placeholder="https://www.youtube.com/watch?v=..."></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">キャンセル</button><button class="primary" onclick="shareYoutube()">共有する</button></div>`;
else if(type==='games')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>いっしょに遊ぶ</h3><p class="desc">フレンドを招待してゲームルームを作成しよう。</p><div class="gridcards"><div class="feature-card"><span class="emoji">⚔️</span><strong>SOULBOUND — ボスバトル</strong><p>ターン制の協力バトル。オリジナルの敵と戦おう。</p><button class="primary" onclick="closeModal();openBattle()">プレイ</button></div><div class="feature-card"><span class="emoji">🖼️</span><strong>お絵描きリレー</strong><p>絵を描いて、次の人へお題をつなごう。</p><button class="primary" onclick="closeModal();openDrawing()">プレイ</button></div><div class="feature-card"><span class="emoji">⌨️</span><strong>タイピング勝負</strong><p>制限時間を決めてスコア対決。</p><button class="primary" onclick="closeModal();openTyping()">プレイ</button></div><div class="feature-card"><span class="emoji">📞</span><strong>Gartic Phone風 お絵描き伝言</strong><p>文章と絵を交互につなぐオンラインルーム。</p><button class="primary" onclick="closeModal();createGameRoom('gartic-phone')">ルーム作成</button></div><div class="feature-card"><span class="emoji">🎨</span><strong>協力お絵描き</strong><p>同じキャンバスで作品を作ろう。</p><button class="primary" onclick="closeModal();createGameRoom('draw')">オンラインルーム作成</button></div><div class="feature-card"><span class="emoji">🔑</span><strong>ゲームコードで参加</strong><p>フレンドから届いたコードで参加。</p><button class="secondary" onclick="closeModal();openModal('joingame')">コード入力</button></div><div class="feature-card"><span class="emoji">🎭</span><strong>お題リレー</strong><p>お題に沿って描いて、みんなで当てよう。</p><button class="secondary" onclick="toast('オンライン同期は順次追加します')">準備中</button></div></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">閉じる</button><button class="primary" onclick="closeModal();openModal('invite')">フレンドを招待</button></div>`;
else if(type==='emoji')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>サーバー絵文字・スタンプ</h3><div class="field"><label>名前</label><input id="emojiName" placeholder="sparkle" maxlength="24"></div><div class="field"><label>文字絵文字（任意）</label><input id="emojiValue" placeholder="🌟" maxlength="5"></div><div class="field"><label>画像/GIFアップロード</label><input id="emojiFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">キャンセル</button><button class="primary" onclick="createEmoji()">追加する</button></div>`;
else if(type==='upload')html=`<button class="modal-close" onclick="closeModal()">×</button><h3>メディアを共有</h3><div class="field"><label>画像・GIF・動画（25MBまで）</label><input type="file" id="fileInput" accept="image/*,video/mp4,video/webm"></div><div class="modal-actions"><button class="secondary" onclick="closeModal()">閉じる</button><button class="primary" onclick="uploadAndSend()">アップロードして送信</button></div>`;
m.innerHTML=html;m.querySelectorAll('button:not([type])').forEach(b=>b.type='button');$('#modalOverlay').classList.add('show');if(type==='role'){['roleFrom','roleTo'].forEach(id=>$('#'+id).addEventListener('input',updateRolePreview))}}
function closeModal(){$('#modalOverlay').classList.remove('show')}function createServer(){let name=$('#serverName').value.trim();if(!name){toast('サーバー名を入力してね');return}let s={id:uid(),name,icon:$('#serverIcon').value||'✦',categories:[{id:uid(),name:'GENERAL',channels:[{id:uid(),name:'welcome',type:'text',messages:[]},{id:uid(),name:'voice',type:'voice',messages:[]}]}]};state.servers.push(s);state.serverId=s.id;state.channelId=s.categories[0].channels[0].id;state.space='server';closeModal();render();toast('サーバーを作成しました！')}
function createCategory(){let name=$('#categoryName').value.trim();if(!name){toast('グループ名を入力してね');return}currentServer().categories.push({id:uid(),name:name.toUpperCase(),channels:[]});closeModal();render();toast('チャンネルグループを作成しました')}
async function createEmoji(){try{const name=$('#emojiName').value.trim().toLowerCase().replace(/[^a-z0-9_]/g,'_'),value=$('#emojiValue').value.trim(),file=$('#emojiFile')?.files?.[0];if(!name||(!value&&!file))throw Error('名前と絵文字または画像を指定してください');if(!onlineUser)throw Error('カスタム絵文字にはログインしてください');let url=null;if(file)url=await uploadKatucordAsset(file,'stickers');if(state.space==='server'&&currentServer()){if(url){const {error}=await sb.from('server_stickers').insert({server_id:currentServer().id,owner_id:onlineUser.id,name,image_path:url,mime_type:file.type});if(error)throw error;}else{const {error}=await sb.from('custom_emojis').insert({owner_id:onlineUser.id,server_id:currentServer().id,name,image_path:value});if(error)throw error;}}state.customEmoji=state.customEmoji||[];state.customEmoji.push(value||':'+name+':');closeModal();render();toast('カスタム絵文字/スタンプを登録しました')}catch(e){onlineError(e)}}
function createChannel(groupId){let name=$('#channelName').value.trim().toLowerCase().replace(/\s+/g,'-');if(!name){toast('チャンネル名を入力してね');return}let g=currentServer().categories.find(x=>x.id===groupId);g.channels.push({id:uid(),name,type:$('#channelType').value,messages:[]});state.channelId=g.channels.at(-1).id;closeModal();render();toast('チャンネルを追加しました')}
function saveProfile(){state.profile.name=$('#profileName').value.trim()||'Katu';state.profile.tag=$('#profileTag').value.trim()||'katu';state.profile.avatar=$('#profileAvatar').value||'K';state.profile.about=$('#profileAbout').value;state.profile.status=$('#profileStatus').value;closeModal();render();toast('プロフィールを更新しました')}
function addFriend(){let name=$('#friendName').value.trim();if(!name){toast('ユーザー名を入力してね');return}state.friends.push({id:uid(),name,tag:name.toLowerCase().replace(/\s/g,''),avatar:name[0].toUpperCase(),status:'招待中'});closeModal();render();toast(name+' にフレンド招待を送信しました（デモ）')}
function updateRolePreview(){$('#rolePreview').style.background=`linear-gradient(90deg,${$('#roleFrom').value},${$('#roleTo').value})`}function createRole(){let name=$('#roleName').value.trim();if(!name){toast('ロール名を入力してね');return}let r={id:uid(),name,from:$('#roleFrom').value,to:$('#roleTo').value};currentServer().roles=currentServer().roles||[];currentServer().roles.push(r);closeModal();toast('グラデーションロールを作成しました')}
function copyInvite(){let v=$('#inviteLink').value;navigator.clipboard?.writeText(v).then(()=>toast('招待リンクをコピーしました')).catch(()=>toast(v))}
function settingsTab(t,btn){$('.tabs button').forEach(b=>b.classList.remove('active'));btn.classList.add('active');let p=$('#settingsPane');if(t==='account')p.innerHTML=`<form id="authForm" onsubmit="event.preventDefault();authAction('login')"><div class="field"><label>ユーザー名</label><input id="authUsername" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="your_username"></div><div class="field"><label>パスワード</label><input id="authPassword" name="password" type="password" autocomplete="current-password" required minlength="8" placeholder="8文字以上"></div><div class="field"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="trustDevice" checked style="width:auto"> この端末を信頼して次回からログインを省略</label></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="primary" onclick="authAction('signup')">新規登録</button><button type="submit" class="secondary">ログイン</button><button type="button" class="secondary" onclick="authAction('logout')">ログアウト</button></div></form><p class="hint">メールアドレス不要。パスワードマネージャーの自動入力・保存・生成に対応しています。</p>`;else if(t==='appearance')p.innerHTML=appearanceSettingsHTML();else p.innerHTML=`<div class="field"><label>Supabase Project URL</label><input id="sbUrl" placeholder="https://xxxx.supabase.co"></div><div class="field"><label>Supabase Publishable Key</label><input id="sbKey" placeholder="sb_publishable_..." autocomplete="off"></div><div class="modal-actions"><button class="primary" onclick="connectBackend()">接続する</button></div>`}let sb=null;async function connectBackend(){let url=$('#sbUrl')?.value.trim(),key=$('#sbKey')?.value.trim();if(!url||!key){toast('URLとPublishable Keyを入力してください');return}try{await loadSupabase();sb=window.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,storage:katucordAuthStorage}});let {data,error}=await sb.auth.getSession();if(error)throw error;localStorage.setItem('katucord_sb_url',url);localStorage.setItem('katucord_sb_key',key);$('#connectionLabel').textContent=data.session?'オンライン接続':'接続済み・未ログイン';$('#connectionDot').style.background='#52d6a0';closeModal();toast('Supabaseに接続しました。ログインしてください。')}catch(e){toast('接続エラー: '+(e.message||e))}}
function loadSupabase(){return new Promise((resolve,reject)=>{if(window.supabase)return resolve();let s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0';s.onload=resolve;s.onerror=reject;document.head.appendChild(s)})}
async function authAction(action){try{if(!sb){let u=localStorage.getItem('katucord_sb_url'),k=localStorage.getItem('katucord_sb_key');if(!u||!k)throw Error('先にSupabase接続を設定してください');await loadSupabase();sb=window.supabase.createClient(u,k)}let email=$('#authEmail').value.trim(),password=$('#authPassword').value;if(!email)throw Error('メールアドレスを入力してください');let res;if(action==='signup')res=await sb.auth.signUp({email,password});else if(action==='login')res=await sb.auth.signInWithPassword({email,password});else res=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:location.href}});if(res.error)throw res.error;toast(action==='magic'?'ログインリンクをメールに送信しました':'認証リクエストを送信しました')}catch(e){toast(e.message||'認証に失敗しました')}}
function toggleMicUI(){micOn=!micOn;toast(micOn?'マイク状態: ON（デモ）':'マイク状態: OFF')}
async function startVoice(){if(!navigator.mediaDevices?.getUserMedia){toast('このブラウザではマイクを利用できません');return}try{localStream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});micOn=true;isVoice=true;toast('マイクを許可しました。現在はローカルの音声確認モードです');let banner=document.createElement('div');banner.className='voice-banner';banner.innerHTML='<span style="font-size:20px">🎙️</span><div><b>ボイスチャンネルに参加中（ローカル確認）</b><small>オンライン通話の接続にはSupabaseのRealtimeシグナリング設定が必要です。</small></div><button class="secondary" onclick="stopVoice()">退出</button>';$('#stage').prepend(banner)}catch(e){toast('マイクへのアクセスが許可されませんでした')}}function stopVoice(){localStream?.getTracks().forEach(t=>t.stop());localStream=null;isVoice=false;micOn=false;$$('.voice-banner').forEach(x=>x.remove());toast('ボイスチャンネルから退出しました')}
function toggleMembers(){$('#memberbar').classList.toggle('hidden')}
function openGamesFrom(){setSpace('games')}
function showGames(){ $('#channelIcon').textContent='🎮';$('#mainTitle').textContent='ゲームラウンジ';$('#mainSubtitle').textContent='フレンドと一緒に遊べるアクティビティ';$('#composerWrap').classList.add('hidden');$('#stage').innerHTML=`<div class="game-stage"><div class="welcome"><div class="eyebrow">PLAY TOGETHER</div><h1>一緒に遊ぶ時間を、もっと楽しく。</h1><p>ルームを作ってフレンドを招待。お絵描き・タイピング・協力バトルから選べます。</p><div class="welcome-actions"><button class="primary" onclick="openModal('invite')">↗ フレンドを招待</button></div></div><div class="gridcards"><div class="feature-card"><span class="emoji">⚔️</span><strong>SOULBOUND — 協力ボスバトル</strong><p>攻撃・防御・スキルを選ぶターン制バトル。オリジナルの敵が登場。</p><button class="primary" onclick="openBattle()">プレイする</button></div><div class="feature-card"><span class="emoji">🎨</span><strong>お絵描きリレー</strong><p>同じキャンバスで一緒に描く。お題を決めて創作しよう。</p><button class="primary" onclick="openDrawing()">プレイする</button></div><div class="feature-card"><span class="emoji">⌨️</span><strong>タイピングバトル</strong><p>15秒・30秒・60秒。時間を選んでスコアを競おう。</p><button class="primary" onclick="openTyping()">プレイする</button></div><div class="feature-card"><span class="emoji">🎭</span><strong>お題リレー</strong><p>絵と文章を交互につなぐパーティーゲーム。</p><button class="secondary" onclick="toast('次回アップデートで実装予定')">近日追加</button></div></div></div>`}
function openDrawing(){state.space='games';renderRail();renderSide();$('#composerWrap').classList.add('hidden');$('#channelIcon').textContent='🎨';$('#mainTitle').textContent='お絵描きルーム';$('#mainSubtitle').textContent='キャンバスに自由に描こう';$('#stage').innerHTML=`<div class="game-stage"><div class="eyebrow">COLLABORATIVE CANVAS · BETA</div><h2>みんなで描こう</h2><p>色やペンの太さを選んで描画できます。現在はこの端末内のキャンバスです。マルチ端末同期はオンラインRealtime接続後に有効化します。</p><div class="game-toolbar"><input type="color" id="drawColor" value="#20243a" style="max-width:52px;padding:3px;height:36px"><input type="range" id="drawSize" min="1" max="32" value="5" style="max-width:110px"><button class="secondary" onclick="clearCanvas()">消去</button><button class="secondary" onclick="downloadCanvas()">PNG保存</button><button class="secondary" onclick="openModal('invite')">招待</button></div><div class="canvas-wrap"><canvas id="drawCanvas" width="1000" height="560"></canvas></div></div>`;initCanvas()}
function initCanvas(){let c=$('#drawCanvas'),ctx=c.getContext('2d');ctx.fillStyle='#f4f4f7';ctx.fillRect(0,0,c.width,c.height);let drawing=false;function pos(e){let r=c.getBoundingClientRect();return{x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height}}c.onpointerdown=e=>{drawing=true;c.setPointerCapture(e.pointerId);let p=pos(e);ctx.beginPath();ctx.moveTo(p.x,p.y)};c.onpointermove=e=>{if(!drawing)return;let p=pos(e);ctx.strokeStyle=$('#drawColor').value;ctx.lineWidth=$('#drawSize').value*2;ctx.lineCap='round';ctx.lineJoin='round';ctx.lineTo(p.x,p.y);ctx.stroke()};c.onpointerup=()=>drawing=false;c.onpointercancel=()=>drawing=false;drawCtx=ctx}
function clearCanvas(){if(!drawCtx)return;let c=$('#drawCanvas');drawCtx.fillStyle='#f4f4f7';drawCtx.fillRect(0,0,c.width,c.height)}function downloadCanvas(){let a=document.createElement('a');a.href=$('#drawCanvas').toDataURL('image/png');a.download='katucord-drawing.png';a.click()}
const prompts=['星空の中を泳ぐクジラ','未来の自分の部屋','不思議な生き物','雨の日の小さな街','空飛ぶ島'];let typeTimer=null,typingScore=0,typingStart=0,typingDone=false;
function openTyping(){state.space='games';renderRail();renderSide();$('#composerWrap').classList.add('hidden');$('#channelIcon').textContent='⌨️';$('#mainTitle').textContent='タイピングバトル';$('#mainSubtitle').textContent='時間を選んでスコアに挑戦';$('#stage').innerHTML=`<div class="game-stage"><div class="eyebrow">TYPE RACE</div><h2>Typing Battle</h2><p>制限時間を決めて、表示された文章を正確に入力しよう。正しく入力した文字数がスコアになります。</p><div class="game-toolbar"><select id="typeLimit" style="background:#1b2031;color:white;border:1px solid #343b55;border-radius:8px;padding:9px"><option value="15">15 秒</option><option value="30" selected>30 秒</option><option value="60">60 秒</option></select><button class="primary" onclick="startTyping()">スタート</button><button class="secondary" onclick="openModal('invite')">フレンドを招待</button></div><div class="battlebox" style="text-align:left"><div style="display:flex;justify-content:space-between;color:#aab2cf;font-size:11px"><span>TIME <b id="typeTime">30</b>s</span><span>SCORE <b id="typeScore">0</b></span></div><div class="hp" style="margin:10px 0 16px"><span id="typeProgress" style="width:100%;background:linear-gradient(90deg,#65d7e4,#7184ff)"></span></div><div id="typePrompt" style="font-size:17px;line-height:2;letter-spacing:1px;color:#e6eaff;min-height:74px">スタートを押すとお題が表示されます。</div><textarea id="typeInput" disabled placeholder="ここに入力…" style="width:100%;margin-top:14px;background:#14192a;border:1px solid #465071;border-radius:9px;padding:12px;color:white;min-height:90px;resize:vertical"></textarea><div id="typeResult" style="font-size:12px;color:#aeb8d8;margin-top:10px">WPM / 正確率はラウンド終了時に表示</div></div></div>`}
function startTyping(){clearInterval(typeTimer);let limit=+$('#typeLimit').value,p=prompts[Math.floor(Math.random()*prompts.length)];$('#typePrompt').textContent=p;$('#typeInput').value='';$('#typeInput').disabled=false;$('#typeInput').focus();typingStart=Date.now();typingDone=false;typingScore=0;$('#typeTime').textContent=limit;$('#typeScore').textContent='0';$('#typeResult').textContent='入力開始！';$('#typeProgress').style.width='100%';$('#typeInput').oninput=()=>{let v=$('#typeInput').value;let n=0;for(let i=0;i<Math.min(v.length,p.length);i++)if(v[i]===p[i])n++;typingScore=n;$('#typeScore').textContent=n;if(v===p)endTyping(true)};typeTimer=setInterval(()=>{let left=limit-Math.floor((Date.now()-typingStart)/1000);$('#typeTime').textContent=Math.max(0,left);$('#typeProgress').style.width=Math.max(0,left/limit*100)+'%';if(left<=0)endTyping(false)},180)}
function endTyping(completed){if(typingDone)return;typingDone=true;clearInterval(typeTimer);$('#typeInput').disabled=true;let elapsed=(Date.now()-typingStart)/1000,wpm=Math.round(typingScore/5/(elapsed/60)),acc=Math.round(typingScore/Math.max(1,$('#typeInput').value.length)*100);$('#typeResult').textContent=`${completed?'COMPLETE!':'TIME UP!'}  スコア ${typingScore} · 正確率 ${acc}% · 推定 ${wpm} WPM`;}
let enemyHP=100,turn=0;function openBattle(){state.space='games';renderRail();renderSide();$('#composerWrap').classList.add('hidden');$('#channelIcon').textContent='⚔️';$('#mainTitle').textContent='SOULBOUND — ボスバトル';$('#mainSubtitle').textContent='Turn-based co-op battle · Prototype';enemyHP=100;turn=0;$('#stage').innerHTML=`<div class="game-stage"><div class="eyebrow">SOULBOUND · ORIGINAL RPG</div><h2>Unknown Entity</h2><p>謎の存在が立ちはだかる。行動を選んで戦おう。</p><div class="battlebox"><div style="font-size:10px;color:#b5bfdc;letter-spacing:2px">BOSS · LV. 05</div><div class="enemy" id="enemyArt">◈</div><div style="font-weight:800;font-size:13px">THE HOLLOW</div><div class="hp" style="max-width:360px;margin:9px auto"><span id="enemyHP" style="width:100%"></span></div><div style="font-size:10px;color:#9ca6c5"><span id="enemyHPText">100 / 100 HP</span></div></div><div class="battle-actions"><button class="primary" onclick="battleAct('attack')">⚔ 攻撃</button><button class="secondary" onclick="battleAct('guard')">🛡 防御</button><button class="secondary" onclick="battleAct('skill')">✦ スキル</button><button class="secondary" onclick="battleAct('heal')">♡ 回復</button></div><div class="battlebox" style="text-align:left;padding:13px"><b style="font-size:11px">BATTLE LOG</b><div id="battleLog" style="font-size:11px;color:#aeb8d5;margin-top:8px;line-height:1.8">戦闘開始。あなたのターンです。</div></div><div class="game-toolbar"><button class="secondary" onclick="openModal('invite')">フレンドを招待</button><span class="tag">協力プレイ同期: オンライン接続後に対応</span></div></div>`}
function battleAct(act){if(enemyHP<=0){toast('ボスを倒しました！');return}turn++;let dmg=act==='attack'?18:act==='skill'?30:act==='heal'?0:0;if(act==='heal'){dmg=0}else enemyHP=Math.max(0,enemyHP-dmg);let msg=act==='attack'?`あなたの攻撃！ ${dmg} ダメージ。`:act==='skill'?`スキルを発動！ ${dmg} ダメージ！`:act==='guard'?'防御の構えをとった。':'HPを回復した。';if(enemyHP>0){let hit=act==='guard'?3:8;msg+=` ボスの反撃！ ${hit} ダメージ。`}else msg+=' ボスを撃破した！';$('#battleLog').textContent=msg;$('#enemyHP').style.width=enemyHP+'%';$('#enemyHPText').textContent=enemyHP+' / 100 HP';$('#enemyArt').textContent=enemyHP===0?'✧':'◈';if(enemyHP===0)toast('VICTORY!')}
function shareYoutube(){let url=$('#ytUrl').value.trim(),id='';try{let u=new URL(url);if(u.hostname.includes('youtu.be'))id=u.pathname.slice(1);else id=u.searchParams.get('v')||u.pathname.split('/').filter(Boolean).at(-1)}catch{}if(!/^[\w-]{11}$/.test(id)){toast('有効なYouTube URLを入力してください');return}closeModal();let c=currentChannel();if(!c||c.type!=='text'){toast('テキストチャンネルを開いてから共有してください');return}c.messages.push({id:uid(),user:state.profile.name,avatar:state.profile.avatar,time:now(),text:'▶ YouTube共有: https://www.youtube.com/watch?v='+id,reactions:[]});renderMain();let wrap=document.createElement('div');wrap.className='welcome';wrap.innerHTML=`<div class="eyebrow">WATCH TOGETHER · PREVIEW</div><h1>動画を共有しました</h1><iframe width="100%" height="315" src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube video" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen style="border-radius:10px;margin-top:12px"></iframe><p style="margin-top:8px">※動画の再生位置同期は未接続です。YouTubeの利用規約・埋め込み設定に従って再生されます。</p>`;$('#stage').prepend(wrap);save()}
function toggleGroup(id){let el=$('#group-'+id);if(el)el.classList.toggle('hidden')}
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){$('#globalSearch').focus();e.preventDefault()}if(e.key==='Escape')closeModal()});
// Auto-connect the public Supabase project config. Authentication is still user-initiated.
async function autoConnectKatucord(){
 const cfg=window.KATUCORD_CONFIG;
 if(!cfg||!cfg.url||!cfg.publishableKey)return;
 try{
  await loadSupabase();
  sb=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:katucordAuthStorage,experimental:{passkey:true}}});
  const {data,error}=await sb.auth.getSession();
  if(error)throw error;
  localStorage.setItem('katucord_sb_url',cfg.url);
  localStorage.setItem('katucord_sb_key',cfg.publishableKey);
  $('#connectionLabel').textContent=data.session?'オンライン・ログイン中':'オンライン基盤接続済み';
  $('#connectionDot').style.background='#52d6a0';
  sb.auth.onAuthStateChange((_event,session)=>{
   $('#connectionLabel').textContent=session?'オンライン・ログイン中':'オンライン基盤接続済み';
   $('#connectionDot').style.background='#52d6a0';
  });
 }catch(e){
  $('#connectionLabel').textContent='オンライン接続エラー';
  $('#connectionDot').style.background='#ff6f88';
  console.error('Katucord Supabase connection failed',e);
 }
}
// Katucord online data layer — browser-safe Supabase publishable key only.
let onlineUser = null;
let activeRealtimeSub = null;
let activeRealtimeKey = '';
let onlineProfileCache = new Map();
const originalKatucordRender = render;
render = function(){ originalKatucordRender(); if(onlineUser) subscribeKatucordRealtime().catch(e=>console.warn(e)); };
function onlineRequire(){if(!sb||!onlineUser)throw new Error('オンラインアカウントにログインしてください');}
function onlineError(e){console.error('Katucord online error',e);toast(e?.message||'オンライン処理に失敗しました');}
function toChatMessage(row,profile){return {id:row.id,user:profile?.display_name||profile?.username||'Unknown',avatar:(profile?.display_name||profile?.username||'?').slice(0,1),role:'',time:new Date(row.created_at).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'}),text:row.content,reactions:[],attachments:row.attachments||[]};}
async function getOnlineProfiles(ids){const missing=[...new Set(ids)].filter(id=>id&&!onlineProfileCache.has(id));if(missing.length){const {data,error}=await sb.from('profiles').select('id,username,display_name,avatar_url,about,status').in('id',missing);if(error)throw error;(data||[]).forEach(p=>onlineProfileCache.set(p.id,p));}return ids.map(id=>onlineProfileCache.get(id)).filter(Boolean);}
async function refreshKatucordOnline(){
 if(!sb)return;const {data:{user},error:userError}=await sb.auth.getUser();if(userError)throw userError;if(!user){onlineUser=null;return;}onlineUser=user;
 let {data:profile,error}=await sb.from('profiles').select('*').eq('id',user.id).maybeSingle();if(error)throw error;
 if(!profile){await new Promise(r=>setTimeout(r,500));({data:profile,error}=await sb.from('profiles').select('*').eq('id',user.id).maybeSingle());if(error)throw error;}
 if(profile){state.profile={name:profile.display_name||profile.username,tag:profile.username,about:profile.about||'',avatar:(profile.display_name||profile.username||'K').slice(0,1),avatarUrl:profile.avatar_url||null,status:profile.status||'オンライン'};onlineProfileCache.set(profile.id,profile);}
 const {data:serverRows,error:serverError}=await sb.from('servers').select('*').order('created_at');if(serverError)throw serverError;
 const {data:myMemberships,error:membershipError}=await sb.from('server_members').select('server_id').eq('user_id',user.id);if(membershipError)throw membershipError;const memberSet=new Set((myMemberships||[]).map(x=>x.server_id));const visibleServers=(serverRows||[]).filter(x=>x.owner_id===user.id||memberSet.has(x.id));
 const hydrated=[];
 for(const server of visibleServers){
  const [{data:catRows,error:catErr},{data:channelRows,error:channelErr},{data:roleRows,error:roleErr}]=await Promise.all([
   sb.from('categories').select('*').eq('server_id',server.id).order('position'),
   sb.from('channels').select('*').eq('server_id',server.id).order('position'),
   sb.from('roles').select('*').eq('server_id',server.id).order('position')
  ]);if(catErr)throw catErr;if(channelErr)throw channelErr;if(roleErr)throw roleErr;
  const channelModels=[];
  for(const channel of (channelRows||[])){
   const {data:messageRows,error:messageError}=await sb.from('messages').select('*').eq('channel_id',channel.id).order('created_at',{ascending:true}).limit(100);if(messageError)throw messageError;
   const authors=await getOnlineProfiles((messageRows||[]).map(m=>m.author_id));const authorMap=new Map(authors.map(p=>[p.id,p]));
   channelModels.push({id:channel.id,name:channel.name,type:channel.channel_type==='activity'?'game':channel.channel_type,messages:(messageRows||[]).map(m=>toChatMessage(m,authorMap.get(m.author_id)))});
  }
  hydrated.push({id:server.id,name:server.name,icon:server.icon||'✦',icon_url:server.icon_url||null,join_code:server.join_code,visibility:server.visibility||'private',tags:server.tags||[],description:server.description||'',categories:(catRows||[]).map(cat=>({id:cat.id,name:cat.name,channels:channelModels.filter(c=>(channelRows||[]).find(x=>x.id===c.id)?.category_id===cat.id)})),roles:(roleRows||[]).map(r=>({id:r.id,name:r.name,from:r.color_from,to:r.color_to}))});
 }
 state.servers=hydrated;if(!hydrated.some(s=>s.id===state.serverId)){state.serverId=hydrated[0]?.id||null;state.channelId=hydrated[0]?.categories[0]?.channels[0]?.id||null;}else{const selectedServer=hydrated.find(s=>s.id===state.serverId);const allSelectedChannels=selectedServer?.categories.flatMap(g=>g.channels)||[];if(!allSelectedChannels.some(c=>c.id===state.channelId))state.channelId=allSelectedChannels[0]?.id||null;}
 const {data:friendRows,error:friendError}=await sb.from('friendships').select('*').or(`user_id.eq.${user.id},friend_id.eq.${user.id}`);if(friendError)throw friendError;
 const accepted=(friendRows||[]).filter(f=>f.status==='accepted');const friendIds=accepted.map(f=>f.user_id===user.id?f.friend_id:f.user_id);const friendProfiles=await getOnlineProfiles(friendIds);
 state.friends=friendProfiles.map(p=>({id:p.id,name:p.display_name||p.username,tag:p.username,avatar:(p.display_name||p.username||'?').slice(0,1),status:p.status||'オンライン'}));
 const incomingRows=(friendRows||[]).filter(f=>f.status==='pending'&&f.friend_id===user.id);const incomingProfiles=await getOnlineProfiles(incomingRows.map(f=>f.user_id));state.friendRequests=incomingProfiles.map(p=>({id:p.id,name:p.display_name||p.username,tag:p.username,avatar:(p.display_name||p.username||'?').slice(0,1)}));
 const {data:dmMemberRows,error:dmMemErr}=await sb.from('dm_members').select('conversation_id').eq('user_id',user.id);if(dmMemErr)throw dmMemErr;
 const dmIds=[...new Set((dmMemberRows||[]).map(x=>x.conversation_id))];state.dms=[];
 if(dmIds.length){const {data:convs,error:convErr}=await sb.from('dm_conversations').select('*').in('id',dmIds);if(convErr)throw convErr;
  for(const conv of (convs||[])){const {data:members,error:membersErr}=await sb.from('dm_members').select('user_id').eq('conversation_id',conv.id);if(membersErr)throw membersErr;const other=(members||[]).find(x=>x.user_id!==user.id)?.user_id;const otherProfile=other?(await getOnlineProfiles([other]))[0]:null;const {data:dmRows,error:dmErr}=await sb.from('dm_messages').select('*').eq('conversation_id',conv.id).order('created_at').limit(100);if(dmErr)throw dmErr;const authors=await getOnlineProfiles((dmRows||[]).map(m=>m.author_id));const authorMap=new Map(authors.map(p=>[p.id,p]));state.dms.push({id:conv.id,friend:otherProfile?.display_name||otherProfile?.username||'DM',friendUserId:other,messages:(dmRows||[]).map(m=>toChatMessage(m,authorMap.get(m.author_id)))});}
 }
 const {data:myEmojis,error:emojiErr}=await sb.from('custom_emojis').select('id,name,image_path').eq('owner_id',user.id);if(!emojiErr&&myEmojis?.length)state.customEmoji=[...(state.customEmoji||[]),...myEmojis.map(x=>x.image_path||x.name)].filter((x,i,a)=>a.indexOf(x)===i);const memberServerIds=hydrated.map(x=>x.id);if(memberServerIds.length){const {data:stickers,error:stickerErr}=await sb.from('server_stickers').select('id,name,image_path,mime_type').in('server_id',memberServerIds);if(!stickerErr&&stickers?.length)state.customEmoji=[...(state.customEmoji||[]),...stickers.map(x=>({token:':'+x.name+':',url:x.image_path,type:x.mime_type}))];}
 state.space=state.servers.length?(state.space==='server'?'server':'home'):'home';if(state.dmId&&!state.dms.some(d=>d.id===state.dmId))state.dmId=null;
 $('#connectionLabel').textContent='オンライン・ログイン中';$('#connectionDot').style.background='#52d6a0';render();
}
async function subscribeKatucordRealtime(){
 if(!sb||!onlineUser)return;let key='',table='',filter='',targetId='';
 if(state.dmId&&state.dms.some(d=>d.id===state.dmId)){key='dm:'+state.dmId;table='dm_messages';filter=`conversation_id=eq.${state.dmId}`;targetId=state.dmId;}
 else if(state.space==='server'&&currentChannel()?.type==='text'){key='channel:'+state.channelId;table='messages';filter=`channel_id=eq.${state.channelId}`;targetId=state.channelId;}
 if(key===activeRealtimeKey)return;if(activeRealtimeSub){await sb.removeChannel(activeRealtimeSub);activeRealtimeSub=null;}activeRealtimeKey=key;if(!key)return;
 activeRealtimeSub=sb.channel('katucord-'+key).on('postgres_changes',{event:'INSERT',schema:'public',table,filter},async payload=>{
  try{const row=payload.new;const profiles=await getOnlineProfiles([row.author_id]);const msg=toChatMessage(row,profiles[0]);const target=table==='messages'?state.servers.flatMap(s=>s.categories.flatMap(g=>g.channels)).find(c=>c.id===targetId):state.dms.find(d=>d.id===targetId);if(!target)return;target.messages=target.messages||[];if(!target.messages.some(m=>m.id===msg.id)){target.messages.push(msg);renderMain();$('#stage').scrollTop=$('#stage').scrollHeight;}}
  catch(e){console.warn('Realtime message render failed',e)}
 }).subscribe();
}
const originalKatucordRenderSide=renderSide;renderSide=function(){originalKatucordRenderSide();if(onlineUser&&state.friendRequests?.length&&['home','friends'].includes(state.space)){const root=$('#sideContent');root.insertAdjacentHTML('beforeend',`<div class="side-section">フレンド申請</div>${state.friendRequests.map(f=>`<div class="friendrow">${avatarHTML(f.avatar)}<div style="flex:1;min-width:0">${esc(f.name)}<small>@${esc(f.tag)}</small></div><button class="secondary" style="padding:5px 8px" onclick="acceptKatucordFriend('${f.id}')">承認</button></div>`).join('')}`);}};
async function acceptKatucordFriend(id){try{const {error}=await sb.from('friendships').update({status:'accepted'}).eq('user_id',id).eq('friend_id',onlineUser.id);if(error)throw error;await refreshKatucordOnline();toast('フレンドになりました！');}catch(e){onlineError(e)}}
async function shareYoutube(){const url=$('#ytUrl').value.trim();let id='';try{const u=new URL(url);if(u.hostname.includes('youtu.be'))id=u.pathname.slice(1);else id=u.searchParams.get('v')||u.pathname.split('/').filter(Boolean).at(-1)}catch{}if(!/^[\w-]{11}$/.test(id)){toast('有効なYouTube URLを入力してください');return}const channel=currentChannel();if(!channel||channel.type!=='text'){toast('テキストチャンネルを開いてから共有してください');return}closeModal();$('#composer').value='▶ YouTube共有: https://www.youtube.com/watch?v='+id;await sendMessage();const wrap=document.createElement('div');wrap.className='welcome';wrap.innerHTML=`<div class="eyebrow">WATCH TOGETHER · PREVIEW</div><h1>動画を共有しました</h1><iframe width="100%" height="315" src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube video" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen style="border-radius:10px;margin-top:12px"></iframe><p style="margin-top:8px">※共有メッセージは同期されます。再生位置の同期はまだ未接続です。</p>`;$('#stage').prepend(wrap)}
async function createServer(){
 const name=$('#serverName').value.trim();if(!name){toast('サーバー名を入力してね');return;}
 if(!onlineUser){const s={id:uid(),name,icon:$('#serverIcon').value||'✦',categories:[{id:uid(),name:'GENERAL',channels:[{id:uid(),name:'welcome',type:'text',messages:[]},{id:uid(),name:'voice',type:'voice',messages:[]}]}]};state.servers.push(s);state.serverId=s.id;state.channelId=s.categories[0].channels[0].id;state.space='server';closeModal();render();toast('ローカルサーバーを作成しました');return;}
 try{const {data:s,error}=await sb.from('servers').insert({owner_id:onlineUser.id,name,icon:$('#serverIcon').value||'✦'}).select().single();if(error)throw error;const {data:cat,error:ce}=await sb.from('categories').insert({server_id:s.id,name:'GENERAL',position:0}).select().single();if(ce)throw ce;const {error:ch}=await sb.from('channels').insert([{server_id:s.id,category_id:cat.id,name:'welcome',channel_type:'text',position:0},{server_id:s.id,category_id:cat.id,name:'voice',channel_type:'voice',position:1}]);if(ch)throw ch;state.serverId=s.id;state.channelId=null;state.space='server';state.dmId=null;closeModal();await refreshKatucordOnline();toast('サーバーをオンライン作成しました');}catch(e){onlineError(e)}
}
async function createCategory(){const name=$('#categoryName').value.trim();if(!name){toast('グループ名を入力してね');return;}if(!onlineUser){currentServer().categories.push({id:uid(),name:name.toUpperCase(),channels:[]});closeModal();render();toast('チャンネルグループを作成しました');return;}try{const {error}=await sb.from('categories').insert({server_id:currentServer().id,name:name.toUpperCase(),position:currentServer().categories.length});if(error)throw error;closeModal();await refreshKatucordOnline();toast('オンラインでチャンネルグループを作成しました');}catch(e){onlineError(e)}}
async function createChannel(groupId){const name=$('#channelName').value.trim().toLowerCase().replace(/\s+/g,'-');if(!name){toast('チャンネル名を入力してね');return;}const type=$('#channelType').value;if(!onlineUser){const g=currentServer().categories.find(x=>x.id===groupId);g.channels.push({id:uid(),name,type,messages:[]});state.channelId=g.channels.at(-1).id;closeModal();render();toast('チャンネルを追加しました');return;}try{const {error}=await sb.from('channels').insert({server_id:currentServer().id,category_id:groupId,name,channel_type:type==='game'?'activity':type,position:currentServer().categories.find(x=>x.id===groupId).channels.length});if(error)throw error;closeModal();await refreshKatucordOnline();toast('オンラインでチャンネルを作成しました');}catch(e){onlineError(e)}}
async function saveProfile(){const display_name=$('#profileName').value.trim()||'Katucord User';const username=$('#profileTag').value.trim().toLowerCase().replace(/[^a-z0-9_]/g,'').slice(0,24)||('user_'+onlineUser?.id?.slice(0,8));const about=$('#profileAbout').value;const status=$('#profileStatus').value;if(onlineUser){try{const {error}=await sb.from('profiles').update({display_name,username,about,status}).eq('id',onlineUser.id);if(error)throw error;onlineProfileCache.clear();}catch(e){onlineError(e);return;}}state.profile={...state.profile,name:display_name,tag:username,about,status,avatar:($('#profileAvatar').value||display_name[0]).slice(0,1)};closeModal();render();toast('プロフィールを更新しました')}
async function addFriend(){const username=$('#friendName').value.trim().replace(/^@/,'').toLowerCase();if(!username){toast('ユーザー名を入力してね');return;}if(!onlineUser){toast('フレンド追加にはログインしてください');return;}try{const {data:target,error:findErr}=await sb.from('profiles').select('id,username,display_name').eq('username',username).maybeSingle();if(findErr)throw findErr;if(!target)throw new Error('そのユーザー名は見つかりません');if(target.id===onlineUser.id)throw new Error('自分自身は追加できません');const {data:existing,error:exErr}=await sb.from('friendships').select('*').or(`and(user_id.eq.${onlineUser.id},friend_id.eq.${target.id}),and(user_id.eq.${target.id},friend_id.eq.${onlineUser.id})`);if(exErr)throw exErr;const reverse=(existing||[]).find(f=>f.user_id===target.id&&f.friend_id===onlineUser.id&&f.status==='pending');if(reverse){const {error}=await sb.from('friendships').update({status:'accepted'}).eq('user_id',target.id).eq('friend_id',onlineUser.id);if(error)throw error;toast('フレンドリクエストを承認しました');}else if(!(existing||[]).some(f=>f.status==='accepted'||f.status==='pending')){const {error}=await sb.from('friendships').insert({user_id:onlineUser.id,friend_id:target.id,status:'pending'});if(error)throw error;toast(target.display_name+' にフレンド申請を送信しました');}else toast('既に申請済み、またはフレンドです');closeModal();await refreshKatucordOnline();}catch(e){onlineError(e)}}
async function openDM(friendId){const f=state.friends.find(x=>x.id===friendId);if(!f)return;if(!onlineUser){toast('オンラインDMにはログインしてください');return;}try{let d=state.dms.find(x=>x.friendUserId===f.id);if(!d){const {data:conv,error:convErr}=await sb.from('dm_conversations').insert({created_by:onlineUser.id}).select().single();if(convErr)throw convErr;const {error:memErr}=await sb.from('dm_members').insert([{conversation_id:conv.id,user_id:onlineUser.id},{conversation_id:conv.id,user_id:f.id}]);if(memErr){await sb.from('dm_conversations').delete().eq('id',conv.id);throw memErr;}d={id:conv.id,friend:f.name,friendUserId:f.id,messages:[]};state.dms.push(d);}state.dmId=d.id;state.space='friends';render();}catch(e){onlineError(e)}}
async function sendMessage(){const t=$('#composer').value.trim();if(!t)return;const target=state.dmId?state.dms.find(x=>x.id===state.dmId):currentChannel();if(!target){toast('送信先がありません');return;}if(!onlineUser){if(!target.messages)target.messages=[];target.messages.push({id:uid(),user:state.profile.name,avatar:state.profile.avatar,role:'',time:now(),text:t,reactions:[]});$('#composer').value='';$('#composer').style.height='26px';renderMain();save();return;}try{const table=state.dmId?'dm_messages':'messages';const payload=state.dmId?{conversation_id:target.id,author_id:onlineUser.id,content:t}:{channel_id:target.id,author_id:onlineUser.id,content:t};const {data,error}=await sb.from(table).insert(payload).select().single();if(error)throw error;const msg=toChatMessage(data,state.profile?{display_name:state.profile.name,username:state.profile.tag}:null);if(!target.messages.some(m=>m.id===data.id))target.messages.push(msg);$('#composer').value='';$('#composer').style.height='26px';renderMain();$('#stage').scrollTop=$('#stage').scrollHeight;save();}catch(e){onlineError(e)}}
async function createRole(){const name=$('#roleName').value.trim();if(!name){toast('ロール名を入力してね');return;}if(!onlineUser){const r={id:uid(),name,from:$('#roleFrom').value,to:$('#roleTo').value};currentServer().roles=currentServer().roles||[];currentServer().roles.push(r);closeModal();toast('グラデーションロールを作成しました');return;}try{const {error}=await sb.from('roles').insert({server_id:currentServer().id,name,color_from:$('#roleFrom').value,color_to:$('#roleTo').value,position:currentServer().roles?.length||0});if(error)throw error;closeModal();await refreshKatucordOnline();toast('グラデーションロールを作成しました');}catch(e){onlineError(e)}}
// Realtime auth bootstrap. Each signed-in browser loads its own private server/DM data.
async function autoConnectKatucord(){const cfg=window.KATUCORD_CONFIG;if(!cfg?.url||!cfg?.publishableKey)return;try{await loadSupabase();sb=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:katucordAuthStorage,experimental:{passkey:true}}});const {data,error}=await sb.auth.getSession();if(error)throw error;localStorage.setItem('katucord_sb_url',cfg.url);localStorage.setItem('katucord_sb_key',cfg.publishableKey);onlineUser=data.session?.user||null;$('#connectionLabel').textContent=onlineUser?'オンライン・ログイン中':'オンライン基盤接続済み';$('#connectionDot').style.background='#52d6a0';sb.auth.onAuthStateChange((_event,session)=>{onlineUser=session?.user||null;$('#connectionLabel').textContent=onlineUser?'オンライン・ログイン中':'オンライン基盤接続済み';$('#connectionDot').style.background='#52d6a0';if(onlineUser)refreshKatucordOnline().catch(onlineError);else{activeRealtimeKey='';if(activeRealtimeSub)sb.removeChannel(activeRealtimeSub);activeRealtimeSub=null;state.servers=[];state.friends=[];state.dms=[];state.dmId=null;state.space='home';render();}});if(onlineUser){await refreshKatucordOnline();hideAuthGate();}}catch(e){$('#connectionLabel').textContent='オンライン接続エラー';$('#connectionDot').style.background='#ff6f88';console.error('Katucord Supabase connection failed',e);}}

var katucordAuthStorage={getItem(key){return localStorage.getItem('katucord_trust_choice')!=='no'?localStorage.getItem(key):sessionStorage.getItem(key)},setItem(key,value){if(localStorage.getItem('katucord_trust_choice')!=='no'){localStorage.setItem(key,value);sessionStorage.removeItem(key)}else{sessionStorage.setItem(key,value);localStorage.removeItem(key)}},removeItem(key){localStorage.removeItem(key);sessionStorage.removeItem(key)}};
applyAppearance(localStorage.getItem('katucord_theme')||'midnight',localStorage.getItem('katucord_font')||'system');
autoConnectKatucord();
render();
const KATU_THEMES=[['midnight','Midnight','深いネイビー'],['aurora','Aurora','青緑と紫'],['ocean','Ocean','ブルー'],['sakura','Sakura','ピンク'],['lavender','Lavender','ラベンダー'],['forest','Forest','グリーン'],['sunset','Sunset','オレンジ'],['mono','Monochrome','モノクロ'],['cyber','Cyber','ネオン'],['light','Light','ライト']];
const KATU_FONTS=[['system','System'],['noto','Noto Sans JP'],['rounded','丸ゴシック'],['serif','Serif'],['mono','Monospace'],['gothic','Gothic'],['pixel','Pixel'],['comic','Comic'],['modern','Modern'],['elegant','Elegant']];
function applyAppearance(theme,font){document.body.dataset.theme=theme;document.body.dataset.font=font;localStorage.setItem('katucord_theme',theme);localStorage.setItem('katucord_font',font)}
function appearanceSettingsHTML(){
 const theme=localStorage.getItem('katucord_theme')||'midnight';
 const font=localStorage.getItem('katucord_font')||'system';
 const themeButtons=KATU_THEMES.map(x=>`<button class="theme-choice ${x[0]===theme?'selected':''}" onclick="applyAppearance('${x[0]}','${font}');settingsTab('appearance',document.querySelectorAll('.tabs button')[2])"><b>${x[1]}</b><small>${x[2]}</small></button>`).join('');
 const fontOptions=KATU_FONTS.map(x=>`<option value="${x[0]}" ${x[0]===font?'selected':''}>${x[1]}</option>`).join('');
 return `<div class="field"><label>UIテーマ（10種類）</label><div class="theme-grid">${themeButtons}</div></div><div class="field"><label>フォント</label><select onchange="applyAppearance('${theme}',this.value)">${fontOptions}</select></div><p class="hint">選択したテーマとフォントはこの端末に保存されます。</p>`;
}
function showGateStart(){$('#gateStart').classList.remove('hidden');$('#accountChooser').classList.add('hidden')}
function showAccountChooser(){const users=JSON.parse(localStorage.getItem('katucord_recent_accounts')||'[]');$('#recentAccounts').innerHTML=users.length?users.map(u=>'<button class="account-choice" onclick="chooseRecentAccount(\''+u+'\')"><span class="account-avatar">'+u.slice(0,1).toUpperCase()+'</span><span><b>'+u+'</b><small>@'+u+'</small></span></button>').join(''):'<p class="hint">この端末に保存されたアカウントはありません。</p>';$('#gateStart').classList.add('hidden');$('#accountChooser').classList.remove('hidden')}
function chooseRecentAccount(u){openModal('settings');settingsTab('account',$$('.tabs button')[1]);setTimeout(()=>{if($('#authUsername'))$('#authUsername').value=u},0)}
function hideAuthGate(){$('#authGate')?.classList.add('hidden')}
function searchGif(){const q=$('#gifQuery').value.trim();if(!q){toast('検索ワードを入力してください');return;}window.open('https://giphy.com/search/'+encodeURIComponent(q),'_blank','noopener');closeModal()}
async function copyServerCode(){const code=$('#serverJoinCode')?.value;if(!code)return;await navigator.clipboard.writeText(code);toast('サーバーコードをコピーしました')}
async function joinServerByCode(){try{if(!onlineUser)throw Error('ログインしてください');const code=$('#joinServerCode').value.trim();if(!code)throw Error('コードを入力してください');const {data,error}=await sb.rpc('katucord_join_server_by_code',{p_code:code});if(error)throw error;state.serverId=data;state.space='server';state.dmId=null;closeModal();await refreshKatucordOnline();toast('サーバーに参加しました')}catch(e){onlineError(e)}}
async function searchPublicServers(){const q=$('#discoverQuery')?.value.trim().toLowerCase()||'';if(!onlineUser)return;try{let query=sb.from('servers').select('id,name,icon,icon_url,tags,description').eq('visibility','public').limit(50);if(q){const tagQ=q.replace(/[^a-z0-9_-]/g,'');query=query.or('name.ilike.%'+q+'%,description.ilike.%'+q+'%'+(tagQ?',tags.cs.{'+tagQ+'}':''));}const {data,error}=await query;if(error)throw error;const rows=(data||[]).filter(x=>!q||(x.name||'').toLowerCase().includes(q)||(x.tags||[]).some(t=>t.includes(q))||(x.description||'').toLowerCase().includes(q));$('#discoverResults').innerHTML=rows.length?rows.map(x=>'<div class="discover-row"><div class="discover-icon">'+(x.icon_url?'<img src="'+esc(x.icon_url)+'">':esc(x.icon||'✦'))+'</div><div class="discover-info"><b>'+esc(x.name)+'</b><small>'+esc((x.tags||[]).map(t=>'#'+t).join(' '))+'</small></div><button class="secondary" onclick="joinPublicServer(\''+x.id+'\')">参加</button></div>').join(''):'公開サーバーが見つかりません。';}catch(e){onlineError(e)}}
async function joinPublicServer(id){try{const {data,error}=await sb.rpc('katucord_join_public_server',{target_server:id});if(error)throw error;state.serverId=data;state.space='server';closeModal();await refreshKatucordOnline();toast('公開サーバーに参加しました')}catch(e){onlineError(e)}}
async function uploadKatucordAsset(file,folder){if(!onlineUser)throw Error('アップロードにはログインが必要です');if(!file)return null;if(file.size>25*1024*1024)throw Error('ファイルは25MB以下にしてください');const path=onlineUser.id+'/'+folder+'/'+Date.now()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const {error}=await sb.storage.from('katucord-assets').upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;return sb.storage.from('katucord-assets').getPublicUrl(path).data.publicUrl}
async function createServer(){const name=$('#serverName').value.trim();if(!name){toast('サーバー名を入力してね');return;}if(!onlineUser){toast('サーバー作成にはログインしてください');return;}try{const uploaded=await uploadKatucordAsset($('#serverIconFile')?.files?.[0],'server-icons');const iconUrl=uploaded||$('#serverIconUrl').value.trim()||null;const visibility=$('#serverVisibility').value;const tags=$('#serverTags').value.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean).slice(0,10);const {data:server,error}=await sb.from('servers').insert({owner_id:onlineUser.id,name,icon:'✦',icon_url:iconUrl,visibility,tags}).select().single();if(error)throw error;const {error:memberInsertError}=await sb.from('server_members').insert({server_id:server.id,user_id:onlineUser.id});if(memberInsertError)throw memberInsertError;const {data:cat,error:ce}=await sb.from('categories').insert({server_id:server.id,name:'GENERAL',position:0}).select().single();if(ce)throw ce;const {error:ch}=await sb.from('channels').insert([{server_id:server.id,category_id:cat.id,name:'general',channel_type:'text',position:0},{server_id:server.id,category_id:cat.id,name:'voice',channel_type:'voice',position:1}]);if(ch)throw ch;state.serverId=server.id;state.space='server';closeModal();await refreshKatucordOnline();toast('サーバー作成完了。参加コード: '+server.join_code)}catch(e){onlineError(e)}}
async function saveProfile(){if(!onlineUser)throw Error('ログインしてください');try{const display_name=$('#profileName').value.trim()||'Katucord User',username=$('#profileTag').value.trim().toLowerCase(),password=$('#profilePassword').value;let avatarUrl=$('#profileAvatarUrl').value.trim()||null;const file=$('#profileAvatarFile')?.files?.[0];if(file)avatarUrl=await uploadKatucordAsset(file,'avatars');if(username!==state.profile.tag){if(!password)throw Error('ユーザー名変更には現在のパスワードが必要です');const {data,error}=await sb.functions.invoke('katucord-account',{body:{action:'change-username',username,password}});if(error)throw error;if(data?.error)throw Error(data.error)}const {error}=await sb.from('profiles').update({display_name,avatar_url:avatarUrl,about:$('#profileAbout').value,status:$('#profileStatus').value}).eq('id',onlineUser.id);if(error)throw error;onlineProfileCache.clear();closeModal();await refreshKatucordOnline();toast('プロフィールを更新しました')}catch(e){onlineError(e)}}
async function authAction(action){
 try{
  if(!sb){
   const cfg=window.KATUCORD_CONFIG;
   if(!cfg?.url||!cfg?.publishableKey)throw Error('オンライン接続を確認できません。再読み込みしてください。');
   await loadSupabase();
   sb=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:katucordAuthStorage,experimental:{passkey:true}}});
  }
  if(action==='logout'){
   await sb.auth.signOut();
   localStorage.removeItem('katucord_trusted_device');
   localStorage.removeItem('katucord_trust_choice');
   onlineUser=null;
   location.reload();
   return;
  }
  const username=($('#authUsername')?.value||'').trim().toLowerCase();
  const password=$('#authPassword')?.value||'';
  if(!/^[a-z0-9_]{3,24}$/.test(username))throw Error('ユーザー名は英小文字・数字・_の3〜24文字で入力してください。');
  if(password.length<8||password.length>72)throw Error('パスワードは8〜72文字にしてください。');
  const trusted=$('#trustDevice')?.checked!==false;
  localStorage.setItem('katucord_trust_choice',trusted?'yes':'no');
  if(action==='signup'){
   const {data,error}=await sb.functions.invoke('katucord-account',{body:{action:'register',username,password,displayName:username}});
   if(error)throw error;
   if(data?.error)throw Error(data.error);
  }
  const {data,error}=await sb.functions.invoke('katucord-account',{body:{action:'login',username,password}});
  if(error)throw error;
  if(data?.error)throw Error(data.error);
  if(!data?.session?.access_token||!data?.session?.refresh_token)throw Error('ログインセッションを作成できませんでした。');
  if(trusted)localStorage.setItem('katucord_trusted_device',crypto.randomUUID());
  else localStorage.removeItem('katucord_trusted_device');
  const {error:setError}=await sb.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  if(setError)throw setError;
  const recent=JSON.parse(localStorage.getItem('katucord_recent_accounts')||'[]').filter(x=>x!==username);
  recent.unshift(username);
  localStorage.setItem('katucord_recent_accounts',JSON.stringify(recent.slice(0,8)));
  await refreshKatucordOnline();
  hideAuthGate();
  toast(action==='signup'?'アカウントを作成しました！':'ログインしました！');
 }catch(e){
  console.error('Katucord auth error',e);
  toast(e?.message||'認証に失敗しました。');
 }
}
async function uploadAndSend(){try{if(!onlineUser)throw Error('ログインしてください');const file=$('#fileInput')?.files?.[0];if(!file)throw Error('ファイルを選択してください');const url=await uploadKatucordAsset(file,'messages');const target=state.dmId?state.dms.find(x=>x.id===state.dmId):currentChannel();if(!target)throw Error('送信先がありません');const table=state.dmId?'dm_messages':'messages';const payload=state.dmId?{conversation_id:target.id,author_id:onlineUser.id,content:'',attachments:[{url,type:file.type,name:file.name}]}:{channel_id:target.id,author_id:onlineUser.id,content:'',attachments:[{url,type:file.type,name:file.name}]};const {data,error}=await sb.from(table).insert(payload).select().single();if(error)throw error;target.messages.push(toChatMessage(data,state.profile));closeModal();renderMain();toast('メディアを送信しました')}catch(e){onlineError(e)}}

async function createRole(){const name=$('#roleName').value.trim();if(!name){toast('ロール名を入力してね');return;}if(!onlineUser)throw Error('オンラインでログインしてください');try{const permissions=Object.fromEntries($$('.role-permission:checked').map(x=>[x.value,true]));const {error}=await sb.from('roles').insert({server_id:currentServer().id,name,color_from:$('#roleFrom').value,color_to:$('#roleTo').value,permissions,position:currentServer().roles?.length||0});if(error)throw error;closeModal();await refreshKatucordOnline();toast('権限付きロールを作成しました')}catch(e){onlineError(e)}}
async function createGameRoom(type){try{if(!onlineUser)throw Error('ゲームルームにはログインしてください');const {data:room,error}=await sb.from('game_rooms').insert({host_id:onlineUser.id,game_type:type,title:type==='gartic-phone'?'Gartic Phone Room':'Katucord Game',state:{round:1,phase:'lobby'},is_public:false,max_players:16}).select().single();if(error)throw error;const {error:memberError}=await sb.from('game_room_members').insert({room_id:room.id,user_id:onlineUser.id});if(memberError)throw memberError;await navigator.clipboard?.writeText(room.join_code);toast('ゲームルームを作成しました。コード: '+room.join_code)}catch(e){onlineError(e)}}
async function joinGameRoomByCode(){try{if(!onlineUser)throw Error('ログインしてください');const code=$('#gameJoinCode').value.trim();const {data,error}=await sb.rpc('katucord_join_game_room_by_code',{p_code:code});if(error)throw error;toast('ゲームルームに参加しました');closeModal()}catch(e){onlineError(e)}}

render=function(){
 renderRail();renderSide();renderMain();
 const grid=$('#emojiGrid');
 if(grid){
  grid.innerHTML=emojis.concat(state.customEmoji||[]).map(e=>{
   if(typeof e==='string')return '<button type="button" data-emoji="'+esc(e)+'">'+esc(e)+'</button>';
   return '<button type="button" title="'+esc(e.token)+'" data-emoji="'+esc(e.token)+'"><img src="'+esc(e.url)+'" alt="" style="width:24px;height:24px;object-fit:contain"></button>';
  }).join('');
  grid.querySelectorAll('[data-emoji]').forEach(button=>button.addEventListener('click',()=>insertEmoji(button.dataset.emoji)));
 }
 if(onlineUser)subscribeKatucordRealtime().catch(e=>console.warn(e));
 save();$('#userName').textContent=state.profile.name;$('#userTag').textContent='@'+state.profile.tag+' · '+state.profile.status;
 if(state.profile.avatarUrl){$('#userAvatar').innerHTML='<img src="'+esc(state.profile.avatarUrl)+'" alt="">';$('#topAvatar').innerHTML='<img src="'+esc(state.profile.avatarUrl)+'" alt="">';}
 else{$('#userAvatar').textContent=state.profile.avatar;$('#topAvatar').textContent=state.profile.avatar;}
}
async function uploadAndSend(){try{if(!onlineUser)throw Error('アップロードにはログインしてください');const file=$('#fileInput')?.files?.[0];if(!file)throw Error('ファイルを選択してください');const url=await uploadKatucordAsset(file,'messages');const target=state.dmId?state.dms.find(x=>x.id===state.dmId):currentChannel();if(!target)throw Error('送信先がありません');const table=state.dmId?'dm_messages':'messages';const payload=state.dmId?{conversation_id:target.id,author_id:onlineUser.id,content:'',attachments:[{url,type:file.type,name:file.name}]}:{channel_id:target.id,author_id:onlineUser.id,content:'',attachments:[{url,type:file.type,name:file.name}]};const {data,error}=await sb.from(table).insert(payload).select().single();if(error)throw error;target.messages.push(toChatMessage(data,state.profile));closeModal();renderMain();toast('メディアを送信しました')}catch(e){onlineError(e)}}
async function createEmoji(){try{const name=$('#emojiName').value.trim().toLowerCase().replace(/[^a-z0-9_]/g,'_'),value=$('#emojiValue').value.trim(),file=$('#emojiFile')?.files?.[0];if(!name||(!value&&!file))throw Error('名前と絵文字または画像を指定してください');if(!onlineUser)throw Error('カスタム絵文字にはログインしてください');let url=null;if(file)url=await uploadKatucordAsset(file,'stickers');if(state.space==='server'&&currentServer()){if(url){const {error}=await sb.from('server_stickers').insert({server_id:currentServer().id,owner_id:onlineUser.id,name,image_path:url,mime_type:file.type});if(error)throw error;}else{const {error}=await sb.from('custom_emojis').insert({owner_id:onlineUser.id,server_id:currentServer().id,name,image_path:value});if(error)throw error;}}state.customEmoji=state.customEmoji||[];state.customEmoji.push(value||':'+name+':');closeModal();render();toast('カスタム絵文字/スタンプを登録しました')}catch(e){onlineError(e)}}
function renderChatText(value){let out=esc(value||'');(state.customEmoji||[]).filter(x=>x&&typeof x==='object').forEach(x=>{out=out.split(x.token).join('<img src="'+esc(x.url)+'" alt="'+esc(x.token)+'" style="width:28px;height:28px;object-fit:contain;vertical-align:middle">')});return out}

window.katucordGateMode='login';
function setGateMode(mode){
 window.katucordGateMode=mode==='signup'?'signup':'login';
 const login=$('#gateLoginTab'),signup=$('#gateSignupTab'),passkey=$('#gatePasskeyButton'),submit=$('#gateAuthSubmit'),password=$('#authPassword');
 login?.classList.toggle('active',window.katucordGateMode==='login');
 signup?.classList.toggle('active',window.katucordGateMode==='signup');
 if(submit)submit.textContent=window.katucordGateMode==='signup'?'アカウントを作成':'ログイン';
 if(password)password.autocomplete=window.katucordGateMode==='signup'?'new-password':'current-password';
 if(passkey)passkey.style.display=window.katucordGateMode==='signup'?'none':'flex';
 const note=$('#gateAuthNote');
 if(note)note.textContent=window.katucordGateMode==='signup'?'メールアドレス不要。ユーザー名とパスワードだけで登録できます。':'ユーザー名とパスワードでログインできます。登録済みならパスキーでもログインできます。';
}
async function signInWithKatucordPasskey(){
 try{
  if(!window.PublicKeyCredential)throw Error('このブラウザはパスキーに対応していません。');
  if(!sb){
   const cfg=window.KATUCORD_CONFIG;
   if(!cfg?.url||!cfg?.publishableKey)throw Error('オンライン接続を確認できません。');
   await loadSupabase();
   sb=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:katucordAuthStorage,experimental:{passkey:true}}});
  }
  const trusted=$('#trustDevice')?.checked!==false;
  localStorage.setItem('katucord_trust_choice',trusted?'yes':'no');
  const {data,error}=await sb.auth.signInWithPasskey();
  if(error)throw error;
  if(trusted)localStorage.setItem('katucord_trusted_device',crypto.randomUUID());
  await refreshKatucordOnline();
  hideAuthGate();
  toast('パスキーでログインしました！');
 }catch(e){console.error('Katucord passkey sign-in failed',e);toast(e?.message||'パスキーでログインできませんでした。');}
}
async function registerKatucordPasskey(){
 try{
  if(!onlineUser||!sb)throw Error('先にログインしてください。');
  if(!window.PublicKeyCredential)throw Error('このブラウザはパスキーに対応していません。');
  const {data,error}=await sb.auth.registerPasskey();
  if(error)throw error;
  toast('パスキーを登録しました！この端末から次回はパスキーでログインできます。');
  settingsTab('account',$('.tabs button')[1]);
 }catch(e){console.error('Katucord passkey registration failed',e);toast(e?.message||'パスキーを登録できませんでした。');}
}
async function addKatucordEmail(){
 try{
  if(!onlineUser||!sb)throw Error('先にログインしてください。');
  const email=$('#accountEmailInput')?.value.trim().toLowerCase();
  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('有効なメールアドレスを入力してください。');
  if(email.endsWith('.invalid'))throw Error('普段使用しているメールアドレスを入力してください。');
  const {error}=await sb.auth.updateUser({email});
  if(error)throw error;
  toast('確認メールを送信しました。メール内のリンクから追加を完了してください。');
 }catch(e){console.error('Katucord email link failed',e);toast(e?.message||'メールアドレスを追加できませんでした。');}
}
settingsTab=function(t,btn){
 $('.tabs button').forEach(b=>b.classList.remove('active'));
 btn?.classList.add('active');
 const p=$('#settingsPane');
 if(!p)return;
 if(t==='appearance'){p.innerHTML=appearanceSettingsHTML();return;}
 if(t==='account'){
  if(onlineUser){
   const email=onlineUser.email&&!onlineUser.email.endsWith('@users.katucord.invalid')?onlineUser.email:'';
   p.innerHTML=`<div class="profile-preview"><div class="avatar">${esc((state.profile?.name||'K').slice(0,1))}</div><div><b>${esc(state.profile?.name||'Katucord User')}</b><small style="display:block;color:#8e99b6">@${esc(state.profile?.tag||'')}</small></div></div>
    <div class="account-security-block"><b>パスキー</b><p class="hint">Windows Hello、指紋認証、顔認証、スマートフォン、パスワードマネージャーなどでログインできます。</p><button class="primary" onclick="registerKatucordPasskey()">このアカウントにパスキーを登録</button></div>
    <div class="account-security-block"><b>メールアドレス（任意）</b><p class="hint">最初の登録では不要です。後から追加する場合はメール確認が必要です。Supabase設定で「Secure email change」を無効にし、新しいメールアドレスだけを確認する設定にしてください。</p><div class="field"><label>メールアドレス</label><input id="accountEmailInput" type="email" autocomplete="email" placeholder="name@example.com" value="${esc(email)}"></div><button class="secondary" onclick="addKatucordEmail()">確認メールを送信</button></div>
    <div class="modal-actions"><button class="secondary" onclick="authAction('logout')">ログアウト</button></div>`;
  }else{
   p.innerHTML=`<form onsubmit="event.preventDefault();authAction('login')"><div class="field"><label>ユーザー名</label><input id="authUsername" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="your_username"></div><div class="field"><label>パスワード</label><input id="authPassword" name="password" type="password" autocomplete="current-password" required minlength="8" maxlength="72" placeholder="8文字以上"></div><div class="field"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="trustDevice" checked style="width:auto">この端末を信頼する</label></div><div class="modal-actions"><button type="button" class="secondary" onclick="signInWithKatucordPasskey()">パスキーでログイン</button><button type="submit" class="primary">ログイン</button></div></form><p class="hint">新規登録は最初のログイン画面から行えます。メールアドレスは必要ありません。</p>`;
  }
  return;
 }
 p.innerHTML=`<div class="field"><label>Supabase Project URL</label><input id="sbUrl" placeholder="https://xxxx.supabase.co"></div><div class="field"><label>Supabase Publishable Key</label><input id="sbKey" placeholder="sb_publishable_..." autocomplete="off"></div><div class="modal-actions"><button class="primary" onclick="connectBackend()">接続する</button></div>`;
};
setGateMode('login');

/* Katucord interaction, search and performance layer */
let katucordPlayerSearchTimer=null;
let katucordPlayerSearchSeq=0;
let katucordPlayerSearchRows=[];
let katucordPlayerSearchShown=40;
const katucordPlayerCache=new Map();
function focusKatucordSearch(){
 const input=$('#globalSearch');
 if(input){input.focus();input.placeholder='プレイヤー名・ユーザー名を入力…';}
 const panel=$('#globalSearchResults');
 if(panel){panel.classList.remove('hidden');panel.innerHTML='<div class="search-muted">表示名・ユーザー名の一部を入力すると、該当するプレイヤーを検索します。</div>';}
}
function hideKatucordSearch(){const panel=$('#globalSearchResults');if(panel)panel.classList.add('hidden');}
function escapeIlikeValue(value){return String(value).replace(/[\\%_]/g,'\\$&');}
async function fetchAllKatucordPlayers(query){
 if(!onlineUser||!sb)return [];
 const pattern='%'+escapeIlikeValue(query)+'%';
 const fields=['username','display_name'];
 const found=new Map();
 await Promise.all(fields.map(async field=>{
  let offset=0;
  const pageSize=200;
  while(true){
   const {data,error}=await sb.from('profiles')
    .select('id,username,display_name,avatar_url,status,about')
    .neq('id',onlineUser.id)
    .ilike(field,pattern)
    .order('username',{ascending:true})
    .range(offset,offset+pageSize-1);
   if(error)throw error;
   (data||[]).forEach(row=>found.set(row.id,row));
   if(!data||data.length<pageSize)break;
   offset+=pageSize;
  }
 }));
 const q=query.toLocaleLowerCase();
 return [...found.values()]
  .filter(row=>(row.username||'').toLocaleLowerCase().includes(q)||(row.display_name||'').toLocaleLowerCase().includes(q))
  .sort((a,b)=>(a.display_name||a.username||'').localeCompare(b.display_name||b.username||'','ja'));
}
function katucordSearchChannelMatches(query){
 const q=query.toLocaleLowerCase();
 return (state.servers||[]).flatMap(server=>(server.categories||[]).flatMap(group=>(group.channels||[]).filter(channel=>(channel.name||'').toLocaleLowerCase().includes(q)).map(channel=>({server,channel,group}))));
}
function renderKatucordSearchResults(query,channels,players){
 const panel=$('#globalSearchResults');
 if(!panel)return;
 const channelHtml=channels.length?
  '<div class="search-section-title"><span>チャンネル</span><small>'+channels.length+' 件</small></div>'+
  channels.map(item=>'<div class="search-channel-row"><div class="search-player-meta"><b># '+esc(item.channel.name)+'</b><small>'+esc(item.server.name)+' / '+esc(item.group.name)+'</small></div><button type="button" class="secondary" data-search-channel="'+esc(item.channel.id)+'" data-search-server="'+esc(item.server.id)+'">開く</button></div>').join(''):
  '';
 const visible=players.slice(0,katucordPlayerSearchShown);
 const playerHtml=players.length?
  '<div class="search-section-title"><span>プレイヤー</span><small>'+players.length+' 人該当</small></div>'+
  visible.map(person=>{
   const isFriend=(state.friends||[]).some(friend=>friend.id===person.id);
   const avatar=person.avatar_url?'<img src="'+esc(person.avatar_url)+'" alt="" style="width:100%;height:100%;object-fit:cover">':esc((person.display_name||person.username||'?').slice(0,1).toUpperCase());
   return '<div class="search-player-row"><div class="avatar">'+avatar+'</div><div class="search-player-meta"><b>'+esc(person.display_name||person.username)+'</b><small>@'+esc(person.username||'')+' · '+esc(person.status||'ステータス未設定')+'</small></div><button type="button" class="secondary" data-search-profile="'+esc(person.id)+'">プロフィール</button><button type="button" class="primary" data-search-add="'+esc(person.id)+'">'+(isFriend?'DMを開く':'追加')+'</button></div>';
  }).join('')+
  (visible.length<players.length?'<button type="button" class="search-more" data-search-more>さらに表示（'+visible.length+' / '+players.length+' 人）</button>':'<div class="search-muted">該当するプレイヤーをすべて表示しています。</div>'):
  (onlineUser?'<div class="search-muted">該当するプレイヤーはいません。</div>':'<div class="search-muted">プレイヤー検索にはログインが必要です。</div>');
 panel.innerHTML=(channelHtml?channelHtml:'')+playerHtml;
 panel.classList.remove('hidden');
 panel.querySelectorAll('[data-search-channel]').forEach(button=>button.addEventListener('click',()=>{
  const server=state.servers.find(item=>item.id===button.dataset.searchServer);
  if(server){state.serverId=server.id;state.channelId=button.dataset.searchChannel;state.space='server';state.dmId=null;render();}
  hideKatucordSearch();
 }));
 panel.querySelectorAll('[data-search-profile]').forEach(button=>button.addEventListener('click',()=>openKatucordPlayerCard(button.dataset.searchProfile)));
 panel.querySelectorAll('[data-search-add]').forEach(button=>button.addEventListener('click',()=>addKatucordFriendById(button.dataset.searchAdd)));
 panel.querySelector('[data-search-more]')?.addEventListener('click',()=>{katucordPlayerSearchShown+=40;renderKatucordSearchResults(query,channels,players);});
}
async function performKatucordSearch(rawQuery){
 const raw=String(rawQuery||'').trim();
 const playersOnly=raw.startsWith('@');
 const query=(playersOnly?raw.slice(1):raw).trim();
 const panel=$('#globalSearchResults');
 if(!panel)return;
 const seq=++katucordPlayerSearchSeq;
 if(!query){panel.classList.add('hidden');panel.innerHTML='';return;}
 panel.classList.remove('hidden');
 panel.innerHTML='<div class="search-muted">検索中…</div>';
 const channels=playersOnly?[]:katucordSearchChannelMatches(query);
 try{
  let players=[];
  if(onlineUser&&sb)players=await fetchAllKatucordPlayers(query);
  if(seq!==katucordPlayerSearchSeq)return;
  katucordPlayerSearchRows=players;
  katucordPlayerSearchRows.forEach(person=>katucordPlayerCache.set(person.id,person));
  katucordPlayerSearchShown=40;
  renderKatucordSearchResults(query,channels,players);
 }catch(error){
  if(seq!==katucordPlayerSearchSeq)return;
  console.error('Katucord player search failed',error);
  panel.innerHTML='<div class="search-muted">プレイヤー検索に失敗しました。接続を確認して、もう一度検索してください。</div>';
 }
}
function openKatucordPlayerCard(id){
 const person=katucordPlayerCache.get(id);
 if(!person)return;
 const isFriend=(state.friends||[]).some(friend=>friend.id===id);
 const avatar=person.avatar_url?'<img src="'+esc(person.avatar_url)+'" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:20px">':'<div class="avatar" style="width:64px;height:64px;font-size:24px">'+esc((person.display_name||person.username||'?').slice(0,1).toUpperCase())+'</div>';
 const modal=$('#modal');
 modal.innerHTML='<button type="button" class="modal-close" onclick="closeModal()">×</button><h3>プレイヤープロフィール</h3><div class="profile-preview" style="margin-top:15px">'+avatar+'<div style="min-width:0"><b>'+esc(person.display_name||person.username)+'</b><small style="display:block;color:#929bb9;margin-top:4px">@'+esc(person.username||'')+'</small><small style="display:block;color:#8edcb8;margin-top:4px">'+esc(person.status||'ステータス未設定')+'</small></div></div><p class="desc">'+esc(person.about||'自己紹介はまだありません。')+'</p><div class="modal-actions"><button type="button" class="secondary" onclick="closeModal()">閉じる</button><button type="button" class="primary" onclick="addKatucordFriendById(\''+esc(id)+'\')">'+(isFriend?'DMを開く':'フレンド申請')+'</button></div>';
 $('#modalOverlay').classList.add('show');
 modal.querySelectorAll('button:not([type])').forEach(button=>button.type='button');
}
async function addKatucordFriendById(targetId){
 try{
  if(!onlineUser||!sb)throw Error('フレンド申請にはログインが必要です。');
  if(targetId===onlineUser.id)throw Error('自分自身には申請できません。');
  const {data:existing,error:existingError}=await sb.from('friendships').select('*')
   .or('and(user_id.eq.'+onlineUser.id+',friend_id.eq.'+targetId+'),and(user_id.eq.'+targetId+',friend_id.eq.'+onlineUser.id+')');
  if(existingError)throw existingError;
  const relations=existing||[];
  const reverse=relations.find(row=>row.user_id===targetId&&row.friend_id===onlineUser.id&&row.status==='pending');
  if(reverse){
   const {error}=await sb.from('friendships').update({status:'accepted'}).eq('user_id',targetId).eq('friend_id',onlineUser.id);
   if(error)throw error;
   toast('フレンド申請を承認しました。');
  }else if(relations.some(row=>row.status==='accepted')){
   const friend=state.friends.find(row=>row.id===targetId);
   if(friend){closeModal();state.dmId=state.dms.find(dm=>dm.friendUserId===targetId)?.id||null;state.space='friends';render();}
   else toast('すでにフレンドです。');
   return;
  }else if(relations.some(row=>row.status==='pending')){
   toast('フレンド申請はすでに送信済みです。');
   return;
  }else{
   const {error}=await sb.from('friendships').insert({user_id:onlineUser.id,friend_id:targetId,status:'pending'});
   if(error)throw error;
   toast('フレンド申請を送信しました。');
  }
  closeModal();
  await refreshKatucordOnline();
  if($('#globalSearch')?.value)performKatucordSearch($('#globalSearch').value);
 }catch(error){onlineError(error);}
}
function setupKatucordSearch(){
 const input=$('#globalSearch');
 const panel=$('#globalSearchResults');
 if(!input||!panel)return;
 input.addEventListener('input',()=>{
  clearTimeout(katucordPlayerSearchTimer);
  const query=input.value.trim();
  if(!query){hideKatucordSearch();return;}
  panel.classList.remove('hidden');
  panel.innerHTML='<div class="search-muted">検索しています…</div>';
  katucordPlayerSearchTimer=setTimeout(()=>performKatucordSearch(query),320);
 });
 input.addEventListener('focus',()=>{if(input.value.trim())performKatucordSearch(input.value);});
 input.addEventListener('keydown',event=>{
  if(event.key==='Enter'){event.preventDefault();clearTimeout(katucordPlayerSearchTimer);performKatucordSearch(input.value);}
  if(event.key==='Escape')hideKatucordSearch();
 });
 document.addEventListener('click',event=>{if(!event.target.closest('.search'))hideKatucordSearch();});
}
setupKatucordSearch();


/* Batch and deduplicate account hydration to avoid UI stalls on login and refresh. */
let katucordOnlineRefreshPromise=null;
async function getOnlineProfiles(ids){
 const requested=[...new Set((ids||[]).filter(Boolean))];
 const missing=requested.filter(id=>!onlineProfileCache.has(id));
 for(let offset=0;offset<missing.length;offset+=100){
  const batch=missing.slice(offset,offset+100);
  const {data,error}=await sb.from('profiles')
   .select('id,username,display_name,avatar_url,about,status')
   .in('id',batch);
  if(error)throw error;
  (data||[]).forEach(profile=>onlineProfileCache.set(profile.id,profile));
 }
 return requested.map(id=>onlineProfileCache.get(id)).filter(Boolean);
}
async function refreshKatucordOnline(){
 if(!sb)return;
 if(katucordOnlineRefreshPromise)return katucordOnlineRefreshPromise;
 katucordOnlineRefreshPromise=(async()=>{
  const {data:{user},error:userError}=await sb.auth.getUser();
  if(userError)throw userError;
  if(!user){
   onlineUser=null;state.servers=[];state.friends=[];state.dms=[];state.friendRequests=[];state.dmId=null;state.space='home';render();return;
  }
  onlineUser=user;
  const [
   profileResult,serverResult,membershipResult,friendResult,dmMemberResult,emojiResult
  ]=await Promise.all([
   sb.from('profiles').select('*').eq('id',user.id).maybeSingle(),
   sb.from('servers').select('*').order('created_at'),
   sb.from('server_members').select('server_id').eq('user_id',user.id),
   sb.from('friendships').select('*').or('user_id.eq.'+user.id+',friend_id.eq.'+user.id),
   sb.from('dm_members').select('conversation_id,user_id').eq('user_id',user.id),
   sb.from('custom_emojis').select('id,name,image_path').eq('owner_id',user.id)
  ]);
  for(const result of [profileResult,serverResult,membershipResult,friendResult,dmMemberResult]){
   if(result.error)throw result.error;
  }
  const profile=profileResult.data;
  const authMeta=user.user_metadata||{};
  const userName=profile?.username||authMeta.username||('user_'+user.id.slice(0,8));
  state.profile={
   name:profile?.display_name||authMeta.display_name||userName,
   tag:userName,
   about:profile?.about||'',
   avatar:(profile?.display_name||authMeta.display_name||userName||'K').slice(0,1),
   avatarUrl:profile?.avatar_url||null,
   status:profile?.status||'オンライン'
  };
  if(profile)onlineProfileCache.set(profile.id,profile);

  const serverRows=serverResult.data||[];
  const memberSet=new Set((membershipResult.data||[]).map(row=>row.server_id));
  const visibleServers=serverRows.filter(server=>server.owner_id===user.id||memberSet.has(server.id));
  const serverIds=visibleServers.map(server=>server.id);
  const [categoryResult,channelResult,roleResult]=serverIds.length?await Promise.all([
   sb.from('categories').select('*').in('server_id',serverIds).order('position'),
   sb.from('channels').select('*').in('server_id',serverIds).order('position'),
   sb.from('roles').select('*').in('server_id',serverIds).order('position')
  ]):[{data:[],error:null},{data:[],error:null},{data:[],error:null}];
  for(const result of [categoryResult,channelResult,roleResult])if(result.error)throw result.error;
  const categoryRows=categoryResult.data||[];
  const channelRows=channelResult.data||[];
  const roleRows=roleResult.data||[];

  const channelMessageSets=await Promise.all(channelRows.map(async channel=>{
   const {data,error}=await sb.from('messages').select('*').eq('channel_id',channel.id).order('created_at',{ascending:true}).limit(100);
   if(error)throw error;
   return {channelId:channel.id,rows:data||[]};
  }));

  const dmIds=[...new Set((dmMemberResult.data||[]).map(row=>row.conversation_id))];
  let conversations=[],allDmMembers=[],dmMessageSets=[];
  if(dmIds.length){
   const [conversationResult,membersResult]=await Promise.all([
    sb.from('dm_conversations').select('*').in('id',dmIds),
    sb.from('dm_members').select('conversation_id,user_id').in('conversation_id',dmIds)
   ]);
   if(conversationResult.error)throw conversationResult.error;
   if(membersResult.error)throw membersResult.error;
   conversations=conversationResult.data||[];
   allDmMembers=membersResult.data||[];
   dmMessageSets=await Promise.all(conversations.map(async conversation=>{
    const {data,error}=await sb.from('dm_messages').select('*').eq('conversation_id',conversation.id).order('created_at',{ascending:true}).limit(100);
    if(error)throw error;
    return {conversationId:conversation.id,rows:data||[]};
   }));
  }

  const friendshipRows=friendResult.data||[];
  const accepted=friendshipRows.filter(row=>row.status==='accepted');
  const friendIds=accepted.map(row=>row.user_id===user.id?row.friend_id:row.user_id);
  const incomingRows=friendshipRows.filter(row=>row.status==='pending'&&row.friend_id===user.id);
  const allMessageRows=channelMessageSets.flatMap(set=>set.rows).concat(dmMessageSets.flatMap(set=>set.rows));
  const allAuthorIds=allMessageRows.map(row=>row.author_id);
  const otherDmIds=allDmMembers.filter(row=>row.user_id!==user.id).map(row=>row.user_id);
  const allProfileIds=[...friendIds,...incomingRows.map(row=>row.user_id),...otherDmIds,...allAuthorIds];
  const profiles=await getOnlineProfiles(allProfileIds);
  const profilesById=new Map(profiles.map(item=>[item.id,item]));
  const messagesByChannel=new Map(channelMessageSets.map(set=>[set.channelId,set.rows]));
  const messagesByDm=new Map(dmMessageSets.map(set=>[set.conversationId,set.rows]));

  state.servers=visibleServers.map(server=>{
   const serverCategories=categoryRows.filter(row=>row.server_id===server.id).map(category=>({
    id:category.id,
    name:category.name,
    channels:channelRows.filter(channel=>channel.server_id===server.id&&channel.category_id===category.id).map(channel=>({
     id:channel.id,
     name:channel.name,
     type:channel.channel_type==='activity'?'game':channel.channel_type,
     messages:(messagesByChannel.get(channel.id)||[]).map(message=>toChatMessage(message,profilesById.get(message.author_id)))
    }))
   }));
   return {
    id:server.id,name:server.name,icon:server.icon||'✦',icon_url:server.icon_url||null,
    join_code:server.join_code,visibility:server.visibility||'private',tags:server.tags||[],
    description:server.description||'',categories:serverCategories,
    roles:roleRows.filter(row=>row.server_id===server.id).map(role=>({id:role.id,name:role.name,from:role.color_from,to:role.color_to,permissions:role.permissions||{}}))
   };
  });
  if(!state.servers.some(server=>server.id===state.serverId)){
   state.serverId=state.servers[0]?.id||null;
   state.channelId=state.servers[0]?.categories[0]?.channels[0]?.id||null;
  }else{
   const selected=state.servers.find(server=>server.id===state.serverId);
   const selectedChannels=selected?.categories.flatMap(group=>group.channels)||[];
   if(!selectedChannels.some(channel=>channel.id===state.channelId))state.channelId=selectedChannels[0]?.id||null;
  }
  state.friends=friendIds.map(id=>profilesById.get(id)).filter(Boolean).map(person=>({
   id:person.id,name:person.display_name||person.username,tag:person.username,
   avatar:(person.display_name||person.username||'?').slice(0,1),avatarUrl:person.avatar_url||null,
   status:person.status||'オンライン'
  }));
  state.friendRequests=incomingRows.map(row=>profilesById.get(row.user_id)).filter(Boolean).map(person=>({
   id:person.id,name:person.display_name||person.username,tag:person.username,
   avatar:(person.display_name||person.username||'?').slice(0,1)
  }));
  state.dms=conversations.map(conversation=>{
   const members=allDmMembers.filter(member=>member.conversation_id===conversation.id);
   const otherId=members.find(member=>member.user_id!==user.id)?.user_id;
   const otherProfile=profilesById.get(otherId);
   return {
    id:conversation.id,
    friend:otherProfile?.display_name||otherProfile?.username||'DM',
    friendUserId:otherId,
    messages:(messagesByDm.get(conversation.id)||[]).map(message=>toChatMessage(message,profilesById.get(message.author_id)))
   };
  });
  state.customEmoji=(emojiResult.data||[]).map(row=>row.image_path||row.name);
  const memberServerIds=state.servers.map(server=>server.id);
  if(memberServerIds.length){
   const {data:stickers,error}=await sb.from('server_stickers').select('id,name,image_path,mime_type').in('server_id',memberServerIds);
   if(error)console.warn('Katucord stickers load failed',error);
   state.customEmoji=state.customEmoji.concat((stickers||[]).map(row=>({token:':'+row.name+':',url:row.image_path,type:row.mime_type})));
  }
  state.space=state.servers.length?(state.space==='server'?'server':state.space):'home';
  if(state.dmId&&!state.dms.some(dm=>dm.id===state.dmId))state.dmId=null;
  $('#connectionLabel').textContent='オンライン・ログイン中';
  $('#connectionDot').style.background='#52d6a0';
  render();
 })();
 try{return await katucordOnlineRefreshPromise;}
 finally{katucordOnlineRefreshPromise=null;}
}
/* Persist less often: rendering and realtime bursts no longer serialize the whole app every time. */
const katucordImmediateSave=save;
let katucordSaveTimer=null;
save=function(){
 clearTimeout(katucordSaveTimer);
 katucordSaveTimer=setTimeout(()=>{try{katucordImmediateSave();}catch(error){console.warn('Katucord save failed',error);}},250);
};
window.addEventListener('beforeunload',()=>{clearTimeout(katucordSaveTimer);try{katucordImmediateSave();}catch{}});
/* Make runtime failures visible as a compact in-app notice instead of silent dead clicks. */
window.addEventListener('error',event=>{
 console.error('Katucord runtime error',event.error||event.message);
 if(typeof toast==='function')toast('操作中にエラーが発生しました。もう一度お試しください。');
});
window.addEventListener('unhandledrejection',event=>{
 console.error('Katucord async error',event.reason);
 if(typeof toast==='function')toast(event.reason?.message||'処理に失敗しました。');
});
const katucordOverlay=$('#modalOverlay');
katucordOverlay?.addEventListener('click',event=>{if(event.target===katucordOverlay)closeModal();});

