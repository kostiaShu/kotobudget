// Об'ємна морда: сітка 72×72, глибина з cats/head-z.png, текстура зі стікера. Без бібліотек.
// Малює лише поки щось рухається, у спокої батарею не їсть.
const N = 72;
const VS = `attribute vec2 p; uniform sampler2D z; uniform vec2 rot, sq; uniform highp float jaw; uniform float squint; varying vec2 uv; varying vec3 n; varying float depth;
float h(vec2 q){ vec4 c = texture2D(z, q); return (c.r*65280.+c.g*255.)/65535.; }
vec3 at(vec2 q){
  vec2 s = q*512.; float d = h(q);
  // щелепа: усе нижче рота їде вниз, на місці розтягу фрагментний шейдер малює рот
  s.y += jaw * exp(-pow((s.x-306.)/150., 2.)) * smoothstep(364., 392., s.y);
  // очі мружаться: верхня повіка опускається до центра ока
  for (int i=0;i<2;i++){ vec2 e = i==0 ? vec2(206.,266.) : vec2(362.,256.); vec2 o = s-e;
    s.y -= squint * o.y * exp(-dot(o/vec2(48.,34.), o/vec2(48.,34.))); }
  return vec3((s.x-256.)/232., (246.-s.y)/232., d*.92-.34);
}
void main(){
  uv = p; float e = 1.5/72.;
  vec3 a = at(p), dx = at(p+vec2(e,0.))-at(p-vec2(e,0.)), dy = at(p-vec2(0.,e))-at(p+vec2(0.,e));
  n = normalize(cross(dx, dy)); depth = a.z;
  a.xy *= sq;
  float cx=cos(rot.x), sx=sin(rot.x), cy=cos(rot.y), sy=sin(rot.y);
  mat3 m = mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy) * mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx);
  a = m*a; n = m*n;
  gl_Position = vec4(a.xy*.86, -a.z*.4, 1.-a.z*.26);
}`;
const FS = `precision mediump float; uniform sampler2D t; uniform highp float jaw; varying vec2 uv; varying vec3 n; varying float depth;
void main(){
  vec4 c = texture2D(t, uv); if (c.a < .02) discard;
  vec2 q = (uv*512. - vec2(313.,379.)) / vec2(8.+jaw*.62, 13.); float in_ = (1.-smoothstep(.82,1.,length(q))) * smoothstep(3.,9.,jaw);
  float tongue = 1.-smoothstep(.75,.95,length((uv*512.-vec2(313.,390.))/vec2(17.,11.)));
  c.rgb = mix(c.rgb, mix(vec3(.23,.05,.07), vec3(.93,.45,.5), tongue), in_);
  c.rgb += .95*(1.-smoothstep(5.,9.,length(uv*512.-vec2(194.,254.)))) + .95*(1.-smoothstep(4.5,8.5,length(uv*512.-vec2(352.,245.)))) + .4*(1.-smoothstep(2.,5.,length(uv*512.-vec2(215.,280.)))) + .4*(1.-smoothstep(2.,5.,length(uv*512.-vec2(369.,270.))));
  vec3 k = normalize(vec3(-.45,.75,.7)), v = normalize(n);
  float d = max(dot(v,k),0.), rim = pow(1.-max(v.z,0.),2.5), sp = pow(max(dot(v,normalize(k+vec3(0.,0.,1.))),0.),26.);
  vec3 o = c.rgb*(.52+.72*d) + vec3(1.,.95,.88)*sp*.16 + vec3(1.,.72,.5)*rim*.22*step(0.,v.y+.2);
  gl_FragColor = vec4(o,1.)*c.a;
}`;
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

