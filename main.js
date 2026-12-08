import * as THREE from 'three';

const hasGSAP = typeof window.gsap !== 'undefined';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouch = window.matchMedia('(hover: none)').matches;
if (hasGSAP) {
  document.documentElement.classList.add('js');
  gsap.registerPlugin(ScrollTrigger);
}
document.body.classList.add('loading');
document.getElementById('year').textContent = new Date().getFullYear();

/* =========================================================
   THREE.JS SCENE
   ========================================================= */
const canvas = document.getElementById('webgl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x171717, 0.045);
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 9);

const LEMON = new THREE.Color('#FFF21A');
const LAV = new THREE.Color('#A66BFF');

// --- Noise-displaced "audio blob" ---
const noiseGLSL = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const blobUniforms = {
  uTime: { value: 0 },
  uAmp: { value: 0.35 },
  uLemon: { value: LEMON },
  uLav: { value: LAV },
  uMouse: { value: new THREE.Vector2() },
};
const blobMat = new THREE.ShaderMaterial({
  uniforms: blobUniforms,
  vertexShader: /* glsl */`
    uniform float uTime; uniform float uAmp; uniform vec2 uMouse;
    varying float vNoise; varying vec3 vNormal; varying vec3 vView;
    ${noiseGLSL}
    void main(){
      float n = snoise(normal * 1.3 + vec3(uTime * 0.35, uTime * 0.2, 0.0) + vec3(uMouse, 0.0) * 0.4);
      float n2 = snoise(normal * 3.5 + uTime * 0.6) * 0.25;
      vNoise = n + n2;
      vec3 pos = position + normal * (vNoise * uAmp);
      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vView = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 uLemon; uniform vec3 uLav;
    varying float vNoise; varying vec3 vNormal; varying vec3 vView;
    void main(){
      float t = smoothstep(-0.6, 0.8, vNoise);
      vec3 base = mix(vec3(0.05), uLav, t);
      base = mix(base, uLemon, smoothstep(0.55, 1.0, t));
      float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.5);
      vec3 col = base + fres * mix(uLav, uLemon, 0.3) * 1.2;
      gl_FragColor = vec4(col, 1.0);
    }`,
});

const heroGroup = new THREE.Group();
scene.add(heroGroup);

const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 96), blobMat);
heroGroup.add(blob);

const wire = new THREE.Mesh(
  new THREE.IcosahedronGeometry(2.4, 1),
  new THREE.MeshBasicMaterial({ color: LEMON, wireframe: true, transparent: true, opacity: 0.18 })
);
heroGroup.add(wire);

const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.025, 16, 200), new THREE.MeshBasicMaterial({ color: LAV }));
ringA.rotation.x = Math.PI / 2.4;
heroGroup.add(ringA);
const ringB = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.015, 16, 200), new THREE.MeshBasicMaterial({ color: LEMON, transparent: true, opacity: 0.7 }));
ringB.rotation.set(Math.PI / 3, Math.PI / 5, 0);
heroGroup.add(ringB);

// Orbiting moons on ring A
const moon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 24), new THREE.MeshBasicMaterial({ color: LEMON }));
const moon2 = new THREE.Mesh(new THREE.SphereGeometry(0.08, 24, 24), new THREE.MeshBasicMaterial({ color: LAV }));
heroGroup.add(moon, moon2);

// --- Floating shapes throughout the page ---
scene.add(new THREE.AmbientLight(0xffffff, 0.5));
const key = new THREE.PointLight(LAV, 40, 30); key.position.set(-4, 3, 5); scene.add(key);
const rim = new THREE.PointLight(LEMON, 30, 30); rim.position.set(5, -2, 4); scene.add(rim);

const floaters = [];
const shapeGeos = [
  new THREE.OctahedronGeometry(0.35),
  new THREE.TorusGeometry(0.3, 0.1, 16, 48),
  new THREE.BoxGeometry(0.45, 0.45, 0.45),
  new THREE.TetrahedronGeometry(0.4),
  new THREE.TorusKnotGeometry(0.22, 0.07, 80, 12),
];
const floaterCount = isTouch ? 14 : 26;
for (let i = 0; i < floaterCount; i++) {
  const color = i % 3 === 0 ? LEMON : i % 3 === 1 ? LAV : new THREE.Color('#2b2b2b');
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.6, flatShading: true });
  const m = new THREE.Mesh(shapeGeos[i % shapeGeos.length], mat);
  m.position.set((Math.random() - 0.5) * 16, -Math.random() * 40 + 4, (Math.random() - 0.5) * 6 - 2);
  m.userData = { rs: (Math.random() - 0.5) * 0.02, fy: Math.random() * Math.PI * 2, baseY: m.position.y };
  const s = 0.6 + Math.random() * 0.9; m.scale.setScalar(s);
  scene.add(m); floaters.push(m);
}

