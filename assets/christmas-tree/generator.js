globalThis.gagunTreeGenerator = (() => {
  /**
   * Choinka 3D · deterministyczny generator bez zależności.
   * Układ prawoskrętny, Y w górę. Kierunek wzrostu gałązki w jej układzie to +Z.
   * Wartości position i color można przekazać bezpośrednio do BufferAttribute.
   * Kolory są liniowe (Linear-sRGB). Trzon drzewa jest osobną geometrią w demo.
   */
  const TAU = Math.PI * 2;
  const rad = Math.PI / 180;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  function randomStream(seed) {
    // Mulberry32. Osobne strumienie dla kształtu, próbek oraz lampek.
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Macierz 3x4 zapisana wierszami: p' = s Rz(roll) Ry(yaw) p + (0,0,z0).
  // Skale mniejsze od 1 gwarantują, że wszystkie te odwzorowania są zwężające.
  function affine(s, yaw, roll, z0) {
    const c = Math.cos(yaw * rad), d = Math.sin(yaw * rad);
    const a = s * Math.cos(roll * rad), b = s * Math.sin(roll * rad);
    return [a*c, -b, a*d, 0,
            b*c,  a, b*d, 0,
           -s*d,  0, s*c, z0];
  }

  function branchMaps(angle = 51, twist = 8) {
    return [
      // Krótki, wąski odcinek osi oraz pięć pomniejszonych kopii całego pędu.
      [0.018,0,0,0, 0,0.018,0,0, 0,0,0.21,0],
      affine(0.858,      0, twist, 0.142), // kontynuacja
      affine(0.435, -angle,   -10, 0.133), // lewo
      affine(0.421,  angle,     7, 0.192), // prawo
      affine(0.310,  angle,    89, 0.171), // góra
      affine(0.268, -angle,    82, 0.235)  // dół
    ];
  }

  /**
   * Gra w chaos. Najpierw 40 kroków rozgrzewki, potem jedna próbka na iterację.
   * Funkcja emit dostaje też miarę drobności pędu, przydatną przy kolorowaniu.
   */
  function sampleBranch(maps, count, seed, emit) {
    const random = randomStream(seed);
    let x = 0, y = 0, z = 0, detail = 0;
    for (let i = -40; i < count; ++i) {
      const u = random();
      const k = u < .022 ? 0 : u < .757 ? 1 : u < .846 ? 2 :
                u < .932 ? 3 : u < .972 ? 4 : 5;
      const m = maps[k];
      const nx = m[0]*x + m[1]*y + m[2]*z  + m[3];
      const ny = m[4]*x + m[5]*y + m[6]*z  + m[7];
      const nz = m[8]*x + m[9]*y + m[10]*z + m[11];
      x = nx; y = ny; z = nz;
      detail = k === 0 ? 0 : k === 1 ? detail * .92 : Math.min(1, .53 + detail * .72);
      if (i >= 0) emit(x, y, z, detail);
    }
  }

  // Okółki gałęzi rozmieszczone coraz ciaśniej ku szczytowi.
  // Każda gałąź ma własny azymut, przechył, długość i skręt.
  function layout(levels, seed, single) {
    const rand = randomStream(seed);
    const branches = [];
    if (single) {
      return [{base:0, az:0, length:1, pitch:0, roll:0, bend:0, twist:8, level:0}];
    }
    for (let i = 0; i < levels; ++i) {
      const t = i/(levels-1);
      const h = 1 - Math.pow(1-t, 1.18);
      const base = .82 + 3.99*h;
      const radius = 1.88 * Math.pow(1-h, .84) + .17;
      const phase = i * 2.39996323 + rand() * .42;
      const n = Math.round(9 - 3*h + 1.4*rand());
      for (let j = 0; j < n; ++j) {
        const length = radius * (.86 + .21 * rand());
        branches.push({
          base: base + (rand() - .5) * .15 * (1 - .6*h),
          az: phase + TAU * (j + .28*(rand()-.5)) / n,
          length,
          pitch: -.40 + .47*h*h + .145 * rand(),
          roll: .64 * (rand() - .5),
          bend: .23 + .105 * rand(),
          twist: (rand() > .5 ? 1 : -1) * (4 + 8 * rand()),
          level: h
        });
      }
    }
    return branches;
  }

  /**
   * position, color: po 3 liczby na punkt. size: względna wielkość każdej próbki.
   * lights: współrzędne lampek w układzie drzewa, po 3 liczby na lampkę.
   * Punkty są przemieszane, więc geometry.setDrawRange(0, n) pokazuje całe drzewo również dla n < count.
   */
  function generateTree({
    levels = 17, angle = 51, seed = 2412, count = 360000, single = false
  } = {}) {
    levels = clamp(Math.round(levels), 2, 40);
    angle = clamp(angle, 15, 85);
    count = clamp(Math.round(count), 1, 2000000);
    const branches = layout(levels, seed, single);
    const position = new Float32Array(count * 3);
    const color = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const lights = [];
    const shade = randomStream(seed ^ 0x1944A3);
    const bulbs = randomStream(seed ^ 0xEC1A);
    // Rozsiew modularny. Krok musi być względnie pierwszy z liczbą próbek.
    function gcd(a,b) { while (b) { const r = a%b; a = b; b = r; } return a; }
    let stride = Math.max(1, Math.floor(count * .61803398875));
    while (gcd(stride,count) !== 1) ++stride;
    let index = 0;
    const weights = branches.map(b => b.length ** 1.43);
    const total = weights.reduce((sum,v) => sum + v, 0);
    let sum = 0, used = 0;
    for (let j = 0; j < branches.length; ++j) {
      const b = branches[j];
      sum += weights[j];
      const end = Math.round(count * sum / total);
      const n = end - used;
      used = end;
      const ca = Math.cos(b.az), sa = Math.sin(b.az);
      const cr = Math.cos(b.roll), sr = Math.sin(b.roll);
      const L = b.length;
      const tint = .84 + shade() * .33;
      const jitter = single ? 0 : .012 / L;
      const maps = branchMaps(angle, b.twist);
      const numLights = single ? 0 : Math.floor(2.35*L + bulbs());
      const targets = [];
      for (let k=0; k<numLights; ++k) {
        targets.push(.48 + .46 * (k + bulbs()) / numLights);
      }
      let next = 0;
      sampleBranch(maps, n, seed ^ Math.imul(j+1, 0x9E3779B1), (x,y,z,detail) => {
        // Ten etap jest niezależny od IFS. Wyginamy pęd łukiem i obracamy wokół pnia.
        const w = L*(cr*x - sr*y + jitter*(shade()-.5));
        const vert = L*(sr*x + cr*y + jitter*(shade()-.5));
        const d = L*(z + jitter*(shade()-.5));
        const px = ca*w + sa*d;
        const py = b.base + vert + L*z*(b.pitch + b.bend*z);
        const pz = ca*d - sa*w;
        const off = 3*index;
        position[off] = px; position[off+1] = py; position[off+2] = pz;
        // Ciemniejszy środek korony, jaśniejsze końce i górna strona pędu.
        const light = clamp(.42 + vert/L*4.5 + .21*b.level, .08, 1);
        const exposure = single ? .87 : (.19 + .92 * z) * (.25 + 1.04 * light);
        const power = exposure * tint * (.55 + .85*shade()) * (.44 + .65*detail);
        const frost = Math.max(0, 2.3*z - 1.3) + .18 * light;
        color[off]   = power * (.028 + .145*frost);
        color[off+1] = power * (.365 + .24*frost);
        color[off+2] = power * (.205 + .22*frost);
        size[index] = .64 + shade() * .82;
        // Lampki wybieramy spośród rzeczywistych punktów na pędzie.
        if (next < numLights && Math.abs(z-targets[next]) < .033 && y > -.025) {
          lights.push(px, py+.018, pz);
          ++next;
        }
        index += stride;
        if (index >= count) index -= count;
      });
    }
    shadeCloud(position,color,single);
    return {position, color, size, lights: new Float32Array(lights), branches: branches.length};
  }

  // Jednorazowe przybliżenie oświetlenia kierunkowego w przestrzeni drzewa.
  // Rzutujemy próbki wzdłuż promienia na płaszczyznę XZ. Bufor zapisuje
  // najwyższy punkt, który rzuca cień. W trakcie obrotu nie trzeba go przeliczać.
  function shadeCloud(position,color,single) {
    const N=512;
    const depth=new Float32Array(N*N).fill(-10);
    const scale=single?340:60;
    const cell=new Uint32Array(position.length/3);
    for(let i=0,k=0; i<position.length; i+=3,++k) {
      const y=position[i+1];
      const x=position[i]+.53*y;
      const z=position[i+2]-.32*y;
      const u=clamp(Math.round(x*scale+(single?256:175)),1,N-2);
      const v=clamp(Math.round(z*scale+(single?64:300)),1,N-2);
      const idx=cell[k]=u+N*v;
      if(depth[idx]<y) depth[idx]=y;
    }
    const f=single?55:6.5;
    for(let i=0,k=0; i<position.length; i+=3,++k) {
      const idx=cell[k], y=position[i+1];
      const shade=d=>clamp((d-y)*f,0,1);
      const occlusion=(2*shade(depth[idx])+shade(depth[idx+1])+shade(depth[idx-1])+
                       shade(depth[idx+N])+shade(depth[idx-N]))/6;
      color[i]   *=1.18-1.10*occlusion;
      color[i+1] *=1.15-.96*occlusion;
      color[i+2] *=1.21- .92*occlusion;
    }
  }

  return { generateTree, randomStream, TAU, clamp };
})();
