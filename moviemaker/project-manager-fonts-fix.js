/* MovieMaker Web: local project library + expanded typography */
(() => {
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => Array.from(root.querySelectorAll(s));
  const DB_NAME = 'mm-moviemaker-local';
  const DB_VERSION = 1;
  const PROJECTS = 'projects';
  const FONTS = 'fonts';
  const ACTIVE_KEY = 'mm-active-local-project-v1';
  let db = null, dbReady = false, activeProjectId = '', currentCreatedAt = '';
  let projectBusy = false, saveTimer = 0, initPromise = null, saveQueue = Promise.resolve();
  let customFonts = [];

  const fontItems = names => names.map(name => [name,name]);
  const fontGroups = [
    { label:'日本語・ゴシック', items:fontItems([
      'Noto Sans JP','M PLUS 1p','M PLUS 1','M PLUS 2','M PLUS U','M PLUS 1 Code',
      'IBM Plex Sans JP','LINE Seed JP','Murecho','BIZ UDGothic','BIZ UDPGothic',
      'Zen Kaku Gothic New','Zen Kaku Gothic Antique','Sawarabi Gothic','Kosugi'
    ])},
    { label:'日本語・丸ゴシック／やわらかい', items:fontItems([
      'M PLUS Rounded 1c','Zen Maru Gothic','Kosugi Maru','Kiwi Maru','Tsukimi Rounded'
    ])},
    { label:'日本語・明朝／セリフ', items:fontItems([
      'Noto Serif JP','Shippori Mincho','Shippori Mincho B1','Shippori Antique',
      'Shippori Antique B1','Zen Old Mincho','BIZ UDMincho','BIZ UDPMincho',
      'Sawarabi Mincho','Hina Mincho','Kaisei Decol','Kaisei HarunoUmi',
      'Kaisei Opti','Kaisei Tokumin','New Tegomin','Yuji Syuku','Yuji Mai',
      'Yuji Boku','Zen Antique','Zen Antique Soft','Kapakana',
      'Yuji Hentaigana Akari','Yuji Hentaigana Akebono'
    ])},
    { label:'日本語・ポップ／見出し／個性派', items:fontItems([
      'Aoboshi One','Cherry Bomb One','Chokokutai','Darumadrop One','Dela Gothic One',
      'DotGothic16','Hachi Maru Pop','Mochiy Pop One','Mochiy Pop P One',
      'Monomaniac One','Otomanopee One','Palette Mosaic','Potta One','Rampart One',
      'Reggae One','Rock 3D','RocknRoll One','Shizuru','Slackside One','Stick',
      'Train One','Yusei Magic','WDXL Lubrifont JP N'
    ])},
    { label:'日本語・手書き／筆文字', items:fontItems([
      'Zen Kurenaido','Klee One','Yomogi','Yuji Syuku','Yuji Mai','Yuji Boku',
      'Yusei Magic','Hachi Maru Pop','Shizuru'
    ])},
    { label:'英字・サンセリフ／モダン', items:fontItems([
      'Inter','Roboto','Open Sans','Lato','Montserrat','Poppins','Raleway','Nunito',
      'Nunito Sans','Ubuntu','Rubik','Work Sans','DM Sans','Manrope','Outfit',
      'Plus Jakarta Sans','Space Grotesk','Fira Sans','Source Sans 3','Exo 2',
      'Rajdhani','Titillium Web','Archivo','Asap','Mulish','Quicksand','Jost',
      'Comfortaa','Josefin Sans','Urbanist','Sora','Lexend','Kanit','Prompt',
      'Barlow','Barlow Condensed','League Spartan','Archivo Black','IBM Plex Sans',
      'PT Sans','Cabin','Karla','Oxygen','Signika','Commissioner','Red Hat Display',
      'Red Hat Text','Figtree','DM Sans','Public Sans','Albert Sans'
    ])},
    { label:'英字・セリフ／高級感', items:fontItems([
      'Playfair Display','Cormorant Garamond','Cinzel','Abril Fatface','Bodoni Moda',
      'Libre Baskerville','Lora','Merriweather','Crimson Text','EB Garamond',
      'Spectral','DM Serif Display','DM Serif Text','Prata','Vidaloka','Yeseva One',
      'Gloock','Fraunces','Noto Serif','PT Serif','Arvo','Bitter','Alegreya',
      'Vollkorn','Cardo','Old Standard TT','Philosopher','Source Serif 4',
      'Lustria','Brawler','Cormorant','Cormorant Infant','Cormorant SC'
    ])},
    { label:'英字・筆記体／手書き', items:fontItems([
      'Great Vibes','Allura','Dancing Script','Pacifico','Caveat','Sacramento',
      'Parisienne','Lobster','Satisfy','Marck Script','Courgette','Playball',
      'Kaushan Script','Yellowtail','Tangerine','Alex Brush','Amatic SC',
      'Architects Daughter','Kalam','Patrick Hand','Handlee','Indie Flower',
      'Permanent Marker','Shadows Into Light','Gloria Hallelujah','Reenie Beanie',
      'Rock Salt','Homemade Apple','Bad Script','Caveat Brush','Oleo Script',
      'Cookie','Italianno','Rouge Script','Berkshire Swash','Mrs Saint Delafield',
      'Dawning of a New Day','Coming Soon','Neucha','Nanum Pen Script','Nothing You Could Do'
    ])},
    { label:'英字・太字／ポスター／ロゴ', items:fontItems([
      'Bebas Neue','Oswald','Anton','Bungee','Bungee Shade','Bangers','Righteous',
      'Titan One','Lilita One','Alfa Slab One','Black Ops One','Bowlby One SC',
      'Archivo Black','Fjalla One','Teko','Staatliches','Russo One','Passion One',
      'Kanit','Chakra Petch','Oxanium','Audiowide','Orbitron','Michroma',
      'Monoton','Ewert','Fascinate','Frijole','Metal Mania','Nosifer',
      'Rubik Glitch','Rubik Wet Paint','Creepster','Special Elite','Rye',
      'Graduate','Bungee Inline','Bungee Outline','Bungee Tint','Bowlby One',
      'Big Shoulders Display','Saira Condensed','Black Han Sans','Paytone One'
    ])},
    { label:'英字・等幅／テック／ピクセル', items:fontItems([
      'JetBrains Mono','Fira Code','IBM Plex Mono','Space Mono','Source Code Pro',
      'Inconsolata','Roboto Mono','Ubuntu Mono','Anonymous Pro','Share Tech Mono',
      'Azeret Mono','Fragment Mono','VT323','Press Start 2P','Silkscreen',
      'Pixelify Sans','Major Mono Display','Electrolize','Share Tech'
    ])},
    { label:'端末にインストール済みのフォント', items:fontItems([
      'Yu Gothic','Yu Mincho','Meiryo','Hiragino Kaku Gothic ProN',
      'Hiragino Mincho ProN','Arial','Georgia','Verdana','Times New Roman',
      'Impact','Comic Sans MS','monospace','cursive','serif','sans-serif',
      'system-ui','fantasy'
    ])}
  ];

  const fontNames = [...new Set(fontGroups.flatMap(group=>group.items.map(item=>item[0])))];
  const systemFontNames = new Set([
    'Yu Gothic','Yu Mincho','Meiryo','Hiragino Kaku Gothic ProN','Hiragino Mincho ProN',
    'Arial','Georgia','Verdana','Times New Roman','Impact','Comic Sans MS',
    'monospace','cursive','serif','sans-serif','system-ui','fantasy'
  ]);
  const googleNames = new Set(fontNames.filter(name=>!systemFontNames.has(name)));
  const googleFontLinks = new Map();
  function ensureGoogleFont(family){
    if(!googleNames.has(family))return Promise.resolve(false);
    if(googleFontLinks.has(family))return googleFontLinks.get(family);
    const promise=new Promise(resolve=>{
      const link=document.createElement('link');
      link.rel='stylesheet';
      link.href='https://fonts.googleapis.com/css2?family='+encodeURIComponent(family).replace(/%20/g,'+')+'&display=swap';
      link.onload=()=>resolve(true);
      link.onerror=()=>resolve(false);
      document.head.append(link);
    });
    googleFontLinks.set(family,promise);
    return promise;
  }
  const preconnect1=document.createElement('link');
  preconnect1.rel='preconnect';preconnect1.href='https://fonts.googleapis.com';document.head.append(preconnect1);
  const preconnect2=document.createElement('link');
  preconnect2.rel='preconnect';preconnect2.href='https://fonts.gstatic.com';
  preconnect2.crossOrigin='anonymous';document.head.append(preconnect2);

  const style=document.createElement('style');
  style.id='mm-project-library-fonts-style';
  style.textContent = [
    '#mmProjectOverlay{position:fixed;inset:0;z-index:100000;background:rgba(12,14,18,.94);color:#f2f4f8;display:none;overflow:auto;padding:clamp(16px,3vw,36px);box-sizing:border-box;font-family:system-ui,"Noto Sans JP",sans-serif}',
    '#mmProjectOverlay.show{display:block}',
    '#dialogBack{z-index:100020!important}',
    '.mm-project-shell{max-width:1100px;margin:0 auto}',
    '.mm-project-header{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:22px}',
    '.mm-project-heading{font-size:25px;font-weight:800;letter-spacing:.02em}',
    '.mm-project-subtitle{color:#aeb7c6;font-size:12px;margin-top:4px}',
    '.mm-project-actions{display:flex;gap:8px;flex-wrap:wrap}',
    '.mm-project-actions button,.mm-project-card button{border:1px solid #4a5362;background:#242a35;color:#f2f4f8;border-radius:8px;padding:9px 13px;cursor:pointer;font:inherit}',
    '.mm-project-actions button.primary,.mm-project-card button.primary{background:#276ac0;border-color:#3988e7;color:white}',
    '.mm-project-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:13px}',
    '.mm-project-card{border:1px solid #3a4351;background:linear-gradient(145deg,#252c38,#1b2029);border-radius:12px;padding:15px;min-width:0;box-shadow:0 8px 25px #0002}',
    '.mm-project-card.current{border-color:#5599f0;box-shadow:0 0 0 1px #5599f055}',
    '.mm-project-card h3{font-size:16px;margin:0 0 5px;overflow-wrap:anywhere}',
    '.mm-project-meta{font-size:11px;color:#9ca9ba;margin-bottom:13px}',
    '.mm-project-card-actions{display:flex;gap:6px;flex-wrap:wrap}',
    '.mm-project-card-actions button{font-size:11px;padding:6px 9px}',
    '.mm-project-empty{border:1px dashed #515d6c;border-radius:12px;padding:36px;text-align:center;color:#b8c3d2;grid-column:1/-1}',
    '.mm-project-current{font-size:10px;color:#9bc7ff;margin-left:8px}',
    '.mm-project-footer{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;color:#8793a3;font-size:11px;margin-top:22px}',
    '.mm-font-select{display:block;width:100%;min-width:0;height:38px;background:var(--mm-control,#fff);color:var(--mm-control-text,#202124);border:1px solid #8793a3;border-radius:6px;padding:5px 8px;box-sizing:border-box;font:inherit;outline:1px solid transparent}',
    '.mm-font-select:focus,.mm-font-search:focus{border-color:#428ce5;outline:2px solid #428ce555}',
    '.mm-font-picker{display:grid;gap:7px;margin:0 0 12px;padding:10px;border:1px solid var(--mm-border,#8490a0);border-radius:8px;background:var(--mm-panel-2,#f2f4f7);box-sizing:border-box;min-width:0}',
    '.mm-font-picker-title{font-size:12px;font-weight:700;color:var(--mm-text,#222)}',
    '.mm-font-picker-body{display:grid;gap:6px;min-width:0}',
    '.mm-font-search{display:block;width:100%;height:34px;box-sizing:border-box;border:1px solid #8793a3;border-radius:6px;padding:5px 8px;background:var(--mm-control,#fff);color:var(--mm-control-text,#222);font:inherit}',
    '.mm-font-picker-note{font-size:10px;line-height:1.4;color:var(--mm-muted,#777)}',
    '.mm-font-picker .mm-font-action{margin:0;width:100%;min-height:32px;border:1px solid var(--mm-border,#8793a3);border-radius:6px;background:var(--mm-control,#fff);color:var(--mm-control-text,#222);cursor:pointer}',
    '.mm-font-picker .mm-text-extra-controls{margin-top:0}',
    '.mm-font-category{width:100%;height:34px;box-sizing:border-box;border:1px solid #8793a3;border-radius:6px;padding:5px 8px;background:var(--mm-control,#fff);color:var(--mm-control-text,#222);font:inherit}',
    '.mm-font-list{max-height:258px;min-height:170px;overflow:auto;overscroll-behavior:contain;border:1px solid var(--mm-border,#aab2bd);border-radius:6px;background:var(--mm-control,#fff);padding:5px}',
    '.mm-font-group{margin:0 0 7px}',
    '.mm-font-group-heading{position:sticky;top:-5px;z-index:1;padding:5px 7px;margin:-5px -5px 5px;background:var(--mm-panel-2,#e9edf3);color:var(--mm-text,#222);font-size:10px;font-weight:800;border-bottom:1px solid var(--mm-border,#aab2bd)}',
    '.mm-font-options{display:grid;grid-template-columns:repeat(auto-fill,minmax(142px,1fr));gap:4px}',
    '.mm-font-option{min-width:0;min-height:33px;padding:5px 7px;border:1px solid transparent;border-radius:5px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:transparent;color:var(--mm-control-text,#222);font-size:14px;cursor:pointer}',
    '.mm-font-option:hover{background:var(--mm-hover,#e5eaf1);border-color:var(--mm-border,#aab2bd)}',
    '.mm-font-option.selected{background:var(--mm-accent-soft,#dceaff);border-color:var(--mm-accent,#428ce5);color:var(--mm-text,#152b45);font-weight:700}',
    '.mm-font-empty{padding:16px;text-align:center;color:var(--mm-muted,#777);font-size:12px}',
    '.mm-font-picker-note{font-size:10px;line-height:1.4;color:var(--mm-muted,#777)}',
    '.mm-font-picker .mm-font-action{margin:0;width:100%;min-height:34px;border:1px solid var(--mm-border,#8793a3);border-radius:6px;background:var(--mm-control,#fff);color:var(--mm-control-text,#222);cursor:pointer;font:inherit}',
    '@media(max-width:650px){.mm-font-options{grid-template-columns:repeat(2,minmax(0,1fr))}.mm-font-list{max-height:220px}}',
    '.mm-font-picker select option,.mm-font-picker select optgroup{background:var(--mm-control,#fff);color:var(--mm-control-text,#222)}',
    '.mm-font-action{margin:5px 0 8px;width:100%;padding:6px 8px;font-size:11px}',
    '.mm-text-extra-controls{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:6px}',
    '.mm-text-extra-controls label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--mm-muted,#777)}',
    '.mm-text-extra-controls select{width:100%;min-width:0;height:28px;background:var(--mm-control,#fff);color:var(--mm-control-text,#222);border:1px solid var(--mm-border,#aaa);border-radius:4px;padding:3px}',
    '@media(max-width:650px){.mm-project-heading{font-size:20px}.mm-project-grid{grid-template-columns:1fr}.mm-project-header{align-items:flex-start}}'
  ].join('\n');
  document.head.append(style);

  function openDB(){
    if(db)return Promise.resolve(db);
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB_NAME,DB_VERSION);
      req.onupgradeneeded=()=>{
        const d=req.result;
        if(!d.objectStoreNames.contains(PROJECTS))d.createObjectStore(PROJECTS,{keyPath:'id'});
        if(!d.objectStoreNames.contains(FONTS))d.createObjectStore(FONTS,{keyPath:'id'});
      };
      req.onsuccess=()=>{db=req.result;db.onversionchange=()=>db.close();resolve(db)};
      req.onerror=()=>reject(req.error||new Error('サイト内保存データベースを開けません'));
    });
  }
  function dbRequest(store,mode,method,value){
    return openDB().then(d=>new Promise((resolve,reject)=>{
      const tx=d.transaction(store,mode),os=tx.objectStore(store);
      let req;
      try{req=value===undefined?os[method]():os[method](value)}catch(e){reject(e);return}
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error||new Error('データの読み書きに失敗しました'));
      tx.onerror=()=>reject(tx.error||new Error('保存処理に失敗しました'));
    }));
  }
  const getProjects=()=>dbRequest(PROJECTS,'readonly','getAll');
  const getFonts=()=>dbRequest(FONTS,'readonly','getAll');
  const putProject=record=>dbRequest(PROJECTS,'readwrite','put',record);
  const deleteProject=id=>dbRequest(PROJECTS,'readwrite','delete',id);
  const putFont=record=>dbRequest(FONTS,'readwrite','put',record);
  const newId=()=>('p_'+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)));
  const cloneState=()=>JSON.parse(JSON.stringify(state));
  const nowISO=()=>new Date().toISOString();
  const niceDate=s=>{try{return new Date(s).toLocaleString('ja-JP',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}catch{return ''}};

  function updateProjectTitle(){
    const title=$('#projectTitle');
    if(title)title.textContent=state.title||'無題のプロジェクト';
    document.title=(state.title||'MovieMaker Web')+' - MovieMaker Web';
  }
  async function saveCurrentProject(silent=false){
    if(!dbReady&&initPromise){try{await initPromise}catch{}}
    if(!dbReady||!activeProjectId||projectBusy)return false;
    const perform=async()=>{
      try{
        const createdAt=currentCreatedAt||nowISO();
        const record={
          id:activeProjectId,
          title:String(state.title||'無題のプロジェクト').trim().slice(0,100)||'無題のプロジェクト',
          state:cloneState(),
          createdAt,
          updatedAt:nowISO()
        };
        await putProject(record);
        currentCreatedAt=createdAt;
        try{localStorage.setItem(ACTIVE_KEY,activeProjectId)}catch{}
        updateProjectTitle();
        if(!silent)toast('サイト内に保存しました');
        return true;
      }catch(e){
        console.error('Local project save failed',e);
        if(!silent)toast('サイト内保存に失敗しました。ブラウザの空き容量を確認してください');
        return false;
      }
    };
    const task=saveQueue.then(perform,perform);
    saveQueue=task.catch(()=>false);
    return task;
  }
  function queueAutoSave(){
    if(!dbReady||projectBusy||!activeProjectId)return;
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>saveCurrentProject(true),850);
  }
  window.mmQueueAutoSave = queueAutoSave;
  function blankProjectState(title){
    return {
      title,width:1920,height:1080,fps:30,duration:10,playhead:0,zoom:72,layerCount:8,
      scene:'メイン',scenes:['メイン'],items:[],assets:[],selected:[],activeTab:'item',
      selectedProp:'x',wave:false,loop:false,projectColor:'#1f1f1f',editorSchemaVersion:2
    };
  }
  function normalizeLoadedState(next){
    next=migrateProjectState(next||blankProjectState('無題のプロジェクト'));
    next.items=Array.isArray(next.items)?next.items:[];
    next.assets=Array.isArray(next.assets)?next.assets:[];
    next.scenes=Array.isArray(next.scenes)&&next.scenes.length?next.scenes:['メイン'];
    next.scene=next.scene||next.scenes[0]||'メイン';
    next.selected=[];
    (next.items||[]).forEach(it=>{
      const size=defaultItemSize(it.type);
      if(it.width==null)it.width=size[0];
      if(it.height==null)it.height=size[1];
      if(!it.points)it.points={};
    });
    return next;
  }
  async function activateRecord(record){
    if(!record)return;
    await saveCurrentProject(true);
    projectBusy=true;
    try{
      state=normalizeLoadedState(JSON.parse(JSON.stringify(record.state)));
      state.title=record.title||state.title||'無題のプロジェクト';
      activeProjectId=record.id;
      currentCreatedAt=record.createdAt||nowISO();
      try{localStorage.setItem(ACTIVE_KEY,activeProjectId)}catch{}
      history=[];redoStack=[];mediaCache.clear();
      if(canvas){canvas.width=Number(state.width)||1920;canvas.height=Number(state.height)||1080}
      renderAll();
      updateProjectTitle();
    }finally{projectBusy=false}
  }
  async function makeProject(name,sourceState){
    const title=String(name||'').trim().slice(0,100);
    if(!title){toast('プロジェクト名を入力してください');return}
    await saveCurrentProject(true);
    projectBusy=true;
    try{
      const id=newId(),next=sourceState?normalizeLoadedState(JSON.parse(JSON.stringify(sourceState))):blankProjectState(title);
      next.title=title;next.selected=[];delete next.cloudProjectId;
      const record={id,title,state:next,createdAt:nowISO(),updatedAt:nowISO()};
      await putProject(record);
      activeProjectId=id;currentCreatedAt=record.createdAt;state=next;
      try{localStorage.setItem(ACTIVE_KEY,id)}catch{}
      history=[];redoStack=[];mediaCache.clear();
      if(canvas){canvas.width=state.width;canvas.height=state.height}
      renderAll();updateProjectTitle();
      closeProjectList();
      toast('「'+title+'」を作成しました');
    }catch(e){console.error(e);toast('プロジェクトを作成できませんでした')}
    finally{projectBusy=false}
  }

  let overlay=null, listNode=null, listStatus=null;
  function buildProjectOverlay(){
    if(overlay)return;
    overlay=document.createElement('div');overlay.id='mmProjectOverlay';
    const shell=document.createElement('div');shell.className='mm-project-shell';
    const header=document.createElement('div');header.className='mm-project-header';
    const heading=document.createElement('div');
    heading.innerHTML='<div class="mm-project-heading">プロジェクト一覧</div><div class="mm-project-subtitle">このブラウザ内に保存されたプロジェクト</div>';
    const actions=document.createElement('div');actions.className='mm-project-actions';
    const make=document.createElement('button');make.textContent='＋ 新規プロジェクト';make.className='primary';make.onclick=askNewProject;
    const importBtn=document.createElement('button');importBtn.textContent='ファイルから読み込む';importBtn.onclick=()=>$('#mmLocalProjectImport').click();
    const exportBtn=document.createElement('button');exportBtn.textContent='ファイルへ書き出す';exportBtn.onclick=()=>saveProjectFile();
    const back=document.createElement('button');back.textContent='編集画面に戻る';back.onclick=()=>{saveCurrentProject(true).then(closeProjectList)};
    actions.append(make,importBtn,exportBtn,back);header.append(heading,actions);
    listStatus=document.createElement('div');listStatus.className='mm-project-subtitle';listStatus.style.margin='8px 0 14px';
    listNode=document.createElement('div');listNode.className='mm-project-grid';
    const footer=document.createElement('div');footer.className='mm-project-footer';
    footer.textContent='保存先：このブラウザのIndexedDB（ログイン不要・端末内）';
    shell.append(header,listStatus,listNode,footer);overlay.append(shell);document.body.append(overlay);
    const importInput=document.createElement('input');importInput.type='file';importInput.accept='.ymmweb,.json,application/json';importInput.id='mmLocalProjectImport';importInput.hidden=true;
    importInput.addEventListener('change',async e=>{
      const file=e.target.files?.[0];if(!file)return;
      try{
        const parsed=JSON.parse(await file.text());
        if(parsed.format!=='YMMWEB'||!parsed.state)throw new Error('MovieMaker Webのプロジェクトファイルではありません');
        const title=String(parsed.state.title||file.name.replace(/\.[^.]+$/,'')||'読み込んだプロジェクト');
        await makeProject(title,parsed.state);
        await renderProjectCards();
      }catch(err){toast('ファイルを読み込めませんでした: '+err.message)}
      finally{importInput.value=''}
    });
    document.body.append(importInput);
  }
  function closeProjectList(){if(overlay)overlay.classList.remove('show')}
  async function renderProjectCards(){
    if(!listNode)return;
    listNode.replaceChildren();
    let records=[];
    try{records=(await getProjects()).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))}catch(e){listStatus.textContent='保存データを読み込めませんでした: '+e.message;return}
    listStatus.textContent=records.length+' 件のプロジェクト';
    if(!records.length){const empty=document.createElement('div');empty.className='mm-project-empty';empty.textContent='プロジェクトはまだありません。「新規プロジェクト」から作成できます。';listNode.append(empty);return}
    for(const record of records){
      const card=document.createElement('div');card.className='mm-project-card'+(record.id===activeProjectId?' current':'');
      const h=document.createElement('h3');h.textContent=record.title||'無題のプロジェクト';
      if(record.id===activeProjectId){const current=document.createElement('span');current.className='mm-project-current';current.textContent='編集中';h.append(current)}
      const meta=document.createElement('div');meta.className='mm-project-meta';
      const itemCount=record.state?.items?.length||0,assetCount=record.state?.assets?.length||0;
      meta.textContent='更新：'+niceDate(record.updatedAt)+'　／　アイテム '+itemCount+'　素材 '+assetCount;
      const controls=document.createElement('div');controls.className='mm-project-card-actions';
      const open=document.createElement('button');open.textContent='開く';open.className='primary';open.onclick=async()=>{await activateRecord(record);closeProjectList();toast('プロジェクトを開きました')};
      const rename=document.createElement('button');rename.textContent='名前変更';rename.onclick=()=>askRename(record);
      const duplicate=document.createElement('button');duplicate.textContent='複製';duplicate.onclick=()=>makeProject((record.title||'プロジェクト')+' のコピー',record.state).then(renderProjectCards);
      const remove=document.createElement('button');remove.textContent='削除';remove.onclick=()=>confirmDelete(record);
      controls.append(open,rename,duplicate,remove);card.append(h,meta,controls);listNode.append(card);
    }
  }
  async function showProjectList(){
    if(initPromise)await initPromise;
    await saveCurrentProject(true);
    buildProjectOverlay();overlay.classList.add('show');await renderProjectCards();
  }
  function askNewProject(){
    const box=document.createElement('div');
    const input=document.createElement('input');input.type='text';input.maxLength=100;input.value='新しいプロジェクト';input.style.width='100%';
    box.append(field('プロジェクト名',input));
    showDialog('新規プロジェクト',box,[['キャンセル',closeDialog],['作成',()=>{const n=input.value;closeDialog();makeProject(n)} ,'primary']]);
    input.focus();input.select();
  }
  function askRename(record){
    const box=document.createElement('div'),input=document.createElement('input');input.type='text';input.maxLength=100;input.value=record.title||'';input.style.width='100%';
    box.append(field('新しいプロジェクト名',input));
    showDialog('プロジェクト名を変更',box,[['キャンセル',closeDialog],['変更',async()=>{const name=input.value.trim();if(!name){toast('名前を入力してください');return}record.title=name;if(record.id===activeProjectId)state.title=name;record.state=record.id===activeProjectId?cloneState():record.state;record.updatedAt=nowISO();await putProject(record);closeDialog();updateProjectTitle();await renderProjectCards();toast('プロジェクト名を変更しました')},'primary']]);
    input.focus();input.select();
  }
  function confirmDelete(record){
    const box=document.createElement('div');box.textContent='「'+(record.title||'無題のプロジェクト')+'」を削除します。この操作は取り消せません。';
    showDialog('プロジェクトを削除',box,[['キャンセル',closeDialog],['削除',async()=>{
      const all=await getProjects();
      if(all.length<=1){toast('最後の1件は削除できません。別のプロジェクトを作成してください');closeDialog();return}
      await deleteProject(record.id);closeDialog();
      if(record.id===activeProjectId){
        activeProjectId='';currentCreatedAt='';
        try{localStorage.removeItem(ACTIVE_KEY)}catch{}
        const next=(await getProjects()).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
        await activateRecord(next);
      }
      await renderProjectCards();toast('プロジェクトを削除しました');
    },'primary']]);
  }

  // Keep the existing file-based export/import available, while the main Save
  // command now saves directly into this browser's project library.
  const saveProjectFile=saveProject;
  saveProject=function(){return saveCurrentProject(false)};
  openProjectFile=function(){return showProjectList()};
  newProject=function(){return askNewProject()};
  const newBtn=$('#newProject'),openBtn=$('#openProject'),saveBtn=$('#saveProject');
  if(newBtn)newBtn.onclick=askNewProject;
  if(openBtn)openBtn.onclick=showProjectList;
  if(saveBtn){saveBtn.onclick=()=>saveCurrentProject(false);saveBtn.textContent='サイト内保存';saveBtn.title='このブラウザのプロジェクト一覧に保存（Ctrl+S）'}
  const topbar=$('.topbar');
  if(topbar&&!$('#mmProjectListButton')){
    const listBtn=document.createElement('button');listBtn.id='mmProjectListButton';listBtn.textContent='プロジェクト一覧';listBtn.title='保存したプロジェクトを開く';listBtn.onclick=showProjectList;
    saveBtn?.insertAdjacentElement('afterend',listBtn);
  }
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){
      e.preventDefault();e.stopImmediatePropagation();saveCurrentProject(false);
    }
  },true);
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){
      e.preventDefault();e.stopImmediatePropagation();showProjectList();
    }
  },true);

  // The item editor updates text on every keystroke. The original change-only
  // handler meant the preview looked blank until the field lost focus.
  const propertyBody=$('#propertyBody');
  let textEditStarted=false;
  propertyBody?.addEventListener('focusin',e=>{
    if(e.target?.tagName==='TEXTAREA'&&(selectedItem()?.type==='text'||selectedItem()?.type==='voice')){
      if(!textEditStarted){snapshot();textEditStarted=true}
    }
  });
  propertyBody?.addEventListener('focusout',e=>{
    if(e.target?.tagName==='TEXTAREA'){textEditStarted=false;queueAutoSave()}
  });
  propertyBody?.addEventListener('input',e=>{
    const it=selectedItem();
    if(!it||!['text','voice'].includes(it.type)||e.target?.tagName!=='TEXTAREA')return;
    it.text=e.target.value;
    it.title=(it.type==='voice'?'ボイス：':'テキスト：')+it.text.slice(0,16);
    renderPreview();queueAutoSave();
  },true);
  propertyBody?.addEventListener('change',e=>{
    if(e.target?.tagName==='TEXTAREA'&&['text','voice'].includes(selectedItem()?.type)){
      e.stopImmediatePropagation();
      const it=selectedItem();if(it){it.text=e.target.value;it.title=(it.type==='voice'?'ボイス：':'テキスト：')+it.text.slice(0,16);renderTimeline();renderPreview();queueAutoSave()}
    }
  },true);

  // Correct text drawing and expose style controls in addition to the font menu.
  const requestedCanvasFonts=new Set();
  const textLayoutCache=new WeakMap();
  drawTextObject=function(ctx,it,boxW,boxH){
    const txt=String(it.text??it.title??'');
    if(!txt.length)return;
    const family=String(it.fontFamily||'Noto Sans JP');
    const familyCss=/^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i.test(family)?family:'"'+family.replace(/"/g,'')+'"';
    const size=Math.max(1,Number(it.fontSize)||72);
    const weight=String(it.fontWeight||((/Great Vibes|Allura|Dancing Script|Pacifico|Caveat|Sacramento|Parisienne|Satisfy|Marck Script|Courgette|Playball|Kaushan Script|Yellowtail|Tangerine|Yuji Syuku|Yuji Mai|Yomogi|Klee One/.test(family))?'400':'700'));
    const fontStyle=it.fontStyle==='italic'?'italic':'normal';
    ctx.textAlign=['left','center','right'].includes(it.textAlign)?it.textAlign:'center';
    ctx.textBaseline='middle';
    const fontSpec=fontStyle+' '+weight+' '+size+'px '+familyCss+', sans-serif';
    ctx.font=fontSpec;
    if(document.fonts&&!requestedCanvasFonts.has(fontSpec)){
      requestedCanvasFonts.add(fontSpec);
      ensureGoogleFont(family)
        .then(()=>document.fonts.load(fontSpec,txt))
        .then(()=>{textLayoutCache.delete(it);return requestAnimationFrame(()=>{try{renderPreview()}catch{}})})
        .catch(()=>{});
    }
    ctx.lineJoin='round';
    const maxWidth=Math.max(1,Number(boxW)||1),maxHeight=Math.max(1,Number(boxH)||1);
    const lineHeight=size*clamp(Number(it.lineHeight)||1.22,.8,2.5);
    const cacheKey=[txt,fontSpec,maxWidth,maxHeight,lineHeight].join('|');
    let layout=textLayoutCache.get(it);
    if(!layout||layout.key!==cacheKey){
      const lines=[];
      for(const sourceLine of txt.split('\n')){
        let line='';
        for(const ch of sourceLine){
          const test=line+ch;
          if(line&&ctx.measureText(test).width>maxWidth){lines.push(line);line=ch}else line=test;
        }
        lines.push(line);
      }
      const visible=lines.slice(0,Math.max(1,Math.floor(maxHeight/lineHeight)));
      layout={key:cacheKey,visible,startY:-(visible.length-1)*lineHeight/2};
      textLayoutCache.set(it,layout);
    }
    const visible=layout.visible,startY=layout.startY;
    const x=ctx.textAlign==='left'?-maxWidth/2:ctx.textAlign==='right'?maxWidth/2:0;
    visible.forEach((line,i)=>{
      const y=startY+i*lineHeight;
      if(Number(it.outline)>0){ctx.strokeStyle=it.outlineColor||'#222';ctx.lineWidth=Math.max(0,Number(it.outline)||0)*2;ctx.strokeText(line,x,y,maxWidth)}
      ctx.fillStyle=it.textColor||'#fff';ctx.fillText(line,x,y,maxWidth);
    });
  };

  function loadFontFace(record){
    if(!record?.data||!record.family||typeof FontFace==='undefined')return Promise.resolve(false);
    try{
      const face=new FontFace(record.family,'url("'+record.data+'")');
      return face.load().then(loaded=>{document.fonts.add(loaded);return true}).catch(e=>{console.warn('Custom font load failed',record.name,e);return false});
    }catch(e){console.warn('Custom font init failed',e);return Promise.resolve(false)}
  }
  function buildFontSelect(current,onChoose){
    const root=document.createElement('div');
    root.className='mm-font-picker-body';
    const search=document.createElement('input');
    search.type='search';
    search.className='mm-font-search';
    search.placeholder='フォント名を検索（例：丸文字、明朝、Pixel、Script）';
    search.setAttribute('aria-label','フォント名を検索');
    search.autocomplete='off';

    const category=document.createElement('select');
    category.className='mm-font-category';
    category.setAttribute('aria-label','フォントカテゴリ');
    const allOption=document.createElement('option');
    allOption.value='all';allOption.textContent='すべてのカテゴリ';
    category.append(allOption);
    fontGroups.forEach((group,index)=>{
      const option=document.createElement('option');
      option.value='g'+index;
      option.textContent=group.label;
      category.append(option);
    });
    if(customFonts.length){
      const option=document.createElement('option');
      option.value='custom';option.textContent='追加したフォント';
      category.append(option);
    }

    const list=document.createElement('div');
    list.className='mm-font-list';
    list.setAttribute('role','listbox');
    list.setAttribute('aria-label','フォント候補');

    const entries=[];
    const seen=new Set();
    fontGroups.forEach((group,index)=>{
      const items=[];
      group.items.forEach(([family,label])=>{
        if(seen.has(family))return;
        seen.add(family);
        items.push({family,label,group:group.label,groupKey:'g'+index});
      });
      entries.push({label:group.label,key:'g'+index,items});
    });
    const customItems=[];
    customFonts.forEach(font=>{
      if(seen.has(font.family))return;
      seen.add(font.family);
      customItems.push({family:font.family,label:font.name||font.family,group:'追加したフォント',groupKey:'custom'});
    });
    if(customItems.length)entries.push({label:'追加したフォント',key:'custom',items:customItems});

    const optionButtons=[];
    let observer=null;
    const fontCssName=family=>/^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i.test(family)
      ?family:'"'+String(family).replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"';
    const makeFontButton=entry=>{
      const button=document.createElement('button');
      button.type='button';button.className='mm-font-option';
      button.textContent=entry.label;
      button.title=entry.family;
      button.dataset.family=entry.family;
      button.dataset.group=entry.groupKey;
      button.dataset.search=(entry.family+' '+entry.label+' '+entry.group).toLowerCase();
      button.style.fontFamily=fontCssName(entry.family)+',sans-serif';
      button.setAttribute('role','option');
      button.setAttribute('aria-selected',String(entry.family===current));
      if(entry.family===current)button.classList.add('selected');
      button.addEventListener('click',()=>onChoose(entry.family,button));
      optionButtons.push(button);
      observer?.observe(button);
      return button;
    };
    entries.forEach(entry=>{
      const group=document.createElement('section');
      group.className='mm-font-group';
      group.dataset.group=entry.key;
      const heading=document.createElement('div');
      heading.className='mm-font-group-heading';
      heading.textContent=entry.label+'（'+entry.items.length+'）';
      const options=document.createElement('div');
      options.className='mm-font-options';
      entry.items.forEach(item=>options.append(makeFontButton(item)));
      group.append(heading,options);
      list.append(group);
    });

    const loadObserver=()=>{
      if(typeof IntersectionObserver!=='undefined'){
        observer=new IntersectionObserver(records=>{
          records.forEach(record=>{
            if(!record.isIntersecting)return;
            const button=record.target;
            observer.unobserve(button);
            ensureGoogleFont(button.dataset.family);
          });
        },{root:list,rootMargin:'180px 0px'});
        optionButtons.forEach(button=>observer.observe(button));
      }else{
        optionButtons.slice(0,20).forEach(button=>ensureGoogleFont(button.dataset.family));
      }
    };
    const filter=()=>{
      const query=search.value.trim().toLowerCase();
      const chosen=category.value;
      for(const group of Array.from(list.children)){
        let visible=0;
        for(const button of Array.from(group.querySelectorAll('.mm-font-option'))){
          const show=(chosen==='all'||button.dataset.group===chosen)&&
            (!query||button.dataset.search.includes(query));
          button.hidden=!show;
          if(show)visible++;
        }
        group.hidden=visible===0;
      }
      let empty=list.querySelector('.mm-font-empty');
      if(!empty){empty=document.createElement('div');empty.className='mm-font-empty';empty.textContent='一致するフォントがありません';list.append(empty)}
      empty.hidden=optionButtons.some(button=>!button.hidden);
    };
    search.addEventListener('input',filter);
    category.addEventListener('change',filter);
    root.append(search,category,list);
    loadObserver();
    filter();
    return {root,optionButtons,list};
  }

  function addFontControls(){
    const it=selectedItem();
    if(!it||!['text','voice'].includes(it.type))return;
    const body=$('#propertyBody');
    if(!body)return;
    body.querySelector('.mm-font-picker')?.remove();
    body.querySelectorAll('.prop-row').forEach(row=>{
      const label=row.querySelector('label');
      if(label&&label.textContent.trim()==='フォント')row.remove();
    });

    const picker=document.createElement('section');
    picker.className='mm-font-picker';
    const heading=document.createElement('div');
    heading.className='mm-font-picker-title';
    heading.textContent='フォントを選択';
    const note=document.createElement('div');
    note.className='mm-font-picker-note';
    note.textContent=fontNames.length+'種類から選択。名前そのものが各フォントの書体で表示されます。';
    let controls;
    const applyFont=async(family,button)=>{
      if(!family)return;
      if(it.fontFamily!==family){
        snapshot();
        it.fontFamily=family;
        const script=/Great Vibes|Allura|Dancing Script|Pacifico|Caveat|Sacramento|Parisienne|Satisfy|Marck Script|Courgette|Playball|Kaushan Script|Yellowtail|Tangerine|Alex Brush|Italianno|Rouge Script|Yuji Syuku|Yuji Mai|Yuji Boku|Yomogi|Klee One/.test(family);
        if(!it.fontWeight)it.fontWeight=script?'400':'700';
        queueAutoSave();
      }
      controls.optionButtons.forEach(option=>{
        const active=option.dataset.family===family;
        option.classList.toggle('selected',active);
        option.setAttribute('aria-selected',String(active));
      });
      await ensureGoogleFont(family);
      const weight=it.fontWeight||'700';
      try{
        await document.fonts.load(weight+' '+(it.fontSize||72)+'px '+(
          /^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i.test(family)
          ?family:'"'+family.replace(/"/g,'')+'"'
        ),it.text||'Sample');
      }catch{}
      renderPreview();
      queueAutoSave();
      button?.focus({preventScroll:true});
    };
    controls=buildFontSelect(it.fontFamily||'Noto Sans JP',applyFont);

    const action=document.createElement('button');
    action.type='button';action.className='mm-font-action';
    action.textContent='＋ フォントファイルを追加';
    action.addEventListener('click',()=>$('#mmFontFileInput')?.click());

    const extra=document.createElement('div');
    extra.className='mm-text-extra-controls';
    const weightLabel=document.createElement('label');
    weightLabel.textContent='太さ';
    const weightSelect=document.createElement('select');
    [['300','細い'],['400','通常'],['500','中太'],['600','太め'],['700','太字'],['800','極太'],['900','特太']].forEach(([value,label])=>{
      const option=document.createElement('option');option.value=value;option.textContent=label;weightSelect.append(option);
    });
    const isScript=/Great Vibes|Allura|Dancing Script|Pacifico|Caveat|Sacramento|Parisienne|Satisfy|Marck Script|Courgette|Playball|Kaushan Script|Yellowtail|Tangerine|Alex Brush|Italianno|Rouge Script|Yuji Syuku|Yuji Mai|Yuji Boku|Yomogi|Klee One/.test(it.fontFamily||'');
    weightSelect.value=String(it.fontWeight||(isScript?'400':'700'));
    weightSelect.addEventListener('change',()=>{snapshot();it.fontWeight=weightSelect.value;renderPreview();queueAutoSave()});
    weightLabel.append(weightSelect);

    const alignLabel=document.createElement('label');
    alignLabel.textContent='文字揃え';
    const alignSelect=document.createElement('select');
    [['center','中央'],['left','左'],['right','右']].forEach(([value,label])=>{
      const option=document.createElement('option');option.value=value;option.textContent=label;alignSelect.append(option);
    });
    alignSelect.value=it.textAlign||'center';
    alignSelect.addEventListener('change',()=>{snapshot();it.textAlign=alignSelect.value;renderPreview();queueAutoSave()});
    alignLabel.append(alignSelect);
    extra.append(weightLabel,alignLabel);

    picker.append(heading,note,controls.root,action,extra);
    body.insertBefore(picker,body.firstChild);
  }
  const originalMakeItem=makeItem;
  makeItem=function(type,extra={}){
    const next={...extra};
    if(type==='text'&&next.text===undefined)next.text='テキスト';
    return originalMakeItem(type,next);
  };
  const oldRenderProperties=renderProperties;
  renderProperties=function(){oldRenderProperties();addFontControls();queueAutoSave()};
  const oldRenderAssets=renderAssets;
  renderAssets=function(){const result=oldRenderAssets();queueAutoSave();return result};
  const oldRenderTimeline=renderTimeline;
  renderTimeline=function(){const result=oldRenderTimeline();queueAutoSave();return result};
  if(typeof renderAll==='function'){
    const originalRenderAll=renderAll;
    renderAll=function(){const result=originalRenderAll();updateProjectTitle();queueAutoSave();return result};
  }
  // Apply property edits continuously, not only after focus leaves the control.
  document.addEventListener('input',e=>{
    const el=e.target;
    if(!el||el.closest?.('#mmProjectOverlay'))return;
    if(el.closest?.('#propertyBody')&&el.matches?.('input,select')&&el!==$('#mmFontFileInput')){
      if(el.classList.contains('mm-font-select'))return;
      if(el.classList.contains('mm-char-setting'))return;
      if(el.type==='range'||el.type==='number'||el.type==='text'){
        el.dispatchEvent(new Event('change',{bubbles:true}));
        requestAnimationFrame(()=>{try{renderPreview()}catch{}});
      }
    }
    queueAutoSave();
  },true);
  document.addEventListener('change',e=>{if(!e.target?.closest?.('#mmProjectOverlay'))queueAutoSave()},true);
  window.addEventListener('pointerup',()=>queueAutoSave(),{passive:true});
  window.addEventListener('pagehide',()=>{if(activeProjectId)saveCurrentProject(true)});

  async function installCustomFont(file){
    if(!file)return;
    const ext=(file.name.split('.').pop()||'').toLowerCase();
    if(!['ttf','otf','woff','woff2'].includes(ext)){toast('対応形式は TTF / OTF / WOFF / WOFF2 です');return}
    const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(file)});
    const base=file.name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,' ').trim()||'My Font';
    const family='Local '+base+' '+Date.now().toString(36);
    const record={id:newId(),name:base,family,data,createdAt:nowISO()};
    const ok=await loadFontFace(record);
    if(!ok){toast('フォントを読み込めませんでした');return}
    await putFont(record);customFonts.push(record);
    const it=selectedItem();if(it&&it.type==='text'){snapshot();it.fontFamily=family;renderProperties();renderPreview()}
    toast('「'+base+'」を追加しました');
    queueAutoSave();
  }
  const fontInput=document.createElement('input');fontInput.type='file';fontInput.accept='.ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2';fontInput.hidden=true;fontInput.id='mmFontFileInput';
  fontInput.addEventListener('change',e=>installCustomFont(e.target.files?.[0]).catch(err=>{console.error(err);toast('フォントを追加できませんでした')}).finally(()=>fontInput.value=''));
  document.body.append(fontInput);

  async function initProjectManager(){
    try{
      await openDB();
      customFonts=await getFonts()||[];
      await Promise.all(customFonts.map(loadFontFace));
      const records=await getProjects();
      if(!records.length){
        activeProjectId=newId();
        const title=String(state.title||'無題のプロジェクト');
        currentCreatedAt=nowISO();
        await putProject({id:activeProjectId,title,state:cloneState(),createdAt:currentCreatedAt,updatedAt:currentCreatedAt});
        try{localStorage.setItem(ACTIVE_KEY,activeProjectId)}catch{}
      }else{
        let id='';try{id=localStorage.getItem(ACTIVE_KEY)||''}catch{}
        const record=records.find(p=>p.id===id)||records.slice().sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
        if(record){
          projectBusy=true;
          state=normalizeLoadedState(JSON.parse(JSON.stringify(record.state)));
          state.title=record.title||state.title;
          activeProjectId=record.id;currentCreatedAt=record.createdAt||nowISO();
          if(canvas){canvas.width=state.width;canvas.height=state.height}
          try{localStorage.setItem(ACTIVE_KEY,activeProjectId)}catch{}
          renderAll();updateProjectTitle();
          projectBusy=false;
        }
      }
      dbReady=true;
      updateProjectTitle();
      // Save the just-restored state once the editor is ready, without replacing
      // it with the empty bootstrap project.
      queueAutoSave();
    }catch(e){projectBusy=false;dbReady=false;console.error('Project library unavailable',e);toast('サイト内保存を開始できません: '+e.message)}
  }
  initPromise=initProjectManager();

})();