// --- Particles ---
const pCount = isTouch ? 1200 : 2600;
const pGeo = new THREE.BufferGeometry();
const pos = new Float32Array(pCount * 3);
const col = new Float32Array(pCount * 3);
for (let i = 0; i < pCount; i++) {
  pos[i * 3] = (Math.random() - 0.5) * 30;
  pos[i * 3 + 1] = Math.random() * 60 - 50;
  pos[i * 3 + 2] = (Math.random() - 0.5) * 20;
  const c = Math.random() > 0.5 ? LEMON : LAV;
  col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
}
pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.04, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(particles);

// --- Layout / responsiveness ---
function layoutHero() {
  const w = window.innerWidth;
  if (w < 820) { heroGroup.position.set(0, 2.1, -3); heroGroup.scale.setScalar(w < 480 ? 0.62 : 0.75); }
  else if (w < 1200) { heroGroup.position.set(2.6, 0, -1); heroGroup.scale.setScalar(0.85); }
  else { heroGroup.position.set(3.2, 0, 0); heroGroup.scale.setScalar(1); }
}
layoutHero();
const heroBase = heroGroup.position.clone();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  layoutHero(); heroBase.copy(heroGroup.position);
});

// --- Mouse + scroll state ---
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
window.addEventListener('pointermove', (e) => {
  mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.ty = -(e.clientY / window.innerHeight) * 2 + 1;
});
let scrollY = window.scrollY;
window.addEventListener('scroll', () => { scrollY = window.scrollY; }, { passive: true });

// --- Render loop ---
const clock = new THREE.Clock();
const speed = reduceMotion ? 0.15 : 1;
function tick() {
  const t = clock.getElapsedTime() * speed;
  mouse.x += (mouse.tx - mouse.x) * 0.05;
  mouse.y += (mouse.ty - mouse.y) * 0.05;

  const vh = window.innerHeight;
  const heroProgress = Math.min(scrollY / vh, 1.5);
  const pageProgress = scrollY / Math.max(document.body.scrollHeight - vh, 1);

  blobUniforms.uTime.value = t;
  blobUniforms.uMouse.value.set(mouse.x, mouse.y);
  blobUniforms.uAmp.value = 0.3 + Math.sin(t * 1.5) * 0.06 + heroProgress * 0.25;

  heroGroup.rotation.y = t * 0.15 + mouse.x * 0.4 + heroProgress * 1.2;
  heroGroup.rotation.x = mouse.y * 0.25 + heroProgress * 0.4;
  heroGroup.position.y = heroBase.y + heroProgress * 2.5;
  heroGroup.position.z = heroBase.z - heroProgress * 3;
  wire.rotation.x = t * 0.1; wire.rotation.y = -t * 0.12;
  ringA.rotation.z = t * 0.3;
  ringB.rotation.z = -t * 0.2;
  moon.position.set(Math.cos(t) * 2.9, Math.sin(t) * 2.9 * Math.cos(Math.PI / 2.4), Math.sin(t) * 2.9 * Math.sin(Math.PI / 2.4) * -1);
  moon2.position.set(Math.cos(-t * 1.4 + 2) * 3.3, Math.sin(-t * 1.4 + 2) * 1.6, Math.sin(-t * 1.4 + 2) * 2.6);

  floaters.forEach((m) => {
    m.rotation.x += m.userData.rs * speed;
    m.rotation.y += m.userData.rs * 1.3 * speed;
    m.position.y = m.userData.baseY + Math.sin(t + m.userData.fy) * 0.3 + scrollY * 0.006;
  });
  particles.rotation.y = t * 0.02;
  particles.position.y = scrollY * 0.004;

  camera.position.x += (mouse.x * 0.6 - camera.position.x) * 0.05;
  camera.position.y += (mouse.y * 0.4 - camera.position.y) * 0.05;
  camera.lookAt(0, 0, 0);
  rim.color.lerpColors(LEMON, LAV, (Math.sin(pageProgress * Math.PI * 2) + 1) / 2);

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();

/* =========================================================
   LOADER + INTRO
   ========================================================= */
const loader = document.getElementById('loader');
const fill = document.getElementById('loaderFill');
let prog = 0;
const loadTimer = setInterval(() => {
  prog = Math.min(prog + Math.random() * 18, 100);
  fill.style.width = prog + '%';
  if (prog >= 100) {
    clearInterval(loadTimer);
    setTimeout(() => {
      loader.classList.add('done');
      document.body.classList.remove('loading');
      intro();
    }, 250);
  }
}, 90);

function intro() {
  startTyping();
  if (!hasGSAP) return;
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
  tl.from('.hero-title .word', { yPercent: 110, rotate: 6, duration: 1.2, stagger: 0.12 })
    .to('.hero .reveal-up', { opacity: 1, y: 0, duration: 0.9, stagger: 0.1 }, '-=0.8')
    .from(heroGroup.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 1.6, ease: 'elastic.out(1, 0.6)' }, 0)
    .from('.nav', { y: -100, opacity: 0, duration: 1 }, 0.2);
}

/* =========================================================
   TYPING EFFECT
   ========================================================= */
