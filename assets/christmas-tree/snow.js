// Jedna chmura płatków i jedna mapa pokrywy. Stała pamięć również po wielu godzinach.
window.gagunChristmasTree.createSnow = function createSnow(THREE, scene, pixelScale, random) {
  const N=256, side=7.5, total=2200;
  const coverage=new Uint8Array(N*N);
  // Sumujemy całe ślady, żeby przy dzieleniu przez trzy nie gubić małych przyrostów.
  const accumulated = new Uint16Array(coverage.length);
  const texture=new THREE.DataTexture(coverage,N,N,THREE.RedFormat,THREE.UnsignedByteType);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.generateMipmaps=false;
  texture.needsUpdate=true;
  const shared={
    packMap:{value:texture}, seconds:{value:0}, scalePx:pixelScale,
    groundHue:{value:new THREE.Vector3(.46,.79,.71)}, showDial:{value:1}
  };
  // Ruch na GPU. position.y oznacza początkową fazę spadania.
  const starts=new Float32Array(total*3), params=new Float32Array(total*3);
  for(let i=0;i<total*3;i+=3) {
    const theta=random()*Math.PI*2;
    const r=Math.sqrt(random())*8.6;
    starts[i]=r*Math.cos(theta);
    starts[i+1]=random();
    starts[i+2]=r*Math.sin(theta);
    params[i]=.052+.079*random(); // cykle na sekundę
    params[i+1]=random()*Math.PI*2;
    params[i+2]=random()**2;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(starts,3));
  geo.setAttribute('motion',new THREE.BufferAttribute(params,3));
  const common=`
    uniform sampler2D packMap;
    float rim(vec2 point) {return 1.-smoothstep(2.08,3.35,length(point));}
    float pile(vec2 point) {
      return rim(point)*texture2D(packMap,point/${side.toFixed(1)}+.5).r;
    }
    float heightAt(vec2 point) {
      float t=pile(point);
      float drift=.9+.07*sin(3.2*point.x+1.6*point.y)+.03*cos(7.*point.y);
      return .082*t*t*drift;
    }
  `;
  const field=new THREE.Points(geo,new THREE.ShaderMaterial({
    uniforms:shared,transparent:true,depthWrite:false,depthTest:true,
    vertexShader:common+`
      attribute vec3 motion;
      uniform float seconds,scalePx;
      varying float opacity, blur;
      void main(){
        float phase=fract(position.y+seconds*motion.x);
        float a=motion.y;
        vec2 point=position.xz+vec2(.34*sin(.63*seconds+a)+.21*sin(.31*seconds+a*1.7),
                            .27*cos(.49*seconds+a)+.18*sin(.71*seconds+a*2.));
        float bottom=heightAt(point);
        float y=mix(8.65,bottom,phase);
        vec4 mv=modelViewMatrix*vec4(point.x,y,point.y,1.);
        gl_Position=projectionMatrix*mv;
        float z=max(.15,-mv.z);
        float edge=1.-smoothstep(.88,1.,abs(gl_Position.x)/z);
        blur=1.-smoothstep(2.8,11.,z);
        float size=(.011+.033*motion.z)*(1.+blur*.85);
        gl_PointSize=clamp(scalePx*size/z,1.1,14.);
        float farFade=1.-.6*smoothstep(14.,25.,z);
        float floatFade=mix(smoothstep(0.,1.4,y),1.,rim(point));
        opacity=(.55+.41*motion.z)*smoothstep(.0,.13,phase)*floatFade*edge*
                farFade*smoothstep(.35,2.4,z)*(1.-.55*blur);
      }`,
    fragmentShader:`
      varying float opacity,blur;
      void main(){
        float d=2.*length(gl_PointCoord-.5);
        float alpha=(1.-smoothstep(.36-.28*blur,1.,d))*opacity;
        gl_FragColor=vec4(.91,.966,1.,alpha);
      }`
  }));
  field.frustumCulled=false;
  field.renderOrder=4;
  scene.add(field);

  // Lokalna oś Y płaszczyzny wskazuje po obrocie w stronę -Z.
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(side,side,96,96),new THREE.ShaderMaterial({
    uniforms:shared,transparent:true,depthWrite:false,
    vertexShader:common+`
      varying vec2 p;
      void main(){
        p=vec2(position.x,-position.y);
        vec3 pos=position;
        pos.z=heightAt(p);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:common+`
      uniform vec3 groundHue;
      uniform float showDial;
      varying vec2 p;
      void main(){
        float r=length(p);
        float w=max(.001,fwidth(r));
        float a=atan(p.y,p.x)*.15915494;
        float d=abs(fract(a*96.+.5)-.5);
        float major=1.-step(.05,abs(fract(a*12.+.5)-.5));
        float tick=(1.-smoothstep(.025,.079,d))*smoothstep(2.07,2.08,r)*(1.-smoothstep(2.105+.065*major,2.12+.065*major,r));
        float rings=(1.-smoothstep(0.,w,abs(r-2.045)))+.39*(1.-smoothstep(0.,w,abs(r-1.865)));
        float lines=(.31*rings+.52*tick)*showDial;
        float shadow=.8*exp(-1.3*r*r)+.12*exp(-.47*r*r);
        float snow=pile(p);
        float weight=smoothstep(.0,.68,snow)*rim(p);
        float ridge=pile(p+vec2(.04,-.027))-pile(p-vec2(.04,-.027));
        float grain=fract(sin(dot(floor(p*220.),vec2(23.4,33.6)))*2381.57);
        float light=clamp(.65+.16*snow+.23*ridge+.08*grain-.47*exp(-.76*r*r),.08,1.);
        vec3 ice=mix(vec3(.86,.94,1.),groundHue,.19)*light;
        vec3 base=mix(vec3(.01,.055,.062),groundHue,smoothstep(.0,.17,lines));
        float alpha=min(1.,shadow+lines);
        gl_FragColor=vec4(mix(base,ice,weight+.14*snow*(1.-weight)),mix(alpha,.94,weight));
      }`
  }));
  ground.rotation.x=-Math.PI*.5;
  ground.renderOrder=-2;
  scene.add(ground);

  // Niewielki, miękki ślad w mapie R8. Brak listy wylądowanych płatków.
  const kernel=[];
  for(let v=-18;v<=18;++v)for(let u=-18;u<=18;++u){
    const d=u*u+v*v;
    const add=Math.round(44*Math.exp(-d/5)+32*Math.exp(-d/66)+5*Math.exp(-d/158));
    if(add>0)kernel.push([u+v*N,add]);
  }
  function deposit(x,z) {
    if(x*x+z*z>3.17**2)return false;
    const u=Math.floor((x/side+.5)*N);
    const v=Math.floor((z/side+.5)*N);
    const base=v*N+u;
    let changed=false;
    for(let i=0;i<kernel.length;++i){
      const idx=base+kernel[i][0];
      if (coverage[idx] === 255) continue;
      accumulated[idx] += kernel[i][1];
      const depth = Math.min(255, Math.floor(accumulated[idx] / 3));
      if (coverage[idx] !== depth) {
        coverage[idx] = depth;
        changed=true;
      }
    }
    return changed;
  }
  let elapsed=0,previous=0;
  function tick(dt){
    if(!field.visible)return;
    elapsed += dt;
    shared.seconds.value=elapsed;
    if(elapsed-previous<.125)return;
    let dirty=false;
    for(let i=0;i<starts.length;i+=3){
      const rate=params[i], phase=starts[i+1];
      const cycle=Math.floor(phase+elapsed*rate);
      if(cycle===Math.floor(phase+previous*rate))continue;
      // Ta sama pozycja co w shaderze, dokładnie w momencie zetknięcia z ziemią.
      const t=(cycle-phase)/rate,a=params[i+1];
      const x=starts[i]+.34*Math.sin(.63*t+a)+.21*Math.sin(.31*t+a*1.7);
      const z=starts[i+2]+.27*Math.cos(.49*t+a)+.18*Math.sin(.71*t+a*2);
      if(deposit(x,z))dirty=true;
    }
    if(dirty)texture.needsUpdate=true;
    previous=elapsed;
    // Po długim czasie przenosimy fazy, aby zachować dokładność liczb float na GPU.
    const period=200*Math.PI;
    if(elapsed>period){
      for(let i=1;i<starts.length;i+=3) starts[i]=(starts[i]+period*params[i-1])%1;
      geo.attributes.position.needsUpdate=true;
      elapsed-=period;
      previous=elapsed;
      shared.seconds.value=elapsed;
    }
  }
  function clear(){
    elapsed=previous=shared.seconds.value=0;
    accumulated.fill(0);
    coverage.fill(0);
    texture.needsUpdate=true;
  }
  return {field,ground,tick,clear,shared};
};