export async function makeHead(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) return null;
  const [img, zmap] = await Promise.all([load('cats/head.webp'), load('cats/head-z.png')]);
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  const pts = [], ids = [];
  for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) pts.push(x / N, y / N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * (N + 1) + x; ids.push(i, i + 1, i + N + 1, i + 1, i + N + 2, i + N + 1); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ids), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const tex = (unit, i, filter) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  // глибину згладжуємо самі: лінійний фільтр зіпсував би 16-бітний запис у двох каналах
  const c = Object.assign(document.createElement('canvas'), { width: 96, height: 96 }), q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(zmap, 0, 0);
  const d = q.getImageData(0, 0, 96, 96).data, zs = new ImageData(N + 1, N + 1), H = (x, y) => { const i = (Math.min(95, y) * 96 + Math.min(95, x)) * 4; return d[i] * 256 + d[i + 1]; };
  for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) { const u = x / N * 95, w = y / N * 95, a = u | 0, b = w | 0, f = u - a, g = w - b;
    const v = Math.round((H(a, b) * (1 - f) + H(a + 1, b) * f) * (1 - g) + (H(a, b + 1) * (1 - f) + H(a + 1, b + 1) * f) * g); zs.data.set([v >> 8, v & 255, 0, 255], (y * (N + 1) + x) * 4); }
  tex(0, img, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
  tex(1, zs, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const U = k => gl.getUniformLocation(pr, k); gl.uniform1i(U('t'), 0); gl.uniform1i(U('z'), 1);
  const u = { rot: U('rot'), sq: U('sq'), jaw: U('jaw'), squint: U('squint') };
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);

  // пружини: [значення, швидкість, ціль, жорсткість, тертя]
  const s = { rx: [0, 0, 0, 170, 13], ry: [0, 0, 0, 170, 13], press: [0, 0, 0, 420, 15], jaw: [0, 0, 0, 380, 17], squint: [0, 0, 0, 300, 24] };
  let raf = 0, last = 0;
  function frame(now) {
    const dt = Math.min(.032, (now - last) / 1000 || .016); last = now; let busy = false;
    for (const k in s) { const v = s[k]; for (let i = 0; i < 2; i++) { v[1] += ((v[2] - v[0]) * v[3] - v[1] * v[4]) * dt / 2; v[0] += v[1] * dt / 2; }
      if (Math.abs(v[1]) > .004 || Math.abs(v[2] - v[0]) > .002) busy = true; }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(u.rot, s.rx[0], s.ry[0]); const p = s.press[0]; gl.uniform2f(u.sq, 1 + p * .13, 1 - p * .2);
    gl.uniform1f(u.jaw, s.jaw[0]); gl.uniform1f(u.squint, s.squint[0]);
    gl.drawElements(gl.TRIANGLES, ids.length, gl.UNSIGNED_SHORT, 0);
    raf = busy ? requestAnimationFrame(frame) : 0;
  }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t1, t2;
  const api = {
    look(x, y) { if (calm) return; const r = canvas.getBoundingClientRect(); if (!r.width) return; const c = v => Math.max(-1, Math.min(1, v));
      s.ry[2] = c((x - r.left - r.width / 2) / 170) * .55; s.rx[2] = c((y - r.top - r.height / 2) / 260) * .5; wake(); clearTimeout(t1); t1 = setTimeout(api.rest, 1400); },
    rest() { s.rx[2] = s.ry[2] = 0; wake(); },
    down(x, y) { const r = canvas.getBoundingClientRect(); clearTimeout(t1); clearTimeout(t2);
      if (!calm) { s.ry[2] = ((x - r.left) / r.width - .5) * 1.1; s.rx[2] = ((y - r.top) / r.height - .5) * .9; s.press[2] = 1; } s.squint[2] = .8; wake(); },
    up() { s.press[2] = 0; api.meow(); t1 = setTimeout(api.rest, 260); },
    meow(ms = 420) { s.jaw[2] = 27; s.squint[2] = .3; wake(); clearTimeout(t2); t2 = setTimeout(() => { s.jaw[2] = 0; s.squint[2] = 0; wake(); }, ms); },
    pose(o) { for (const k in o) { s[k][0] = s[k][2] = o[k]; s[k][1] = 0; } wake(); },
  };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.dispatchEvent(new Event('lost')); });
  wake();
  return api;
}
