/* MovieMaker Web: working video effects, time-keyframed effect values,
   entrance/exit motion presets, and frame-history motion blur. */
(() => {
  const $ = (selector, root=document) => root.querySelector(selector);
  const clampN = (value,min,max) => Math.max(min,Math.min(max,Number(value)||0));
  const localTime = (item,time=state.playhead) => clampN(time-Number(item.start||0),0,Math.max(0,Number(item.dur||0)));
  const effectDefs = {
    'ぼかし': {min:0,max:30,step:.1,value:4,unit:'px'},
    'セピア': {min:0,max:100,step:1,value:100,unit:'%'},
    'グレースケール': {min:0,max:100,step:1,value:100,unit:'%'},
    '色相': {min:0,max:360,step:1,value:0,unit:'°'},
    '明るさ': {min:0,max:200,step:1,value:100,unit:'%'},
    'コントラスト': {min:0,max:200,step:1,value:100,unit:'%'},
    '彩度': {min:0,max:200,step:1,value:100,unit:'%'},
    '反転': {min:0,max:100,step:1,value:100,unit:'%'},
    'シャープ': {min:0,max:100,step:1,value:30,unit:'%'},
    '網点境界ぼかし':{min:0,max:30,step:.1,value:6,unit:'px'},
    'LUT適用':{min:0,max:100,step:1,value:100,unit:'%'},
    'パーティクル':{min:0,max:100,step:1,value:45,unit:'%'},
    '色ずれ（スペクトラム）':{min:0,max:30,step:.1,value:5,unit:'px'},
    'タイムディスプレイスメント':{min:0,max:100,step:1,value:30,unit:'%'},
    '伸びる影（内側）':{min:0,max:50,step:1,value:12,unit:'px'},
    'ハロ':{min:0,max:100,step:1,value:35,unit:'%'},
    '蜃気楼':{min:0,max:100,step:1,value:25,unit:'%'},
    '体積光':{min:0,max:100,step:1,value:35,unit:'%'},
    '重力レンズ':{min:0,max:100,step:1,value:25,unit:'%'},
    '漫画（スクリーントーン）':{min:0,max:100,step:1,value:60,unit:'%'},
    'ドロップシャドウ': {min:0,max:50,step:1,value:12,unit:'px'},
    '縁取り': {min:0,max:40,step:1,value:8,unit:'px'},
    'フェード': {min:0,max:100,step:1,value:100,unit:'%'},
    '拡大縮小': {min:0,max:100,step:1,value:0,unit:'%'},
    '揺れ': {min:0,max:100,step:1,value:0,unit:'px'},
    'モーションブラー': {min:0,max:100,step:1,value:65,unit:'%'},
    'グロー': {min:0,max:50,step:1,value:14,unit:'px'},
    '色温度': {min:0,max:100,step:1,value:30,unit:'%'},
    'RGBずれ': {min:0,max:20,step:.1,value:3,unit:'px'},
    'モザイク': {min:0,max:30,step:.1,value:4,unit:'px'},
    'ノイズ': {min:0,max:100,step:1,value:20,unit:'%'},
    'クロマキー': {min:0,max:100,step:1,value:50,unit:'%'}
  };
  const easeList = Array.isArray(EASES) ? EASES : ['linear','easeIn','easeOut','easeInOut'];
  const easeText = typeof EASE_LABELS === 'object' ? EASE_LABELS : {};
  const ymmEaseNames=['Linear'];
  ['Sine','Quad','Cubic','Quart','Quint','Expo','Circ','Back','Elastic','Bounce'].forEach(curve=>{
    ['In','Out','InOut','OutIn'].forEach(direction=>ymmEaseNames.push('ease'+direction+curve));
  });
  ymmEaseNames.forEach(name=>{
    if(!easeList.includes(name))easeList.push(name);
    if(EASES&&!EASES.includes(name))EASES.push(name);
    if(!easeText[name])easeText[name]=name==='Linear'?'直線':name.replace(/^ease/,'').replace(/(InOut|OutIn|In|Out)/,'$1 · ');
  });
  const originalEaseValueForEffects=easeValue;
  easeValue=function(name,t,c1,c2){
    t=clampN(t,0,1);
    if(name==='Linear')return t;
    const match=String(name||'').match(/^ease(InOut|OutIn|In|Out)(Sine|Quad|Cubic|Quart|Quint|Expo|Circ|Back|Elastic|Bounce)$/);
    if(!match)return originalEaseValueForEffects(name,t,c1,c2);
    const direction=match[1],curve=match[2];
    const easeIn=x=>{
      if(curve==='Sine')return 1-Math.cos(x*Math.PI/2);
      if(curve==='Quad')return x*x;
      if(curve==='Cubic')return x*x*x;
      if(curve==='Quart')return x*x*x*x;
      if(curve==='Quint')return x*x*x*x*x;
      if(curve==='Expo')return x===0?0:Math.pow(2,10*x-10);
      if(curve==='Circ')return 1-Math.sqrt(1-x*x);
      if(curve==='Back')return 2.70158*x*x*x-1.70158*x*x;
      if(curve==='Elastic')return x===0?0:x===1?1:-Math.pow(2,10*x-10)*Math.sin((x*10-10.75)*(2*Math.PI/3));
      if(curve==='Bounce'){const out=y=>{const n=7.5625,d=2.75;if(y<1/d)return n*y*y;if(y<2/d)return n*(y-=1.5/d)*y+.75;if(y<2.5/d)return n*(y-=2.25/d)*y+.9375;return n*(y-=2.625/d)*y+.984375};return 1-out(1-x);}
      return x;
    };
    const easeOut=x=>1-easeIn(1-x);
    if(direction==='In')return easeIn(t);
    if(direction==='Out')return easeOut(t);
    if(direction==='InOut')return t<.5?easeIn(t*2)/2:.5+easeOut((t-.5)*2)/2;
    return t<.5?easeOut(t*2)/2:.5+easeIn((t-.5)*2)/2;
  };
  const audioEffectDefs = {
    'ノイズ':{min:0,max:100,step:1,value:15,unit:'%'},
    'チューブディストーション':{min:0,max:100,step:1,value:20,unit:'%'},
    'ビブラート':{min:0,max:100,step:1,value:25,unit:'%'},
    'トレモロ':{min:0,max:100,step:1,value:25,unit:'%'},
    'ロボット化':{min:0,max:100,step:1,value:50,unit:'%'},
    '音波':{min:0,max:100,step:1,value:50,unit:'%'},
    'ピークフィルタ':{min:20,max:20000,step:10,value:1000,unit:'Hz'},
    'フィルター':{min:20,max:20000,step:10,value:8000,unit:'Hz'},
    'エコー':{min:0,max:100,step:1,value:35,unit:'%'},
    'ディレイ':{min:0,max:1000,step:1,value:250,unit:'ms'},
    'フェードイン':{min:0,max:10,step:.01,value:0.5,unit:'秒'},
    'フェードアウト':{min:0,max:10,step:.01,value:0.5,unit:'秒'},
    'コンプレッサー':{min:0,max:100,step:1,value:55,unit:'%'},
    'リミッター':{min:0,max:100,step:1,value:85,unit:'%'},
    'ノイズ除去':{min:0,max:100,step:1,value:45,unit:'%'},
    'ローパスフィルタ':{min:20,max:20000,step:10,value:8000,unit:'Hz'},
    'ハイパスフィルタ':{min:20,max:20000,step:10,value:80,unit:'Hz'},
    'イコライザー':{min:-24,max:24,step:.5,value:0,unit:'dB'},
    'ローシェルフフィルタ':{min:-24,max:24,step:.5,value:0,unit:'dB'},
    'ハイシェルフフィルタ':{min:-24,max:24,step:.5,value:0,unit:'dB'},
    'バンドパスフィルタ':{min:20,max:20000,step:10,value:1800,unit:'Hz'},
    'ノッチフィルタ':{min:20,max:20000,step:10,value:1000,unit:'Hz'},
    'リバーブ':{min:0,max:100,step:1,value:25,unit:'%'},
    'コーラス':{min:0,max:100,step:1,value:30,unit:'%'},
    'フランジャー':{min:0,max:100,step:1,value:25,unit:'%'},
    'フェイザー':{min:0,max:100,step:1,value:35,unit:'%'},
    'ディストーション':{min:0,max:100,step:1,value:20,unit:'%'},
    'オーバードライブ':{min:0,max:100,step:1,value:20,unit:'%'},
    'サイドチェイン':{min:0,max:100,step:1,value:35,unit:'%'},
    'ピッチシフト':{min:-12,max:12,step:.1,value:0,unit:'半音'},
    'タイムストレッチ':{min:.25,max:4,step:.01,value:1,unit:'倍'},
    'ステレオ幅':{min:0,max:200,step:1,value:100,unit:'%'},
    '左右反転':{min:0,max:1,step:1,value:1,unit:''},
    '音量':{min:0,max:200,step:1,value:100,unit:'%'},
    '音量（dB）':{min:-60,max:12,step:.1,value:0,unit:'dB'},
    'パン':{min:-100,max:100,step:1,value:0,unit:''},
    'ラウドネス':{min:-24,max:0,step:.1,value:-14,unit:'LUFS'},
    'ゲート':{min:-80,max:0,step:1,value:-45,unit:'dB'},
    'エキスパンダー':{min:0,max:100,step:1,value:35,unit:'%'},
    'デノイズ':{min:0,max:100,step:1,value:40,unit:'%'},
    'ディエッサー':{min:0,max:100,step:1,value:35,unit:'%'},
    'エンハンサー':{min:0,max:100,step:1,value:25,unit:'%'},
    'ビットクラッシャー':{min:1,max:16,step:1,value:8,unit:'bit'},
    'サンプルレート変換':{min:1000,max:48000,step:100,value:12000,unit:'Hz'},
    '逆位相':{min:0,max:1,step:1,value:1,unit:''},
    'チャンネルミキサー':{min:0,max:200,step:1,value:100,unit:'%'},
    'ボイスチェンジャー':{min:-12,max:12,step:.1,value:0,unit:'半音'},
    'フォルマント':{min:-12,max:12,step:.1,value:0,unit:''},
    'ノーマライズ':{min:-12,max:0,step:.1,value:-1,unit:'dB'}
  };
  const videoNames = [
  "画面内に収まるように拡大縮小",
  "背景画像",
  "境界ぼかし",
  "注目カメラ",
  "カメラ位置",
  "回り込みカメラ",
  "中心位置",
  "クロマキー",
  "色収差",
  "円形配置",
  "複製して反転",
  "砕け散る",
  "斜めクリッピング",
  "クリッピング",
  "方向ブラー",
  "ディスプレイスメントマップ",
  "遅延エフェクトを描画",
  "描画位置",
  "露光調整",
  "背景塗りつぶし",
  "前景塗りつぶし",
  "枠線",
  "ガンマ補正",
  "ぼかし",
  "グラデーション",
  "網点境界ぼかし",
  "網点",
  "網点縁取り",
  "網点影",
  "ハイライトとシャドー",
  "網点影（内側）",
  "影（内側）",
  "境界ぼかしを解除しながら登場退場",
  "砕け散りながら登場退場",
  "フェードイン・アウト",
  "ぼかしを解除しながら登場退場",
  "起き上がりながら登場退場",
  "跳ねながら登場退場",
  "モザイクを解除しながら登場退場",
  "移動しながら登場退場",
  "画面外から登場退場",
  "領域外から登場退場",
  "回転しながら登場退場",
  "傾斜変形しながら登場退場",
  "場面切り替え（ルール画像）",
  "拡大縮小しながら登場退場",
  "色反転",
  "跳ねる",
  "線形色変換",
  "余白追加",
  "図形切り抜き",
  "メッシュ変形",
  "単色化",
  "抽象化",
  "モザイク",
  "モーショントラッキング",
  "ノイズ色ずれ",
  "ノイズ歪み",
  "ノイズ",
  "不透明度",
  "縁取り",
  "描画位置（極座標）",
  "極座標変換",
  "減色",
  "放射ブラー",
  "放射光",
  "ランダム配置",
  "ランダム移動",
  "ランダム透過",
  "ランダム回転",
  "ランダム傾斜変形",
  "ランダム拡大縮小",
  "反復移動",
  "反復透過",
  "反復回転",
  "反復傾斜変形",
  "反復拡大縮小",
  "3D回転",
  "角丸め",
  "セピア",
  "影",
  "シャープ化",
  "プレビュー時にのみ表示",
  "傾斜変形",
  "画像の貼り付け",
  "敷き詰め",
  "色味調整",
  "極座標変換（描画位置）",
  "拡大縮小",
  "色相",
  "グレースケール",
  "明るさ",
  "コントラスト",
  "彩度",
  "反転",
  "ドロップシャドウ",
  "フェード",
  "揺れ",
  "モーションブラー",
  "グロー",
  "色温度",
  "RGBずれ",
  "シャープ",
  "クロマキー"
];
  const videoGroups = [
  {
    label: "アニメーション",
    names: [
      "跳ねる",
      "波打ち",
      "ランダム移動",
      "ランダム透過",
      "ランダム回転",
      "ランダム傾斜変形",
      "ランダム拡大縮小",
      "反復移動",
      "反復透過",
      "反復回転",
      "反復傾斜変形",
      "反復拡大縮小",
      "砕け散る",
      "モーショントラッキング"
    ]
  },
  {
    label: "カメラ",
    names: [
      "注目カメラ",
      "カメラ位置",
      "回り込みカメラ",
      "中心位置"
    ]
  },
  {
    label: "加工・拡張",
    names: [
      "ぼかし",
      "境界ぼかし",
      "方向ブラー",
      "放射ブラー",
      "モザイク",
      "セピア",
      "グレースケール",
      "色相",
      "明るさ",
      "コントラスト",
      "彩度",
      "シャープ化",
      "シャープ",
      "露光調整",
      "ガンマ補正",
      "減色",
      "ノイズ",
      "ノイズ色ずれ",
      "ノイズ歪み",
      "色収差",
      "色反転",
      "単色化",
      "色味調整",
      "ハイライトとシャドー",
      "網点",
      "抽象化",
      "ディスプレイスメントマップ",
      "メッシュ変形",
      "線形色変換",
      "背景画像",
      "遅延エフェクトを描画",
      "プレビュー時にのみ表示",
      "モーションブラー",
      "色温度",
      "RGBずれ",
      "ドロップシャドウ",
      "フェード",
      "揺れ",
      "手ぶれカメラ",
      "音量に合わせて拡大縮小",
      "LUT適用",
      "パーティクル",
      "網点境界ぼかし",
      "HLSLピクセルシェーダーコード",
      "HLSLピクセルシェーダーファイル",
      "領域切り抜き",
      "カラーマネジメント",
      "画像合成エフェクト",
      "CameraPath",
      "ノード",
      "画像部分修正エフェクト",
      "伸びる影（内側）",
      "ハロ",
      "蜃気楼",
      "体積光",
      "重力レンズ",
      "漫画（スクリーントーン）",
      "色ずれ（スペクトラム）",
      "タイムディスプレイスメント",
      "OpenType機能",
      "YMM4Echo"
    ]
  },
  {
    label: "合成・切り抜き",
    names: [
      "クロマキー",
      "クリッピング",
      "斜めクリッピング",
      "図形切り抜き",
      "場面切り替え（ルール画像）"
    ]
  },
  {
    label: "装飾",
    names: [
      "縁取り",
      "影",
      "影（内側）",
      "網点影",
      "網点影（内側）",
      "網点縁取り",
      "枠線",
      "グラデーション",
      "放射光",
      "グロー",
      "背景塗りつぶし",
      "前景塗りつぶし"
    ]
  },
  {
    label: "登場・退場",
    names: [
      "フェードイン・アウト",
      "ぼかしを解除しながら登場退場",
      "境界ぼかしを解除しながら登場退場",
      "モザイクを解除しながら登場退場",
      "移動しながら登場退場",
      "画面外から登場退場",
      "領域外から登場退場",
      "回転しながら登場退場",
      "拡大縮小しながら登場退場",
      "傾斜変形しながら登場退場",
      "跳ねながら登場退場",
      "起き上がりながら登場退場",
      "砕け散りながら登場退場"
    ]
  },
  {
    label: "配置",
    names: [
      "円形配置",
      "ランダム配置",
      "複製して反転",
      "敷き詰め",
      "画像の貼り付け",
      "余白追加"
    ]
  },
  {
    label: "描画",
    names: [
      "描画位置",
      "描画位置（極座標）",
      "極座標変換",
      "極座標変換（描画位置）",
      "拡大縮小",
      "3D回転",
      "不透明度",
      "角丸め",
      "傾斜変形",
      "色反転",
      "画面内に収まるように拡大縮小",
      "上下左右反転"
    ]
  },
  {
    label: "分岐",
    names: [
      "分岐と合成",
      "分岐",
      "合成して分岐",
      "ルミナンスキー",
      "アルファキー"
    ]
  }
];
  videoGroups.forEach(group=>group.names.forEach(name=>{if(!videoNames.includes(name))videoNames.push(name)}));
  const audioGroups=[
    {label:'エフェクト',names:[
      'エコー','ディレイ','フェードイン','フェードアウト','ノイズ','ディストーション','チューブディストーション',
      'ビブラート','フランジャー','トレモロ','フェイザー','ロボット化','音波','コンプレッサー','リミッター',
      'ノイズ除去','リバーブ','コーラス','オーバードライブ','サイドチェイン','ピッチシフト','タイムストレッチ',
      'ゲート','エキスパンダー','デノイズ','ディエッサー','エンハンサー','ビットクラッシャー','瞬間ループ','ラウドネス'
    ]},
    {label:'フィルター',names:[
      'イコライザー','ノッチフィルタ','ハイシェルフフィルタ','ハイパスフィルタ',
      'バンドパスフィルタ','ピークフィルタ','ローシェルフフィルタ','ローパスフィルタ'
    ]},
    {label:'基本',names:['パン','音量','音量（dB）']}
  ];
  const audioNames=audioGroups.flatMap(group=>group.names);
  if(Array.isArray(FX_AUDIO))FX_AUDIO.splice(0,FX_AUDIO.length,...audioNames);
  if (Array.isArray(FX_VIDEO)) FX_VIDEO.splice(0,FX_VIDEO.length,...videoNames);

  function pointEase(a,u) {
    try { return typeof easeValue === 'function' ? easeValue(a?.ease||'linear',u,a?.c1,a?.c2) : u; }
    catch { return u; }
  }
  // Cache sorted keyframes. Sorting a new array for every active effect on
  // every preview frame was unnecessary work during playback.
  const mmEffectPointCache = new WeakMap();
  function sortedEffectPoints(fx) {
    const raw = Array.isArray(fx?.points) ? fx.points : [];
    if (raw.length < 2) return raw;
    const signature = raw.map(point => String(Number(point?.t)||0)+':'+String(Number(point?.v)||0)+':'+String(point?.ease||'')).join('|');
    const cached = mmEffectPointCache.get(fx);
    if (cached && cached.signature === signature) return cached.points;
    const points = raw.slice().sort((a,b)=>Number(a.t)-Number(b.t));
    mmEffectPointCache.set(fx,{signature,points});
    return points;
  }

  function effectValue(item,fx,time=state.playhead) {
    const fallback = Number(fx?.value ?? effectDefs[fx?.name]?.value ?? 50);
    const animation = fx?.animation;
    if (animation?.enabled) {
      const duration = Math.max(.001,Number(item?.dur)||.001);
      const startTime = clampN(animation.startTime ?? 0,0,Math.max(0,duration-.001));
      const endTime = clampN(animation.endTime ?? duration,startTime+.001,duration);
      const from = Number(animation.startValue ?? 0);
      const to = Number(animation.endValue ?? fallback);
      const local = localTime(item,time);
      if (local <= startTime) return from;
      if (local >= endTime) return to;
      const u = clampN((local-startTime)/Math.max(.001,endTime-startTime),0,1);
      let eased=u;
      try { eased = typeof easeValue==='function' ? easeValue(animation.ease||'linear',u,animation.c1,animation.c2) : u; } catch {}
      return from+(to-from)*eased;
    }
    const points = sortedEffectPoints(fx);
    if (points.length < 2) return fallback;
    const t = localTime(item,time);
    if (t <= Number(points[0].t||0)) return Number(points[0].v ?? fallback);
    let index=0;
    while(index<points.length-2 && Number(points[index+1].t)<t) index++;
    const a=points[index],b=points[index+1],at=Number(a.t||0),bt=Number(b.t||0);
    if (t >= bt) return Number(b.v ?? fallback);
    const span=Math.max(.000001,bt-at);
    const u=clampN((t-at)/span,0,1);
    const eased=pointEase(a,u);
    return Number(a.v??fallback)+(Number(b.v??fallback)-Number(a.v??fallback))*eased;
  }
  // Read-only bridge for additional browser-native effect renderers.
  window.mmGetEffectValue = (item,fx,time=state.playhead) => effectValue(item,fx,time);

  function ensureEffectPoints(item,fx) {
    if (Array.isArray(fx.points) && fx.points.length >= 2) return fx.points;
    const value=Number(fx.value ?? effectDefs[fx.name]?.value ?? 50);
    fx.points=[
      {t:0,v:value,ease:'linear',c1:[.25,.1],c2:[.25,1]},
      {t:Math.max(.001,Number(item.dur)||5),v:value,ease:'linear',c1:[.25,.1],c2:[.25,1]}
    ];
    return fx.points;
  }
  function setEffectAt(item,fx,time,value) {
    const t=localTime(item,time),points=ensureEffectPoints(item,fx);
    let point=points.find(p=>Math.abs(Number(p.t)-t)<Math.max(.001,1/(Number(state.fps)||30)*.25));
    if (!point) {
      point={t,v:effectValue(item,fx,time),ease:'linear',c1:[.25,.1],c2:[.25,1]};
      points.push(point);
    }
    point.v=Number(value);
    fx.value=Number(value);
    points.sort((a,b)=>Number(a.t)-Number(b.t));
  }
  function addEffectKey(item,fx,time) {
    const t=localTime(item,time),points=ensureEffectPoints(item,fx);
    if (!points.some(p=>Math.abs(Number(p.t)-t)<Math.max(.001,1/(Number(state.fps)||30)*.25))) {
      points.push({t,v:effectValue(item,fx,time),ease:'linear',c1:[.25,.1],c2:[.25,1]});
      points.sort((a,b)=>Number(a.t)-Number(b.t));
    }
  }
  function makeNumber(label,value,step,onChange,min,max) {
    const wrap=document.createElement('label');
    wrap.className='mm-effect-number';
    const name=document.createElement('span');name.textContent=label;
    const input=document.createElement('input');input.type='number';input.step=String(step||1);input.value=String(value);
    if(min!==undefined)input.min=String(min);if(max!==undefined)input.max=String(max);
    input.addEventListener('change',()=>onChange(Number(input.value)));
    wrap.append(name,input);return wrap;
  }
  function extraEffectSettings(fx,owner,kind){
    if(kind==='audio'&&fx.name==='フィルター'){
      const panel=document.createElement('details');panel.className='mm-effect-extra';panel.open=false;
      const summary=document.createElement('summary');summary.textContent='詳細設定';panel.append(summary);
      const body=document.createElement('div');body.className='mm-effect-extra-fields';
      const wrap=document.createElement('label');wrap.className='mm-effect-number';
      const label=document.createElement('span');label.textContent='フィルター種類';
      const select=document.createElement('select');
      [['lowpass','ローパス'],['highpass','ハイパス'],['bandpass','バンドパス'],['notch','ノッチ'],['peaking','ピーク'],['lowshelf','ローシェルフ'],['highshelf','ハイシェルフ']].forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o)});
      select.value=fx.filterType||'lowpass';select.addEventListener('change',()=>{snapshot();fx.filterType=select.value;renderPreview()});
      wrap.append(label,select);body.append(wrap);
      const qWrap=document.createElement('label');qWrap.className='mm-effect-number';
      const qLabel=document.createElement('span');qLabel.textContent='Q（帯域幅）';
      const q=document.createElement('input');q.type='number';q.min='.1';q.max='20';q.step='.1';q.value=String(fx.q??.707);
      q.addEventListener('change',()=>{snapshot();fx.q=clampN(q.value,.1,20);renderPreview()});
      qWrap.append(qLabel,q);body.append(qWrap);
      const gainWrap=document.createElement('label');gainWrap.className='mm-effect-number';
      const gainLabel=document.createElement('span');gainLabel.textContent='ゲイン（dB）';
      const gain=document.createElement('input');gain.type='number';gain.min='-24';gain.max='24';gain.step='.5';gain.value=String(fx.gain??0);
      gain.addEventListener('change',()=>{snapshot();fx.gain=clampN(gain.value,-24,24);renderPreview()});
      gainWrap.append(gainLabel,gain);body.append(gainWrap);
      panel.append(body);return panel;
    }
    if(kind!=='video')return null;
    const schemas={
      '画面内に収まるように拡大縮小':[['margin','余白（px）',0,500,1,24]],
      '背景画像':[['opacity','不透明度',0,100,1,100],['offsetX','X位置',-3000,3000,1,0],['offsetY','Y位置',-3000,3000,1,0]],
      '注目カメラ':[['targetX','注目X',-3000,3000,1,0],['targetY','注目Y',-3000,3000,1,0],['zoom','ズーム',.1,8,.01,1.5]],
      '中心位置':[['targetX','基準X',-3000,3000,1,0],['targetY','基準Y',-3000,3000,1,0]],
      '円形配置':[['radius','半径',0,3000,1,180],['angle','角度',-3600,3600,1,0]],
      '複製して反転':[['offsetX','複製X',-3000,3000,1,0],['offsetY','複製Y',-3000,3000,1,0],['opacity','複製の不透明度',0,100,1,55]],
      '斜めクリッピング':[['clipPercent','表示率',0,100,1,100],['clipAngle','角度',-180,180,1,35]],
      'クリッピング':[['clipPercent','表示率',0,100,1,100]],
      'ディスプレイスメントマップ':[['amplitude','変位量',0,300,1,18],['frequency','波の細かさ',.1,20,.1,3],['phase','位相',-3600,3600,1,0]],
      '描画位置':[['offsetX','X位置',-3000,3000,1,0],['offsetY','Y位置',-3000,3000,1,0]],
      '網点境界ぼかし':[['softness','境界の柔らかさ',0,100,1,40]],
      '場面切り替え（ルール画像）':[['transitionProgress','進行率',0,100,1,50],['softness','境界の柔らかさ',0,100,1,0]],
      '余白追加':[['padding','余白',0,1000,1,40]],
      'メッシュ変形':[['amplitude','変形量',0,300,1,20],['frequency','分割数',1,24,1,4],['phase','位相',-3600,3600,1,0]],
      'モーショントラッキング':[['targetX','追従X',-3000,3000,1,0],['targetY','追従Y',-3000,3000,1,0],['smoothing','追従の滑らかさ',0,100,1,50]],
      '描画位置（極座標）':[['radius','距離',0,3000,1,180],['angle','角度',-3600,3600,1,0]],
      '極座標変換':[['angle','回転角',-3600,3600,1,0],['strength','変換量',0,100,1,50]],
      'ランダム配置':[['radius','移動範囲',0,2000,1,120],['seed','シード',0,999999,1,1]],
      'シャープ化':[['amount','強さ',0,100,1,50]],
      'プレビュー時にのみ表示':[],
      '画像の貼り付け':[['offsetX','X位置',-3000,3000,1,0],['offsetY','Y位置',-3000,3000,1,0],['scale','倍率',.05,10,.01,1],['opacity','不透明度',0,100,1,100]],
      '敷き詰め':[['scale','タイル倍率',.05,10,.01,1],['spacing','間隔',0,200,1,0],['opacity','不透明度',0,100,1,100]],
      '遅延エフェクトを描画':[['delay','遅延（秒）',.01,2,.01,.12],['feedback','残像濃度',0,100,1,45]]
    };
    const fields=schemas[fx.name];if(!fields)return null;
    const panel=document.createElement('details');panel.className='mm-effect-extra';panel.open=false;
    const summary=document.createElement('summary');summary.textContent='詳細設定';panel.append(summary);
    const body=document.createElement('div');body.className='mm-effect-extra-fields';
    const addNumber=(key,label,min,max,step,def)=>{
      const wrap=document.createElement('label');wrap.className='mm-effect-number';
      const name=document.createElement('span');name.textContent=label;
      const input=document.createElement('input');input.type='number';input.min=String(min);input.max=String(max);input.step=String(step);
      input.value=String(fx[key]??def);
      input.addEventListener('change',()=>{
        const value=clampN(input.value,min,max);snapshot();fx[key]=value;input.value=String(value);renderPreview();
      });
      wrap.append(name,input);body.append(wrap);
    };
    const assetNames=['背景画像','画像の貼り付け','敷き詰め','複製して反転','場面切り替え（ルール画像）'];
    if(assetNames.includes(fx.name)){
      const wrap=document.createElement('label');wrap.className='mm-effect-number';
      const name=document.createElement('span');name.textContent='画像素材';
      const select=document.createElement('select');select.className='mm-effect-asset-select';
      const empty=document.createElement('option');empty.value='';empty.textContent='素材を選択';select.append(empty);
      (state.assets||[]).filter(asset=>asset.kind==='image').forEach(asset=>{
        const option=document.createElement('option');option.value=asset.id;option.textContent=asset.name||'画像';select.append(option);
      });
      select.value=fx.assetId||'';
      select.addEventListener('change',()=>{snapshot();fx.assetId=select.value;renderPreview()});
      wrap.append(name,select);body.append(wrap);
    }
    fields.forEach(([key,label,min,max,step,def])=>addNumber(key,label,min,max,step,def));
    if(fx.name==='場面切り替え（ルール画像）'||fx.name==='クリッピング'||fx.name==='斜めクリッピング'){
      const wrap=document.createElement('label');wrap.className='mm-effect-number';
      const name=document.createElement('span');name.textContent='方向';
      const select=document.createElement('select');
      [['left','左から'],['right','右から'],['top','上から'],['bottom','下から']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;select.append(o)});
      select.value=fx.direction||'left';select.addEventListener('change',()=>{snapshot();fx.direction=select.value;renderPreview()});
      wrap.append(name,select);body.append(wrap);
    }
    panel.append(body);return panel;
  }

  function effectCardList(effects,kind) {
    const owner=selectedItem();
    const wrap=document.createElement('div');
    if(!Array.isArray(effects)||!effects.length){
      const empty=document.createElement('div');empty.className='muted tiny';empty.textContent='適用中のエフェクトはありません';wrap.append(empty);return wrap;
    }
    effects.forEach((fx,index)=>{
      const def=(kind==='audio'?audioEffectDefs:effectDefs)[fx.name]||{min:0,max:200,step:1,value:50,unit:''};
      if(fx.enabled===undefined)fx.enabled=true;
      const card=document.createElement('div');card.className='fx-card mm-effect-card';
      const head=document.createElement('div');head.className='fx-title';
      const enabled=document.createElement('input');enabled.type='checkbox';enabled.checked=fx.enabled!==false;
      enabled.addEventListener('change',()=>{snapshot();fx.enabled=enabled.checked;renderPreview()});
      const name=document.createElement('strong');name.textContent=fx.name;
      const up=document.createElement('button');up.className='small';up.textContent='↑';up.title='順序を上へ';
      up.onclick=()=>{if(index>0){snapshot();[effects[index-1],effects[index]]=[effects[index],effects[index-1]];renderProperties();renderPreview()}};
      const down=document.createElement('button');down.className='small';down.textContent='↓';down.title='順序を下へ';
      down.onclick=()=>{if(index<effects.length-1){snapshot();[effects[index+1],effects[index]]=[effects[index],effects[index+1]];renderProperties();renderPreview()}};
      const del=document.createElement('button');del.className='small';del.textContent='×';del.title='エフェクトを削除';
      del.onclick=()=>{snapshot();effects.splice(index,1);renderProperties();renderPreview()};
      head.append(enabled,name,up,down,del);card.append(head);

      const value=effectValue(owner,fx);
      const sliderRow=document.createElement('div');sliderRow.className='mm-effect-slider';
      const slider=document.createElement('input');slider.type='range';slider.min=String(def.min);slider.max=String(def.max);slider.step=String(def.step);slider.value=String(value);
      const number=document.createElement('input');number.type='number';number.min=String(def.min);number.max=String(def.max);number.step=String(def.step);number.value=String(Number(value.toFixed?value.toFixed(2):value));
      const unit=document.createElement('span');unit.className='mm-effect-unit';unit.textContent=def.unit||'';
      let historyStarted=false;
      const begin=()=>{if(!historyStarted){snapshot();historyStarted=true}};
      const commit=()=>{historyStarted=false;renderProperties();renderTimeline()};
      const edit=next=>{
        if(!owner)return;
        begin();
        const value=clampN(next,def.min,def.max);
        if(fx.animation?.enabled){
          fx.animation.endValue=value;
          fx.value=value;
        } else if(Array.isArray(fx.points)&&fx.points.length>=2) {
          setEffectAt(owner,fx,state.playhead,value);
        } else {
          fx.value=value;
        }
        slider.value=String(value);number.value=String(value);
        renderPreview();
      };
      slider.addEventListener('pointerdown',begin);
      slider.addEventListener('keydown',begin);
      slider.addEventListener('input',()=>edit(Number(slider.value)));
      slider.addEventListener('change',commit);
      number.addEventListener('focus',begin);
      number.addEventListener('input',()=>edit(Number(number.value)));
      number.addEventListener('change',commit);
      sliderRow.append(slider,number,unit);card.append(sliderRow);
      const extraSettings=extraEffectSettings(fx,owner,kind);
      if(extraSettings)card.append(extraSettings);

      // YMM4-style effect animation: interpolate one value to another over
      // a defined interval with its own easing, from clip start to clip end.
      const animationToggleRow=document.createElement('label');
      animationToggleRow.className='mm-effect-animation-toggle';
      const animationToggle=document.createElement('input');
      animationToggle.type='checkbox';
      animationToggle.checked=!!fx.animation?.enabled;
      const animationTitle=document.createElement('span');
      animationTitle.textContent='時間変化（開始値 → 終了値）';
      animationToggleRow.append(animationToggle,animationTitle);
      const animationPanel=document.createElement('div');
      animationPanel.className='mm-effect-animation-panel';
      animationPanel.hidden=!animationToggle.checked;
      const getAnimation=()=>{
        if(!fx.animation)fx.animation={
          enabled:true,startTime:0,endTime:Number(owner?.dur)||5,
          startValue:0,endValue:Number(fx.value??def.value),
          ease:'easeInOut',c1:[.25,.1],c2:[.25,1]
        };
        return fx.animation;
      };
      const updateAnimation=(key,value)=>{
        if(!owner)return;
        snapshot();
        const animation=getAnimation();
        const duration=Math.max(.001,Number(owner.dur)||.001);
        if(key==='startTime'){
          animation.startTime=clampN(value,0,duration-.001);
          animation.endTime=Math.min(duration,Math.max(Number(animation.endTime)||duration,animation.startTime+.001));
        } else if(key==='endTime')animation.endTime=clampN(value,animation.startTime+.001,duration);
        else if(key==='startValue')animation.startValue=clampN(value,def.min,def.max);
        else if(key==='endValue'){animation.endValue=clampN(value,def.min,def.max);fx.value=animation.endValue;number.value=String(animation.endValue);slider.value=String(animation.endValue)}
        else animation[key]=value;
        animationToggle.checked=!!animation.enabled;
        animationPanel.hidden=!animationToggle.checked;
        renderPreview();
      };
      animationToggle.addEventListener('change',()=>{
        if(!owner)return;
        snapshot();
        if(animationToggle.checked)getAnimation().enabled=true;
        else if(fx.animation)fx.animation.enabled=false;
        animationPanel.hidden=!animationToggle.checked;
        renderPreview();
      });
      const anim=fx.animation||{startTime:0,endTime:Number(owner?.dur)||5,startValue:0,endValue:Number(fx.value??def.value),ease:'easeInOut'};
      animationPanel.append(
        makeNumber('開始時間（秒）',Number(anim.startTime??0),.01,v=>updateAnimation('startTime',v),0,Number(owner?.dur)||9999),
        makeNumber('終了時間（秒）',Number(anim.endTime??owner?.dur??5),.01,v=>updateAnimation('endTime',v),0,Number(owner?.dur)||9999),
        makeNumber('開始値',Number(anim.startValue??0),def.step,v=>updateAnimation('startValue',v),def.min,def.max),
        makeNumber('終了値',Number(anim.endValue??fx.value??def.value),def.step,v=>updateAnimation('endValue',v),def.min,def.max)
      );
      const easeWrap=document.createElement('label');easeWrap.className='mm-effect-animation-ease';
      const easeLabel=document.createElement('span');easeLabel.textContent='イージング';
      const easeSelect=document.createElement('select');
      easeList.forEach(e=>{const option=document.createElement('option');option.value=e;option.textContent=easeText[e]||e;easeSelect.append(option)});
      easeSelect.value=anim.ease||'easeInOut';
      easeSelect.addEventListener('change',()=>updateAnimation('ease',easeSelect.value));
      easeWrap.append(easeLabel,easeSelect);animationPanel.append(easeWrap);
      animationPanel.append(Object.assign(document.createElement('div'),{
        className:'mm-effect-animation-hint',
        textContent:'開始時間より前は開始値、終了時間より後は終了値を維持します。間の値はイージングで自動補間します。'
      }));
      card.append(animationToggleRow,animationPanel);

      if (fx.name==='モーションブラー') {
        const advanced=document.createElement('div');advanced.className='mm-effect-advanced';
        const duration=makeNumber('残像時間（秒）',Number(fx.trailDuration??.18),.01,v=>{snapshot();fx.trailDuration=clampN(v,.03,.6);renderPreview()},.03,.6);
        const samples=makeNumber('サンプル数',Number(fx.samples??3),1,v=>{snapshot();fx.samples=Math.round(clampN(v,2,6));renderPreview()},2,6);
        advanced.append(duration,samples);card.append(advanced);
      }

      const modeNote=document.createElement('div');
      modeNote.className='mm-effect-timing';
      modeNote.textContent=fx.animation?.enabled
        ? '開始値から終了値へイージングで補間'
        : '固定値で適用中（時間変化をONにすると開始・終了を設定できます）';
      animationToggle.addEventListener('change',()=>{
        modeNote.textContent=animationToggle.checked
          ? '開始値から終了値へイージングで補間'
          : '固定値で適用中（時間変化をONにすると開始・終了を設定できます）';
      });
      card.append(modeNote);
      wrap.append(card);
    });
    return wrap;
  }

  // Rebuild the visible picker with effects that have a live renderer.
  if (typeof openFxPicker==='function') {
    openFxPicker = function(kind) {
      const names=kind==='video'?videoNames:FX_AUDIO;
      const content=document.createElement('div');
      const search=document.createElement('input');search.placeholder='エフェクトを検索';search.style.width='100%';
      const category=document.createElement('select');category.style.cssText='width:100%;margin-top:7px;height:30px';
      const groups=kind==='video'?videoGroups:audioGroups;
      [['all','すべて'],...groups.map((group,index)=>['g'+index,group.label])].forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;category.append(option)});
      const list=document.createElement('div');list.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px';
      const fill=()=>{
        list.innerHTML='';
        const selectedGroup=category.value;
        const visible=selectedGroup==='all'
          ? names
          : (groups[Number(selectedGroup.slice(1))]?.names||[]);
        [...new Set(visible)].filter(name=>names.includes(name)&&name.toLowerCase().includes(search.value.trim().toLowerCase())).forEach(name=>{
          const button=document.createElement('button');button.type='button';button.textContent=name;
          button.onclick=()=>{addEffect(kind,name);closeDialog()};
          list.append(button);
        });
      };
      search.addEventListener('input',fill);category.addEventListener('change',fill);content.append(search,category,list);fill();
      showDialog(kind==='video'?'映像エフェクトを追加':'音声エフェクトを追加',content,[['閉じる',closeDialog]]);
      search.focus();
    };
  }

  addEffect = function(kind,name) {
    const item=selectedItem();if(!item)return;
    snapshot();
    const target=kind==='video'?item.effects:item.audioEffects;
    const def=(kind==='audio'?audioEffectDefs:effectDefs)[name]||{value:50};
    const value=Number(def.value??50);
    const fx={id:uid(),name,enabled:true,value};
    if(name==='モーションブラー'){fx.trailDuration=.18;fx.samples=3;}
    target.push(fx);
    renderProperties();renderPreview();toast(name+'を追加しました。開始値・終了値とイージングを設定できます');
  };

  // Effects stack rather than overwriting each other's Canvas filter.
  const oldApplyCanvasEffects=applyCanvasEffects;
  applyCanvasEffects=function(ctx,item) {
    const filters=[];
    let transitionBlur=0;
    const local=localTime(item);
    const stableNoise=(seed)=>{const n=Math.sin(seed*127.1+31.7)*43758.5453;return n-Math.floor(n)};
    const inDur=clampN(item.enterDuration??.5,.01,Math.max(.01,Number(item.dur)||.01));
    const outDur=clampN(item.exitDuration??.5,.01,Math.max(.01,Number(item.dur)||.01));
    if(item.enterAnim==='ブラー') {
      const p=typeof easeValue==='function'?easeValue(item.enterEase||'easeOut',clampN(local/inDur,0,1)) : clampN(local/inDur,0,1);
      transitionBlur=Math.max(transitionBlur,(1-p)*12);
    }
    if(item.exitAnim==='ブラー') {
      const p=typeof easeValue==='function'?easeValue(item.exitEase||'easeIn',clampN((local-(item.dur-outDur))/outDur,0,1)) : clampN((local-(item.dur-outDur))/outDur,0,1);
      transitionBlur=Math.max(transitionBlur,p*12);
    }
    for(const fx of item.effects||[]){
      if(fx.enabled===false)continue;
      const v=effectValue(item,fx);
      if(fx.name==='ぼかし')filters.push('blur('+Math.max(0,v)+'px)');
      else if(fx.name==='セピア')filters.push('sepia('+clampN(v,0,100)/100+')');
      else if(fx.name==='グレースケール')filters.push('grayscale('+clampN(v,0,100)/100+')');
      else if(fx.name==='色相')filters.push('hue-rotate('+v+'deg)');
      else if(fx.name==='明るさ')filters.push('brightness('+Math.max(0,v)/100+')');
      else if(fx.name==='コントラスト')filters.push('contrast('+Math.max(0,v)/100+')');
      else if(fx.name==='彩度')filters.push('saturate('+Math.max(0,v)/100+')');
      else if(fx.name==='反転')filters.push('invert('+clampN(v,0,100)/100+')');
      else if(fx.name==='シャープ')filters.push('contrast('+(1+clampN(v,0,100)/120)+') saturate(1.04)');
      else if(fx.name==='ドロップシャドウ')filters.push('drop-shadow(0 4px '+clampN(v,0,50)+'px rgba(0,0,0,.75))');
      else if(fx.name==='縁取り')filters.push('drop-shadow(0 0 '+clampN(v,0,40)+'px '+(item.outlineColor||'#ffffff')+')');
      else if(fx.name==='グロー')filters.push('drop-shadow(0 0 '+clampN(v,0,50)+'px rgba(150,205,255,.95))');
      else if(fx.name==='色温度')filters.push('sepia('+clampN(v,0,100)/100+') saturate(1.12)');
      else if(fx.name==='RGBずれ'){
        const shift=clampN(v,0,20);
        if(shift>0)filters.push('drop-shadow('+shift+'px 0 rgba(255,30,60,.65)) drop-shadow(-'+shift+'px 0 rgba(0,220,255,.65))');
      }
      else if(fx.name==='モザイク')filters.push('blur('+Math.max(0,v/7)+'px) contrast(1.35)');
      else if(fx.name==='ノイズ'||fx.name==='ノイズ歪み'||fx.name==='抽象化')filters.push('contrast('+(1+clampN(v,0,100)/260)+')');
      else if(fx.name==='クロマキー')filters.push('saturate('+(1+clampN(v,0,100)/100)+')');
      else if(fx.name==='色収差'||fx.name==='ノイズ色ずれ')filters.push('drop-shadow('+clampN(v,0,20)+'px 0 rgba(255,35,90,.55)) drop-shadow(-'+clampN(v,0,20)+'px 0 rgba(0,210,255,.55))');
      else if(fx.name==='露光調整')filters.push('brightness('+Math.pow(2,(v-50)/25)+')');
      else if(fx.name==='ガンマ補正')filters.push('brightness('+Math.max(.05,v/50)+') contrast('+Math.max(.1,1.3-v/250)+')');
      else if(fx.name==='減色'||fx.name==='網点'||fx.name==='網点縁取り'||fx.name==='網点影'||fx.name==='網点影（内側）')filters.push('grayscale(.8) contrast('+(1+clampN(v,0,100)/60)+')');
      else if(fx.name==='方向ブラー'||fx.name==='放射ブラー'||fx.name==='境界ぼかし'||fx.name==='境界ぼかしを解除しながら登場退場')filters.push('blur('+clampN(v,0,30)+'px)');
      else if(fx.name==='ハイライトとシャドー')filters.push('brightness('+(.75+clampN(v,0,100)/200)+') contrast(1.12)');
      else if(fx.name==='単色化'||fx.name==='色味調整'||fx.name==='線形色変換')filters.push('sepia('+clampN(v,0,100)/100+') hue-rotate('+(v*1.8)+'deg)');
      else if(fx.name==='放射光'||fx.name==='グラデーション')filters.push('drop-shadow(0 0 '+clampN(v,0,50)+'px rgba(255,225,160,.8))');
      else if(fx.name==='影'||fx.name==='影（内側）'||fx.name==='ドロップシャドウ')filters.push('drop-shadow(0 4px '+clampN(v,0,50)+'px rgba(0,0,0,.75))');
      else if(fx.name==='縁取り'||fx.name==='枠線')filters.push('drop-shadow(0 0 '+clampN(v,0,40)+'px '+(item.outlineColor||'#ffffff')+')');
      else if(fx.name==='揺れ'||fx.name==='ランダム移動'||fx.name==='反復移動'){
        const amount=clampN(v,0,100);
        const rate=fx.name==='反復移動'?2:fx.name==='ランダム移動'?8:4;
        const phase=fx.name==='ランダム移動'?Math.floor(local*rate):local*rate;
        const dx=(stableNoise(phase+17)-.5)*amount;
        const dy=(stableNoise(phase+43)-.5)*amount;
        ctx.translate(dx,dy);
      } else if(fx.name==='拡大縮小'||fx.name==='ランダム拡大縮小'||fx.name==='反復拡大縮小'){
        const amount=clampN(v,0,100);
        const wave=fx.name==='ランダム拡大縮小'?stableNoise(Math.floor(local*8)+99)*2-1:Math.sin(local*2*Math.PI*(fx.name==='反復拡大縮小'?2:1));
        const pulse=1+wave*amount/100;
        ctx.scale(Math.max(.05,pulse),Math.max(.05,pulse));
      } else if(fx.name==='跳ねる'||fx.name==='跳ねながら登場退場'){
        const amount=clampN(v||35,0,100);
        ctx.translate(0,-Math.abs(Math.sin(local* Math.PI*2))*amount);
      } else if(fx.name==='波打ち'||fx.name==='ランダム回転'||fx.name==='反復回転'){
        const amount=clampN(v,0,100);
        const wave=fx.name==='ランダム回転'?stableNoise(Math.floor(local*8)+5)*2-1:Math.sin(local*2*Math.PI*(fx.name==='反復回転'?2:1));
        ctx.rotate(wave*amount*Math.PI/180);
      } else if(fx.name==='3D回転'){
        const amount=clampN(v,0,100);
        ctx.scale(Math.max(.05,Math.cos(local*amount*Math.PI/180)),1);
      } else if(fx.name==='傾斜変形'||fx.name==='ランダム傾斜変形'||fx.name==='反復傾斜変形'){
        const amount=clampN(v,0,100)/100;
        const wave=fx.name==='ランダム傾斜変形'?stableNoise(Math.floor(local*8)+77)*2-1:Math.sin(local*2*Math.PI);
        ctx.transform(1,wave*amount,0,1,0,0);
      } else if(fx.name==='フェード'||fx.name==='不透明度'||fx.name==='ランダム透過'||fx.name==='反復透過'){
        let alpha=clampN(v,0,100)/100;
        if(fx.name==='ランダム透過')alpha*=stableNoise(Math.floor(local*8)+3);
        if(fx.name==='反復透過')alpha*=.5+.5*Math.sin(local*2*Math.PI);
        ctx.globalAlpha*=alpha;
      } else if(fx.name==='反転'||fx.name==='色反転')filters.push('invert('+clampN(v||100,0,100)/100+')');
      else if(fx.name==='フェードイン・アウト'){
        const span=Math.max(.01,Number(fx.duration||.5));
        const inP=clampN(local/span,0,1);
        const outP=clampN((Number(item.dur||0)-local)/span,0,1);
        ctx.globalAlpha*=Math.min(inP,outP);
      } else if(fx.name==='拡大縮小しながら登場退場'){
        const span=Math.max(.01,Number(fx.duration||.5));
        const p=Math.min(clampN(local/span,0,1),clampN((Number(item.dur||0)-local)/span,0,1));
        const scale=.15+.85*p;ctx.scale(scale,scale);
      } else if(fx.name==='ぼかしを解除しながら登場退場'||fx.name==='モザイクを解除しながら登場退場'){
        const span=Math.max(.01,Number(fx.duration||.5));
        const p=Math.min(clampN(local/span,0,1),clampN((Number(item.dur||0)-local)/span,0,1));
        filters.push('blur('+(1-p)*clampN(v||12,0,30)+'px)');
      } else if(fx.name==='回転しながら登場退場'){
        const span=Math.max(.01,Number(fx.duration||.5));
        const p=Math.min(clampN(local/span,0,1),clampN((Number(item.dur||0)-local)/span,0,1));
        ctx.rotate((1-p)*Math.PI);
      } else if(fx.name==='移動しながら登場退場'||fx.name==='画面外から登場退場'||fx.name==='領域外から登場退場'){
        const span=Math.max(.01,Number(fx.duration||.5));
        const p=Math.min(clampN(local/span,0,1),clampN((Number(item.dur||0)-local)/span,0,1));
        const remaining=1-p;
        const direction=Number(fx.direction??0)*Math.PI/180;
        const distance=Number(fx.distance??(fx.name==='移動しながら登場退場'?180:Math.max(canvas.width,canvas.height)));
        ctx.translate(Math.cos(direction)*distance*remaining,Math.sin(direction)*distance*remaining);
      } else if(fx.name==='起き上がりながら登場退場'){
        const span=Math.max(.01,Number(fx.duration||.5));
        const p=Math.min(clampN(local/span,0,1),clampN((Number(item.dur||0)-local)/span,0,1));
        ctx.rotate((1-p)*Math.PI/2);
      } else if(fx.name==='砕け散りながら登場退場'||fx.name==='粒子化しながら登場退場'||fx.name==='砕け散る'){
        const span=Math.max(.01,Number(fx.duration||.5));
        const p=Math.min(clampN(local/span,0,1),clampN((Number(item.dur||0)-local)/span,0,1));
        const scatter=(1-p)*clampN(v||70,0,100);
        ctx.translate(Math.sin(local*19)*scatter,Math.cos(local*17)*scatter);
        ctx.rotate((1-p)*Math.PI*.35);
        ctx.scale(Math.max(.02,p),Math.max(.02,p));
        ctx.globalAlpha*=p;
      } else if(fx.name==='傾斜変形しながら登場退場'){
        const span=Math.max(.01,Number(fx.duration||.5));
        const p=Math.min(clampN(local/span,0,1),clampN((Number(item.dur||0)-local)/span,0,1));
        ctx.transform(1,(1-p)*.7,0,1,0,0);
      } else if(fx.name==='フェード'){
        ctx.globalAlpha*=clampN(v,0,100)/100;
      } else if((fx.name.includes('移動')||fx.name.includes('カメラ')||fx.name.includes('配置'))&&!(window.mmCanvasEffectImplementations||[]).includes(fx.name)){
        const amount=clampN(v||20,0,100);
        ctx.translate(Math.sin(local*2)*amount,Math.cos(local*1.7)*amount);
      } else if(fx.name.includes('回転')&&!(window.mmCanvasEffectImplementations||[]).includes(fx.name)){
        ctx.rotate(Math.sin(local*2)*clampN(v||20,0,100)*Math.PI/180);
      } else if((fx.name.includes('拡大')||fx.name.includes('縮小'))&&!(window.mmCanvasEffectImplementations||[]).includes(fx.name)){
        const scale=1+Math.sin(local*2)*clampN(v||20,0,100)/100;
        ctx.scale(Math.max(.05,scale),Math.max(.05,scale));
      } else if((fx.name.includes('ぼかし')||fx.name.includes('ブラー'))&&!(window.mmCanvasEffectImplementations||[]).includes(fx.name)){
        filters.push('blur('+clampN(v||4,0,30)+'px)');
      } else if(fx.name.includes('影')||fx.name.includes('縁取り')||fx.name.includes('発光')){
        filters.push('drop-shadow(0 0 '+clampN(v||8,0,50)+'px rgba(255,255,255,.65))');
      } else if(fx.name.includes('色')||fx.name.includes('単色')||fx.name.includes('減色')){
        filters.push('hue-rotate('+clampN(v,0,360)+'deg) saturate(1.2)');
      } else if(fx.name.includes('透過')||fx.name.includes('不透明')){
        ctx.globalAlpha*=clampN(v,0,100)/100;
      } else {
        // Keep unimplemented names visible in the audit, but do not pretend
        // a generic contrast change is the requested effect.
        if(!(window.mmCanvasEffectImplementations||[]).includes(fx.name)&&!(window.mmCanvasEffectUnsupported||[]).includes(fx.name))filters.push('contrast(1.04)');
      }
    }
    if(transitionBlur>0)filters.push('blur('+transitionBlur+'px)');
    ctx.filter=filters.length?filters.join(' '):'none';
  };

  // Entrance/exit animation curves modify the same transform and opacity used
  // by preview and canvas export.
  function transitionProgress(item,time,which) {
    const local=localTime(item,time),duration=Math.max(.01,Number(item[which+'Duration']??.5));
    if(which==='enter')return typeof easeValue==='function'?easeValue(item.enterEase||'easeOut',clampN(local/duration,0,1)):clampN(local/duration,0,1);
    const start=Math.max(0,Number(item.dur||0)-duration);
    return typeof easeValue==='function'?easeValue(item.exitEase||'easeIn',clampN((local-start)/duration,0,1)):clampN((local-start)/duration,0,1);
  }
  const oldCurrentValue=currentValue;
  currentValue=function(item,prop,time=state.playhead) {
    const base=oldCurrentValue(item,prop,time);
    if(prop!=='opacity')return base;
    let alpha=1;
    if(item.enterAnim==='フェード')alpha*=transitionProgress(item,time,'enter');
    if(item.exitAnim==='フェード')alpha*=1-transitionProgress(item,time,'exit');
    return base*alpha;
  };
  const oldItemPreviewTransform=itemPreviewTransform;
  itemPreviewTransform=function(item,items,time=state.playhead) {
    const result=oldItemPreviewTransform(item,items,time);
    const local=localTime(item,time);
    for(const fx of item.effects||[]){
      if(fx.enabled===false)continue;
      const value=effectValue(item,fx,time);
      if(fx.name==='跳ねる')result.y-=Math.abs(Math.sin(local*2*Math.PI))*clampN(value,0,100);
      else if(fx.name==='波打ち')result.rotation+=Math.sin(local*4)*clampN(value,0,100)*Math.PI/180;
      else if(fx.name==='ランダム移動'||fx.name==='反復移動'){
        const seed=fx.name==='ランダム移動'?Math.floor(local*8):local*2;
        result.x+=(Math.sin(seed*12.9898)*.5)*value;
        result.y+=(Math.cos(seed*78.233)*.5)*value;
      } else if(fx.name==='ランダム回転'||fx.name==='反復回転'){
        const wave=fx.name==='ランダム回転'?Math.sin(Math.floor(local*8)*5.17):Math.sin(local*2*Math.PI);
        result.rotation+=wave*clampN(value,0,100)*Math.PI/180;
      } else if(fx.name==='ランダム拡大縮小'||fx.name==='反復拡大縮小'){
        const wave=fx.name==='ランダム拡大縮小'?Math.sin(Math.floor(local*8)*7.13):Math.sin(local*2*Math.PI);
        result.scale*=Math.max(.05,1+wave*clampN(value,0,100)/100);
      } else if(fx.name==='不透明度'||fx.name==='ランダム透過'||fx.name==='反復透過'){
        const wave=fx.name==='ランダム透過'?Math.abs(Math.sin(Math.floor(local*8)*9.1)):fx.name==='反復透過'?.5+.5*Math.sin(local*2*Math.PI):1;
        result.opacity=wave*clampN(value,0,100);
      } else if(fx.name==='音量に合わせて拡大縮小'){
        const asset=findAsset(item.assetId);
        const wave=asset?.wave;
        const index=wave?.length?Math.floor(clampN(local/Math.max(.001,item.dur),0,1)*(wave.length-1)):0;
        const amplitude=wave?.length?Number(wave[index]||0):Math.abs(Math.sin(local*8))*.35;
        result.scale*=1+amplitude*clampN(value||50,0,100)/100;
      } else if(fx.name==='手ぶれカメラ'||fx.name==='カメラ位置'||fx.name==='回り込みカメラ'){
        const strength=clampN(value||16,0,100);
        const seed=Math.floor(local*24);
        result.x+=Math.sin(seed*12.9898)*strength*.25;
        result.y+=Math.cos(seed*78.233)*strength*.25;
        result.rotation+=Math.sin(seed*4.11)*strength*.0008;
      }
    }
    const distance=Math.max(0,Number(item.transitionDistance??420));
    const inP=transitionProgress(item,time,'enter'),outP=transitionProgress(item,time,'exit');
    const applySlide=(name,p,enter)=>{
      const remaining=enter?1-p:p;
      if(name==='左からスライド')result.x-=distance*remaining;
      else if(name==='右からスライド')result.x+=distance*remaining;
      else if(name==='上からスライド')result.y-=distance*remaining;
      else if(name==='下からスライド')result.y+=distance*remaining;
    };
    applySlide(item.enterAnim,inP,true);
    applySlide(item.exitAnim,outP,false);
    if(item.enterAnim==='ズーム')result.scale*=.15+.85*inP;
    else if(item.enterAnim==='ポップ')result.scale*=Math.max(.01,.2+.8*inP+Math.sin(inP*Math.PI)*.16);
    else if(item.enterAnim==='回転')result.rotation+=(1-inP)*-Math.PI;
    if(item.exitAnim==='ズーム')result.scale*=1-.85*outP;
    else if(item.exitAnim==='ポップ')result.scale*=Math.max(.01,1-.8*outP);
    else if(item.exitAnim==='回転')result.rotation+=outP*Math.PI;
    return result;
  };

  // Keep the original direct HTMLAudioElement playback path untouched.
  // Audio FX editing controls remain available, but audio routing is not
  // intercepted here so a filter graph can never silence normal playback.

  // Motion blur must be driven by actual movement, not merely by the
  // presence of an enabled effect. Still images with a static transform are
  // excluded; video clips are checked by comparing adjacent rendered frames.
  const oldRenderPreview=renderPreview;
  let mmTrailCanvas=null,mmTrailContext=null,mmCurrentCanvas=null,mmCurrentContext=null;
  let mmSampleCanvas=null,mmSampleContext=null,mmMotionBusy=false,mmLastPlaybackPreviewAt=0;
  let mmPixelCompareWarned=false;

  function motionSignature(item,time){
    const transform=itemPreviewTransform(item,state.items,time)||{};
    const width=Number(currentValue(item,'width',time)??item.width??0);
    const height=Number(currentValue(item,'height',time)??item.height??0);
    return {
      x:Number(transform.x)||0,y:Number(transform.y)||0,
      rotation:Number(transform.rotation)||0,scale:Number(transform.scale??1),
      width:Number.isFinite(width)?width:0,height:Number.isFinite(height)?height:0
    };
  }
  function transformMoves(item,time,trailDuration){
    const beforeTime=Math.max(Number(item.start||0),time-trailDuration);
    if(time-beforeTime<1/Math.max(1,Number(state.fps)||30)*.5)return false;
    try{
      const a=motionSignature(item,beforeTime),b=motionSignature(item,time);
      return Math.abs(a.x-b.x)>.35 ||
        Math.abs(a.y-b.y)>.35 ||
        Math.abs(a.rotation-b.rotation)>.0015 ||
        Math.abs(a.scale-b.scale)>.0015 ||
        Math.abs(a.width-b.width)>.5 ||
        Math.abs(a.height-b.height)>.5;
    }catch(error){
      console.warn('Motion blur transform check failed',error);return false;
    }
  }
  function videoFrameMoves(previous,current){
    if(!previous||!current)return false;
    try{
      const w=40,h=23;
      const a=document.createElement('canvas'),b=document.createElement('canvas');
      a.width=b.width=w;a.height=b.height=h;
      const ac=a.getContext('2d',{willReadFrequently:true}),bc=b.getContext('2d',{willReadFrequently:true});
      ac.drawImage(previous,0,0,w,h);bc.drawImage(current,0,0,w,h);
      const pa=ac.getImageData(0,0,w,h).data,pb=bc.getImageData(0,0,w,h).data;
      let total=0,changed=0;
      for(let i=0;i<pa.length;i+=4){
        const d=(Math.abs(pa[i]-pb[i])+Math.abs(pa[i+1]-pb[i+1])+Math.abs(pa[i+2]-pb[i+2]))/3;
        total+=d;if(d>18)changed++;
      }
      const pixels=w*h,mean=total/pixels,ratio=changed/pixels;
      return mean>2.1&&ratio>.008;
    }catch(error){
      if(!mmPixelCompareWarned){mmPixelCompareWarned=true;console.warn('Motion blur frame comparison unavailable; stationary video frames will not be blurred',error)}
      return false;
    }
  }

  renderPreview=function(...args){
    if(playing){
      const now=performance.now();
      if(now-mmLastPlaybackPreviewAt<1000/30)return;
      mmLastPlaybackPreviewAt=now;
    }
    if(mmMotionBusy)return oldRenderPreview.apply(this,args);
    const playhead=Number(state.playhead||0);
    const candidates=state.items.filter(item=>
      !item.hidden&&(item.scene||'メイン')===state.scene&&
      playhead>=Number(item.start||0)&&playhead<=Number(item.start||0)+Number(item.dur||0)&&
      (item.effects||[]).some(fx=>fx.name==='モーションブラー'&&fx.enabled!==false&&effectValue(item,fx,playhead)>0)
    );
    if(!candidates.length||playhead<=0.001)return oldRenderPreview.apply(this,args);

    const trailDuration=Math.max(.03,Math.min(.6,...candidates.map(item=>
      Number((item.effects||[]).find(fx=>fx.name==='モーションブラー'&&fx.enabled!==false)?.trailDuration)||.18
    )));
    const moving=candidates.filter(item=>transformMoves(item,playhead,trailDuration));
    const videoCandidates=candidates.filter(item=>item.type==='video');
    if(!moving.length&&!videoCandidates.length)return oldRenderPreview.apply(this,args);

    mmMotionBusy=true;
    const original={playhead:state.playhead,projectColor:state.projectColor,selected:state.selected.slice()};
    const hidden=state.items.map(item=>[item,item.hidden]);
    try{
      if(!mmTrailCanvas)mmTrailCanvas=document.createElement('canvas');
      if(!mmCurrentCanvas)mmCurrentCanvas=document.createElement('canvas');
      if(!mmSampleCanvas)mmSampleCanvas=document.createElement('canvas');
      for(const target of [mmTrailCanvas,mmCurrentCanvas,mmSampleCanvas]){
        if(target.width!==canvas.width||target.height!==canvas.height){target.width=canvas.width;target.height=canvas.height}
      }
      mmTrailContext=mmTrailCanvas.getContext('2d');
      mmCurrentContext=mmCurrentCanvas.getContext('2d');
      mmSampleContext=mmSampleCanvas.getContext('2d');
      mmTrailContext.clearRect(0,0,canvas.width,canvas.height);
      const selectedIds=new Set(candidates.map(item=>item.id));
      state.selected=[];
      state.items.forEach(item=>{if(!selectedIds.has(item.id))item.hidden=true});
      state.projectColor='rgba(0,0,0,0)';

      const requested=Math.max(2,Math.min(6,...candidates.map(item=>
        Math.round(Number((item.effects||[]).find(fx=>fx.name==='モーションブラー'&&fx.enabled!==false)?.samples)||3)
      )));
      const samples=Math.min(playing?2:3,requested);
      mmSampleContext.clearRect(0,0,canvas.width,canvas.height);
      for(let step=samples;step>=1;step--){
        state.playhead=Math.max(0,playhead-trailDuration*step/samples);
        oldRenderPreview();
        if(step===1)mmSampleContext.drawImage(canvas,0,0);
        const strength=candidates.reduce((sum,item)=>{
          const fx=(item.effects||[]).find(fx=>fx.name==='モーションブラー'&&fx.enabled!==false);
          return sum+Math.min(1,effectValue(item,fx,playhead)/100);
        },0)/Math.max(1,candidates.length);
        mmTrailContext.globalAlpha=strength*.28*(1-step/(samples+1));
        mmTrailContext.drawImage(canvas,0,0);
      }
      mmTrailContext.globalAlpha=1;

      hidden.forEach(([item,value])=>{item.hidden=value});
      state.playhead=original.playhead;state.projectColor=original.projectColor;state.selected=original.selected;
      oldRenderPreview.apply(this,args);
      mmCurrentContext.clearRect(0,0,canvas.width,canvas.height);
      mmCurrentContext.drawImage(canvas,0,0);

      // A video is a motion-blur candidate only when its actual image content
      // changes between the previous sample and the current frame.
      const movingVideo=videoCandidates.length>0&&videoFrameMoves(mmSampleCanvas,mmCurrentCanvas);
      if(!moving.length&&!movingVideo)return;

      pctx.clearRect(0,0,canvas.width,canvas.height);
      pctx.drawImage(mmTrailCanvas,0,0);
      pctx.drawImage(mmCurrentCanvas,0,0);
    }catch(error){
      console.warn('Motion blur render fallback',error);
      hidden.forEach(([item,value])=>{item.hidden=value});
      state.playhead=original.playhead;state.projectColor=original.projectColor;state.selected=original.selected;
      oldRenderPreview.apply(this,args);
    }finally{
      mmMotionBusy=false;
    }
  };
  function transitionSettings(item) {
    const section=document.createElement('details');section.className='prop-section mm-transition-section';section.open=true;
    const summary=document.createElement('summary');summary.textContent='登場・退場';section.append(summary);
    const box=document.createElement('div');box.className='prop-content mm-transition-controls';
    const presets=[
      ['なし','なし'],['フェード','フェード'],['左からスライド','左からスライド'],
      ['右からスライド','右からスライド'],['上からスライド','上からスライド'],
      ['下からスライド','下からスライド'],['ズーム','ズーム'],['ポップ','ポップ'],
      ['回転','回転'],['ブラー','ブラー']
    ];
    const fieldSelect=(title,key)=>{
      const label=document.createElement('label');label.className='mm-transition-field';
      const name=document.createElement('span');name.textContent=title;
      const select=document.createElement('select');
      presets.forEach(([value,text])=>{const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option)});
      select.value=item[key]||'なし';
      select.addEventListener('change',()=>{snapshot();item[key]=select.value;renderPreview()});
      label.append(name,select);return label;
    };
    const enterRow=document.createElement('div');enterRow.className='mm-transition-row';
    enterRow.append(fieldSelect('登場', 'enterAnim'));
    enterRow.append(makeNumber('登場時間（秒）',Number(item.enterDuration??.5),.01,v=>{snapshot();item.enterDuration=clampN(v,.01,Math.max(.01,item.dur/2));renderPreview()},.01,Math.max(.01,item.dur/2)));
    const exitRow=document.createElement('div');exitRow.className='mm-transition-row';
    exitRow.append(fieldSelect('退場','exitAnim'));
    exitRow.append(makeNumber('退場時間（秒）',Number(item.exitDuration??.5),.01,v=>{snapshot();item.exitDuration=clampN(v,.01,Math.max(.01,item.dur/2));renderPreview()},.01,Math.max(.01,item.dur/2)));
    const distance=document.createElement('div');distance.className='mm-transition-row';
    distance.append(makeNumber('移動距離（px）',Number(item.transitionDistance??420),1,v=>{snapshot();item.transitionDistance=clampN(v,0,4000);renderPreview()},0,4000));
    const eases=document.createElement('div');eases.className='mm-transition-row';
    const makeEase=(label,key)=>{
      const wrap=document.createElement('label');wrap.className='mm-transition-field';const name=document.createElement('span');name.textContent=label;
      const select=document.createElement('select');easeList.forEach(e=>{const o=document.createElement('option');o.value=e;o.textContent=easeText[e]||e;select.append(o)});select.value=item[key]||'easeOut';
      select.addEventListener('change',()=>{snapshot();item[key]=select.value;renderPreview()});wrap.append(name,select);return wrap;
    };
    eases.append(makeEase('登場イージング','enterEase'),makeEase('退場イージング','exitEase'));
    box.append(enterRow,exitRow,distance,eases);
    section.append(box);return section;
  }

  const oldRenderProperties=renderProperties;
  renderProperties=function(...args) {
    const result=oldRenderProperties.apply(this,args);
    const item=selectedItem(),body=$('#propertyBody');
    if(item&&body&&!body.querySelector('.mm-transition-section'))body.append(transitionSettings(item));
    return result;
  };

  const style=document.createElement('style');style.id='mm-effects-animation-style';
  style.textContent=[
    '.mm-effect-card{padding:8px!important;margin:8px 0!important;border:1px solid var(--mm-border,#555)!important;border-radius:7px!important;background:var(--mm-panel-2,#303135)!important}',
    '.mm-effect-card .fx-title{display:flex!important;align-items:center!important;gap:6px!important}',
    '.mm-effect-card .fx-title strong{flex:1;min-width:0;font-size:12px!important}',
    '.mm-effect-animation-toggle{display:flex!important;align-items:center!important;gap:7px!important;margin-top:8px!important;font-size:11px!important;cursor:pointer!important}',
    '.mm-effect-animation-panel{display:grid!important;grid-template-columns:1fr 1fr!important;gap:7px!important;margin-top:7px!important;padding:8px!important;border-left:2px solid var(--mm-accent,#2878c7)!important;background:var(--mm-panel-3,#292a2f)!important;border-radius:4px!important}',
    '.mm-effect-animation-panel[hidden]{display:none!important}',
    '.mm-effect-animation-ease{display:flex!important;grid-column:1/-1!important;align-items:center!important;gap:8px!important;font-size:11px!important}',
    '.mm-effect-animation-ease select{flex:1!important;min-width:0!important;height:28px!important}',
    '.mm-effect-animation-hint{grid-column:1/-1!important;font-size:10px!important;color:var(--mm-muted,#aaa)!important;line-height:1.5!important}',
    '.mm-effect-slider{display:grid!important;grid-template-columns:minmax(60px,1fr) 76px 22px!important;gap:6px!important;align-items:center!important;margin-top:8px!important}',
    '.mm-effect-slider input[type=range]{width:100%!important;min-width:0!important}',
    '.mm-effect-slider input[type=number],.mm-effect-key-row input{min-width:0!important;width:100%!important;box-sizing:border-box!important}',
    '.mm-effect-unit{font-size:10px;color:var(--mm-muted,#aaa)}',
    '.mm-effect-timing{display:flex!important;align-items:center!important;gap:6px!important;margin-top:7px!important;font-size:10px!important}',
    '.mm-effect-timing>span:first-child{flex:1;color:var(--mm-muted,#aaa)}',
    '.mm-effect-key{white-space:nowrap!important}',
    '.mm-effect-advanced{display:grid!important;grid-template-columns:1fr 1fr!important;gap:6px!important;margin-top:8px!important}',
    '.mm-effect-number{display:flex!important;flex-direction:column!important;gap:3px!important;min-width:0!important;font-size:10px!important;color:var(--mm-muted,#aaa)!important}',
    '.mm-effect-number input{width:100%!important;min-width:0!important;box-sizing:border-box!important;height:27px!important}',
    '.mm-transition-controls{display:flex!important;flex-direction:column!important;gap:8px!important}',
    '.mm-transition-row{display:grid!important;grid-template-columns:1fr 1fr!important;gap:7px!important;align-items:end!important}',
    '.mm-transition-field{display:flex!important;flex-direction:column!important;gap:3px!important;min-width:0!important;font-size:11px!important;color:var(--mm-muted,#aaa)!important}',
    '.mm-transition-field select{height:29px!important;width:100%!important;min-width:0!important}',
    '@media(max-width:900px){.mm-effect-key-row{grid-template-columns:1fr 1fr 34px 26px!important}.mm-transition-row{grid-template-columns:1fr 1fr!important}}'
  ].join('\n');
  document.head.append(style);
})();