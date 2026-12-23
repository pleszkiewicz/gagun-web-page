window.gagunChristmasTree.createScene = function createScene({ page, get, tr, locale, initial }) {
  const { THREE, createSnow } = window.gagunChristmasTree;
  const { generateTree, randomStream, TAU, clamp } = window.gagunTreeGenerator;
  const canvas = get('canvas');
  const frame = get('scene');
  const area = get('area');
  const scene = new THREE.Scene();
  const model = new THREE.Group(), festive = new THREE.Group();
  scene.add(model,festive);
  const camera = new THREE.PerspectiveCamera(26,1,.012,70);
  const gl = canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:true});
  if (!gl) {
    get('msg').textContent = tr('noWebGL');
    get('panel').hidden = get('settings').hidden = get('home').hidden = true;
    page.classList.remove('is-open');
    return null;
  }
  const renderer = new THREE.WebGLRenderer({canvas, context:gl, alpha:true, antialias:false});
  renderer.setClearColor(0,0);
  const controls = new THREE.OrbitControls(camera,canvas);
  controls.enableDamping = true;
  controls.dampingFactor = .105;
  controls.autoRotateSpeed = .47;
  controls.enablePan = false;
  controls.zoomSpeed = .83;
  const uniforms = {scalePx:{value:1}, solo:{value:0}, lodSize:{value:1}};
  const pointsMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader:`
      uniform float scalePx,solo,lodSize;
      attribute vec3 color;
      attribute float size;
      varying vec3 vColor;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mv;
        float pixels = scalePx/(-mv.z);
        gl_PointSize = clamp(pixels * size * lodSize * mix(.014,.0021,solo),1.0,12.);
        float depth = mix(1.+.155*(length(cameraPosition-vec3(0.,2.55,0.))+mv.z),1.,solo);
        vColor = color * clamp(depth,.58,1.3);
      }`,
    fragmentShader:`
      varying vec3 vColor;
      void main(){
        vec2 uv=2.*gl_PointCoord-1.;
        float r2=dot(uv,uv);
        if(r2>1.) discard;
        gl_FragColor=vec4(vColor*(1.-.22*r2),1.);
        #include <colorspace_fragment>
      }`
  });
  const needles = new THREE.Points(new THREE.BufferGeometry(),pointsMaterial);
  model.add(needles);

  function positions(array) {
    return new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(array,3));
  }
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.013,.109,5.02,16,1),new THREE.ShaderMaterial({
    vertexShader:`
      varying vec2 vUv;
      void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 vUv;
      void main(){
        float a=6.2831853*vUv.x, h=vUv.y;
        float bark=.59+.19*cos(a*3.+1.8)+.11*sin(23.*a+sin(h*42.))+.09*sin(57.*a);
        gl_FragColor=vec4(vec3(.44,.30,.18)*bark*(.48+.52*smoothstep(0.,.04,h)),1.);
      }`
  }));
  trunk.position.y=2.51;
  scene.add(trunk);

  // Drobne światełka. Jedno wywołanie rysowania, bez setek źródeł światła.
  function glowMaterial(star=false) {
    return new THREE.ShaderMaterial({
      uniforms,depthWrite:false,transparent:true,blending:THREE.AdditiveBlending,premultipliedAlpha:true,
      vertexShader:`
        uniform float scalePx;
        varying float v;
        void main(){
          vec4 mv=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*mv;
          v=fract(sin(dot(position,vec3(19.2,38.92,2.13)))*1532.58);
          gl_PointSize=clamp(scalePx/(-mv.z)*${star?'1.45':'(.19+.23*v)'},3.,390.);
        }`,
      fragmentShader:`
        varying float v;
        void main(){
          vec2 p=gl_PointCoord.xy*2.-1.;
          float r=length(p);
          if (r>1.) discard;
          ${star ? `
          vec3 col=vec3(1.,.61,.14)*(.43*exp(-4.2*r)+.11*exp(-8.*r*r))*(1.-r);
          col+=vec3(.8,.52,.2)*exp(-125.*min(abs(p.x),abs(p.y)))*exp(-5.*r);
          ` : `
          vec3 col=vec3(1.,.51,.115)*(exp(-6.*r)*1.3+.11*exp(-5.4*r*r))*(1.-r);
          col+=vec3(1.,.85,.56)*(1.-smoothstep(.059,.121,r));
          col*=.80+.35*v;
          `}
          gl_FragColor=vec4(col,0.);
        }`
    });
  }
  const bulbs = new THREE.Points(new THREE.BufferGeometry(),glowMaterial());
  bulbs.renderOrder=3;
  festive.add(bulbs);

  // Złota gwiazda z dwiema wypukłymi stronami i dziesięcioma fasetami na stronę.
  const star = new THREE.Group();
  star.position.y=5.205;
  festive.add(star);
  const starV=[],starC=[];
  const palette=[0xfff0a3,0xe69d30,0xffd972,0xfff4b7,0xf5ab39,0xffec94,0xffc33e,0xffed9a,0xffe168,0xffc252];
  function starPoint(i) {
    const phi=i*Math.PI/5, r=i%2?.115:.265;
    return [r*Math.sin(phi),r*Math.cos(phi),0];
  }
  for(const side of [1,-1]) {
    for(let i=0;i<10;i++) {
      starV.push(0,0,side*.084,...starPoint(i),...starPoint(i+1));
      const col=new THREE.Color(palette[side===1?i:9-i]);
      starC.push(...col.toArray(),...col.toArray(),...col.toArray());
    }
  }
  star.add(new THREE.Mesh(positions(new Float32Array(starV)).setAttribute('color',new THREE.BufferAttribute(new Float32Array(starC),3)),
                          new THREE.MeshBasicMaterial({side:THREE.DoubleSide, vertexColors:true})));
  const halo=new THREE.Points(positions(new Float32Array([0,5.205,0])),glowMaterial(true));
  halo.renderOrder=2;
  festive.add(halo);

  // Nakładanie śniegu na podłoże i ruch płatków.
  const snow=createSnow(THREE,scene,uniforms.scalePx,randomStream(863428));
  const ground=snow.ground;
  let snowEnabled=initial.snow;
  function snowVisibility(){
    get('snow').setAttribute('aria-checked',snowEnabled);
    snow.field.visible=snowEnabled && !single && ground.visible;
    dust.visible=ground.visible && !snowEnabled;
    needsFrame=true;
  }
  function setWeather(enabled){
    snowEnabled=enabled;
    snowVisibility();
  }
  function applyStyle(cfg){
    snow.shared.groundHue.value.set(...cfg.tint);
    snow.shared.showDial.value=cfg.card?0:1;
    needsFrame=true;
  }

  // Rozproszone iskierki wokół drzewa.
  const randStar=randomStream(4378);
  const specks=[];
  for(let i=0;i<1200;i++){
    const t=TAU*randStar(),r=3.+randStar()*6.2;
    specks.push(r*Math.sin(t),randStar()*13.-4.,r*Math.cos(t));
  }
  const dust=new THREE.Points(positions(new Float32Array(specks)),new THREE.ShaderMaterial({
    uniforms,depthWrite:false,transparent:true,blending:THREE.AdditiveBlending,premultipliedAlpha:true,
    vertexShader:`
      uniform float scalePx;
      varying float v;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        v=fract(sin(dot(position,vec3(19.3,1.8,31.2)))*8332.);
        gl_PointSize=clamp(scalePx*(.007+.026*v*v)/-p.z,1.,4.);
        v*=smoothstep(3.,8.,-p.z);
      }`,
    fragmentShader:`
      varying float v;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(vec3(.72,.93,.87)*(.1+.52*v)*(1.-smoothstep(.04,.5,r)),0.);
      }`
  }));
  dust.renderOrder=-3;
  scene.add(dust);

  let seed=2412, single=false, ornamented=true;
  let needsFrame=true, fitted=0;

  const fmt = num => num.toLocaleString(locale);
  const num = id => Number(get(id).value);
  function setAuto(enabled) {
    controls.autoRotate=enabled;
    get('auto').setAttribute('aria-checked',enabled);
    needsFrame=true;
  }
  function showDecorations() {
    get('ornaments').setAttribute('aria-checked',ornamented);
    festive.visible=!single && ornamented;
    ground.visible=trunk.visible=!single;
    snowVisibility();
    needsFrame=true;
  }
  function updateLabels() {
    for(const id of ['levels','angle','count']) {
      const input=get(id);
      const pct=(num(id)-Number(input.min))/(Number(input.max)-Number(input.min));
      input.style.setProperty('--pct',(100*pct)+'%');
      const label=fmt(num(id))+(id==='angle'?'°':'');
      input.setAttribute('aria-valuetext',label);
      get(id+'Out').textContent=label;
    }
  }
  // Po zmianie geometrii przeliczamy chmurę w osobnym wątku. Podczas
  // przeciągania suwaków wystarcza zgrubny podgląd. Kolejka mieści najwyżej
  // jedno następne zlecenie, żeby po puszczeniu suwaka nie odtwarzać historii.
  function makeWorker(){
    if (location.protocol === 'file:') return null;
    try {return new Worker('assets/christmas-tree/worker.js');}
    catch {return null;}
  }
  let worker=makeWorker(), current=null, queued=null;
  let shownSingle=null;
  function receive(data) {
    const request=current;
    current=null;
    if (!queued || (request.single===queued.single && request.fast)) {
      applyCloud(data,request);
    }
    dispatch();
  }
  function dispatch() {
    if(current || !queued) return;
    current=queued;
    queued=null;
    if(worker) worker.postMessage(current);
    else receive(generateTree(current));
  }
  if(worker) {
    worker.onmessage=e=>receive(e.data);
    worker.onerror=event=>{
      event.preventDefault();
      worker.terminate();
      worker=null;
      queued=queued||current;
      current=null;
      dispatch();
    };
  }
  function regenerate(fast=false) {
    const count=fast?Math.min(num('count'),100000):Number(get('count').max);
    queued={seed,levels:num('levels'),angle:num('angle'),single,count,fast};
    if(shownSingle!==single) {
      model.visible=false;
      festive.visible=false;
      ground.visible=trunk.visible=dust.visible=snow.field.visible=false;
      get('msg').hidden=false;
    }
    dispatch();
  }
  function applyCloud(data,request) {
    const geo=positions(data.position);
    geo.setAttribute('color',new THREE.BufferAttribute(data.color,3));
    geo.setAttribute('size',new THREE.BufferAttribute(data.size,1));
    geo.setDrawRange(0,Math.min(request.count,num('count')));
    needles.geometry.dispose();
    needles.geometry=geo;
    bulbs.geometry.dispose();
    bulbs.geometry=positions(data.lights);
    model.rotation.set(single?-Math.PI/2:0,single?Math.PI:0,0,'YXZ');
    model.position.y=single?-.50:0;
    uniforms.solo.value=single?1:0;
    get('branchCount').textContent=single ? tr('oneBranch') : tr('branches', {count: data.branches});
    get('seed').textContent=tr('seed', {value: request.seed});
    shownSingle=single;
    model.visible=true;
    showDecorations();
    get('msg').hidden=true;
    needsFrame=true;
  }
  function flyHome() {
    controls.enableDamping=false;
    const auto=controls.autoRotate;
    controls.autoRotate=false;
    controls.update();
    controls.target.set(0,single?0:2.55,0);
    const pitch=single?.19:.04;
    camera.position.set(0,Math.sin(pitch)*fitted,Math.cos(pitch)*fitted).add(controls.target);
    controls.update();
    controls.enableDamping=true;
    controls.autoRotate=auto;
    needsFrame=true;
  }
  function resize(home=false) {
    const width=frame.clientWidth,height=frame.clientHeight;
    if (!width || !height || !area.clientWidth || !area.clientHeight) return;
    // Keep snowfall across the entire canvas. Only the tree's framing follows
    // the space beside the drawer or above the greeting on a phone.
    camera.setViewOffset(area.clientWidth, area.clientHeight, -area.offsetLeft, -area.offsetTop, width, height);
    const dpr=Math.min(window.devicePixelRatio || 1,2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width,height,false);
    const tan=Math.tan(camera.fov*Math.PI/360);
    uniforms.scalePx.value=area.clientHeight*dpr/(2*tan);
    const halfH = Math.max(single ? .665 : 3.52, (single ? .44 : 2.23) / camera.aspect);
    const prev=fitted;
    fitted=halfH/tan;
    controls.minDistance=single?.25:1.55;
    controls.maxDistance=fitted*2.35;
    if(home||!prev) flyHome();
    else camera.position.sub(controls.target).multiplyScalar(fitted/prev).add(controls.target);
    needsFrame=true;
  }
  function switchModel(isSingle) {
    single=isSingle;
    page.classList.toggle('single',single);
    get('whole').setAttribute('aria-pressed',!single);
    get('branch').setAttribute('aria-pressed',single);
    get('shuffle').querySelector('span').textContent=tr(single ? 'shuffleBranch' : 'shuffleTree');
    showDecorations();
    updateLabels();
    regenerate();
    resize(true);
  }
  for (const id of ['levels','angle','count']) {
    get(id).oninput=()=>{
      updateLabels();
      if(id==='count') {
        if(needles.geometry.attributes.position) {
          needles.geometry.setDrawRange(0,Math.min(num('count'),needles.geometry.attributes.position.count));
        }
        needsFrame=true;
      } else {
        regenerate(true);
      }
    };
    if(id!=='count') get(id).onchange=()=>regenerate();
  }
  get('branch').onclick=()=>{if(!single)switchModel(true)};
  get('whole').onclick=()=>{if(single)switchModel(false)};
  get('home').onclick=flyHome;
  get('auto').onclick=()=>setAuto(!controls.autoRotate);
  get('snow').onclick=()=>setWeather(!snowEnabled);
  get('ornaments').onclick=()=>{ornamented=!ornamented;showDecorations()};
  get('reset').onclick=()=>{
    seed=2412;
    for(const id of ['levels','angle','count']) get(id).value=get(id).defaultValue;
    ornamented=true;
    snow.clear();
    setWeather(initial.snow);
    setAuto(initial.rotate);
    switchModel(false);
  };
  get('shuffle').onclick=()=>{
    const rand=Math.random;
    seed=1000+(seed-1000+1+Math.floor(rand()*8999))%9000;
    if(single) {
      const old=num('angle');
      let angle;
      do angle=28+Math.floor(rand()*47); while(Math.abs(angle-old)<7);
      get('angle').value=angle;
      updateLabels();
    }
    regenerate();
  };
  controls.addEventListener('change',()=>{needsFrame=true});
  // Jeżeli pełna chmura obciąża GPU, podczas ruchu ręką wyświetlamy
  // równomierną podpróbkę. Po puszczeniu myszy wraca pełny zakres.
  let dragging=false, releaseAt=0, slowFrames=0, dragBudget=Infinity;
  controls.addEventListener('start',()=>{
    setAuto(false);
    dragging=true;
  });
  controls.addEventListener('end',()=>{
    dragging=false;
    releaseAt=performance.now()+220;
  });
  function updateDetail(now) {
    const geo=needles.geometry;
    if(!geo.attributes.position){releaseAt=0; return;}
    const full=Math.min(num('count'),geo.attributes.position.count);
    const moving=dragging || now<releaseAt;
    // Spowolnienie musi objąć kilka kolejnych klatek, żeby pojedynczy
    // kosztowny moment (np. kompilacja shadera) nie zmniejszał szczegółowości.
    if((controls.autoRotate||moving) && lastDraw && geo.drawRange.count===full) {
      const ms=now-lastDraw;
      if(ms>28 && ms<350) {
        if(++slowFrames>=4) dragBudget=Math.round(clamp(10*full/ms,32000,170000));
      } else {
        slowFrames=0;
        if(ms>0 && ms<21) dragBudget=Infinity;
      }
    }
    if(moving && geo.drawRange.count<full && now-lastDraw>43 && now-lastDraw<250) {
      dragBudget=Math.max(30000,Math.round(dragBudget*.8));
    }
    const visible=moving?Math.min(full,dragBudget):full;
    if(geo.drawRange.count!==visible) geo.setDrawRange(0,visible);
    uniforms.lodSize.value=Math.min(1.65,Math.pow(full/visible,.35));
    if(!moving)releaseAt=0;
  }
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','+','=','-'].includes(e.key))return;
    e.preventDefault();
    setAuto(false);
    if(e.key==='Home')return flyHome();
    const delta=camera.position.clone().sub(controls.target);
    const axis=new THREE.Vector3(0,1,0);
    const step=.08;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft')delta.applyAxisAngle(axis,e.key==='ArrowRight'?-step:step);
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){
      const phi=controls.getPolarAngle();
      const next=clamp(phi+(e.key==='ArrowUp'?-step:step),.001,Math.PI-.001);
      delta.applyAxisAngle(axis.cross(delta).normalize(),next-phi);
    }
    if(['+','=','-'].includes(e.key))delta.multiplyScalar(e.key==='-'?1.12:1/1.12);
    camera.position.copy(controls.target).add(delta);
    controls.update();
    needsFrame=true;
  });
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    get('msg').textContent=tr('restoring');
    get('msg').hidden=false;
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    needsFrame=true;
    get('msg').hidden=true;
  });
  const observer = new ResizeObserver(() => resize());
  observer.observe(frame);
  observer.observe(area);
  applyStyle(initial);
  setAuto(initial.rotate);
  switchModel(false);
  function configure(cfg, changed) {
    applyStyle(cfg);
    if (changed.includes('rotate')) setAuto(cfg.rotate);
    if (changed.includes('snow')) setWeather(cfg.snow);
    if (cfg.card && single && changed.includes('card')) switchModel(false);
    resize();
  }
  canvas.addEventListener('dblclick',flyHome);
  // Licznik mierzy klatki faktycznie renderowane w trakcie ruchu.
  let last=performance.now(), startTime=0, lastDraw=0, frames=0;
  function measure(now) {
    if(!startTime) { startTime=now; frames=0; }
    else if(now-startTime>750) {
      ++frames;
      const fps=Math.round(1000*frames/(now-startTime));
      get('fps').textContent=fps+' FPS';
      get('fps').hidden=get('fpsRule').hidden=false;
      frames=0;
      startTime=now;
    } else ++frames;
    lastDraw=now;
  }
  function render(now) {
    const dt=Math.max(0,Math.min(.15,(now-last)/1000));
    last=now;
    controls.update(dt);
    if(snow.field.visible) {snow.tick(dt);needsFrame=true;}
    if(releaseAt && now>=releaseAt) needsFrame=true;
    if(needsFrame && !gl.isContextLost()) {
      updateDetail(now);
      renderer.render(scene,camera);
      needsFrame=false;
      if(model.visible) measure(now);
    } else if(now-lastDraw>450 && startTime) {
      get('fps').hidden=get('fpsRule').hidden=true;
      startTime=0;
    }
    animation = requestAnimationFrame(render);
  }
  let animation = requestAnimationFrame(render);
  function dispose() {
    cancelAnimationFrame(animation);
    observer.disconnect();
    worker?.terminate();
    controls.dispose();
    snow.shared.packMap.value.dispose();
    scene.traverse(object => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { configure, dispose };
};