function startTyping() {
  const el = document.getElementById('typed');
  const words = ['Software Engineer.', 'Video Editor.', 'Content Creator.', 'Full-Stack Developer.', 'CapCut Wizard.', 'UI/UX Enthusiast.'];
  let w = 0, c = 0, del = false;
  (function loop() {
    const word = words[w];
    el.textContent = word.slice(0, c);
    if (!del && c < word.length) c++;
    else if (del && c > 0) c--;
    else if (!del) { del = true; return setTimeout(loop, 1500); }
    else { del = false; w = (w + 1) % words.length; }
    setTimeout(loop, del ? 40 : 85);
  })();
}

/* =========================================================
   SCROLL ANIMATIONS
   ========================================================= */
if (hasGSAP) {
  gsap.set('.reveal-up', { y: 50 });
  gsap.set('.reveal-left', { x: -80 });

  gsap.utils.toArray('.reveal-up').forEach((el) => {
    if (el.closest('.hero')) return;
    gsap.to(el, {
      opacity: 1, y: 0, duration: 1, ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 88%' },
    });
  });
  gsap.utils.toArray('.reveal-left').forEach((el) => {
    gsap.to(el, { opacity: 1, x: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 80%' } });
  });

  // 3D flip-in for cards
  gsap.utils.toArray('.bento-card, .project').forEach((el, i) => {
    gsap.fromTo(el, { rotateX: -25, transformPerspective: 1000 }, {
      rotateX: 0, duration: 1.2, ease: 'power3.out', delay: (i % 3) * 0.08,
      scrollTrigger: { trigger: el, start: 'top 90%' },
      clearProps: 'transform',
    });
  });

  // Section titles: skew on scroll
  gsap.utils.toArray('.section-title').forEach((el) => {
    gsap.fromTo(el, { skewY: 4 }, { skewY: 0, scrollTrigger: { trigger: el, start: 'top 95%', end: 'top 50%', scrub: true } });
  });

  // Timeline fill
  gsap.to('#tlFill', { height: '100%', ease: 'none', scrollTrigger: { trigger: '.timeline-wrap', start: 'top 70%', end: 'bottom 60%', scrub: true } });

  // Counters
  document.querySelectorAll('[data-count]').forEach((el) => {
    const obj = { v: 0 };
    gsap.to(obj, {
      v: +el.dataset.count, duration: 2, ease: 'power2.out',
      scrollTrigger: { trigger: el, start: 'top 90%' },
      onUpdate: () => (el.textContent = Math.round(obj.v)),
    });
  });

  // Photo parallax
  gsap.to('.about-photo .ring-a', { y: -80, scrollTrigger: { trigger: '.about', scrub: true } });
  gsap.to('.about-photo .ring-b', { y: 60, scrollTrigger: { trigger: '.about', scrub: true } });
} else {
  document.querySelectorAll('[data-count]').forEach((el) => (el.textContent = el.dataset.count));
}

/* =========================================================
   3D TILT CARDS
   ========================================================= */
if (!isTouch) {
  document.querySelectorAll('.tilt').forEach((card) => {
    const max = +card.dataset.tiltMax || 10;
    const shine = document.createElement('div');
    shine.className = 'shine';
    card.appendChild(shine);
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.style.transform = `perspective(1000px) rotateX(${(0.5 - py) * max * 2}deg) rotateY(${(px - 0.5) * max * 2}deg) scale3d(1.02,1.02,1.02)`;
      card.style.setProperty('--mx', px * 100 + '%');
      card.style.setProperty('--my', py * 100 + '%');
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}

/* =========================================================
   CURSOR + MAGNETIC
   ========================================================= */
const cursor = document.getElementById('cursor');
const dot = document.getElementById('cursorDot');
if (!isTouch) {
  let cx = 0, cy = 0, dx = 0, dy = 0;
  window.addEventListener('pointermove', (e) => { dx = e.clientX; dy = e.clientY; dot.style.transform = `translate(${dx}px, ${dy}px) translate(-50%, -50%)`; });
  (function follow() {
    cx += (dx - cx) * 0.18; cy += (dy - cy) * 0.18;
    cursor.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
    requestAnimationFrame(follow);
  })();
  document.querySelectorAll('a, button, .chips span').forEach((el) => {
    el.addEventListener('pointerenter', () => cursor.classList.add('hover'));
    el.addEventListener('pointerleave', () => cursor.classList.remove('hover'));
  });
  document.querySelectorAll('.magnetic').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2;
      const y = e.clientY - r.top - r.height / 2;
      el.style.transform = `translate(${x * 0.3}px, ${y * 0.4}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

/* =========================================================
   NAV
   ========================================================= */
const nav = document.getElementById('nav');
const burger = document.getElementById('burger');
const links = document.getElementById('navLinks');
let lastY = 0;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  nav.classList.toggle('hide', y > lastY && y > 300 && !links.classList.contains('open'));
  lastY = y;
}, { passive: true });
burger.addEventListener('click', () => { burger.classList.toggle('open'); links.classList.toggle('open'); });
links.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { burger.classList.remove('open'); links.classList.remove('open'); }));

const sections = document.querySelectorAll('main section[id]');
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (en.isIntersecting) {
      links.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id));
    }
  });
}, { rootMargin: '-45% 0px -50% 0px' });
sections.forEach((s) => io.observe(s));
