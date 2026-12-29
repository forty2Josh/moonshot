// The view out of the window: worlds and stars, traced per pixel on the graphics card.
(function (root) {
  'use strict';
  // Rough coastlines, [lon, lat]. The shader roughens the edges.
  const LAND = [
    [-168,66,-162,70,-156,71,-140,70,-128,70,-115,68,-108,68,-95,72,-88,69,-82,69,-86,66,-94,61,-94,58,-88,56,-82,55,-79,51,-78,58,-74,62,-65,59,-60,55,-56,52,-65,49,-61,46,-66,44,-70,43,-70,41,-74,40,-76,35,-81,31,-80,26,-82,28,-84,30,-90,29,-97,27,-97,22,-94,18,-90,21,-87,21,-88,16,-83,14,-83,10,-79,9,-81,7,-86,11,-94,16,-105,20,-110,27,-114,31,-110,23,-116,30,-121,35,-124,40,-124,48,-131,54,-140,60,-150,60,-158,56,-164,55,-158,59,-165,62],
    [-79,9,-72,12,-62,10,-52,5,-50,0,-44,-3,-35,-6,-39,-14,-41,-22,-48,-27,-54,-34,-58,-38,-65,-42,-67,-50,-69,-55,-74,-51,-73,-42,-71,-30,-70,-18,-76,-14,-81,-5,-80,1,-77,5],
    [-17,15,-16,21,-10,30,-6,36,3,37,11,37,11,33,20,31,30,31,34,28,37,21,43,12,51,12,46,3,40,-4,40,-15,35,-21,33,-27,27,-34,19,-35,15,-27,12,-17,13,-8,9,-1,9,4,4,6,-4,5,-9,5,-14,10],
    [-9,37,-9,43,-2,43,-1,46,-5,48,2,51,8,54,8,57,5,60,11,64,16,69,25,71,40,67,45,68,60,69,70,73,85,74,104,78,115,74,130,72,142,73,160,70,178,69,180,65,172,61,163,60,160,53,156,51,156,58,142,59,136,54,141,52,139,47,130,42,129,36,126,35,125,40,121,40,118,38,122,37,120,33,122,30,118,24,110,21,108,17,109,12,105,9,103,12,100,13,103,2,100,5,98,9,98,16,94,17,91,22,87,21,80,15,80,11,77,8,73,17,72,21,67,25,57,26,56,24,60,22,55,17,44,13,39,21,35,28,36,36,28,37,27,40,33,42,41,42,38,47,30,46,28,42,23,38,19,42,13,46,18,40,16,38,10,44,3,43,0,40,-2,37],
    [114,-22,122,-18,129,-15,136,-12,136,-16,140,-17,142,-11,146,-19,153,-26,151,-34,146,-39,140,-38,135,-34,129,-32,123,-34,115,-34],
    [-5,50,1,51,0,53,-2,56,-3,59,-6,57,-3,54], [-10,52,-6,52,-6,55,-9,55], [-24,65,-14,65,-18,63,-22,64],
    [131,31,136,34,141,36,141,41,139,38,133,35], [141,42,145,43,142,45], [173,-35,178,-38,174,-41,172,-41], [173,-41,171,-46,167,-46,170,-43],
    [44,-25,48,-25,50,-15,47,-15,44,-20], [109,1,114,4,118,6,118,1,116,-4,111,-3], [95,5,104,-2,106,-6,102,-4,98,1], [106,-6,114,-8,108,-8],
    [131,-1,141,-3,150,-10,143,-9,138,-8,133,-4], [119,0,125,1,121,-5], [121,18,122,14,126,7,122,8,120,15], [-85,22,-77,20,-75,20,-80,23], [-74,20,-69,19,-74,18], [80,9,82,7,80,6],
    [-120,74,-105,73,-106,70,-117,70], [-90,72,-75,72,-62,66,-66,63,-74,65,-80,70],
  ];
  const ICE = [
    [-55,60,-43,60,-22,70,-18,77,-30,83,-60,82,-72,78,-55,70], [-90,77,-68,82,-80,83,-95,81],
    [-180,-78,-150,-77,-130,-74,-100,-73,-75,-73,-62,-64,-60,-70,-60,-78,-35,-78,-20,-73,10,-70,50,-67,90,-66,130,-66,160,-70,170,-78,180,-78,180,-90,-180,-90],
  ];
  function earthMap() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512);
    g.filter = 'blur(2px)';
    const draw = (list, color) => {
      g.fillStyle = color;
      for (const p of list) { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(((p[i] + 180) / 360) * 1024, ((90 - p[i + 1]) / 180) * 512); g.fill(); }
    };
    draw(LAND, '#f00'); draw(ICE, '#ff0');
    return c;
  }

  const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
  const FRAG = `
precision highp float;
uniform vec2 uSize; uniform float uTan; uniform vec3 uRight, uUp, uFwd, uSun, uC0, uC1, uTint0, uTint1;
uniform mat3 uAxes0, uAxes1; uniform float uKind0, uKind1, uClouds, uHaze, uGlow, uTime; uniform sampler2D uMap;
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }

// Slope of a crater field at one scale. Bowl, raised rim, nothing beyond 1.5 radii.
vec3 craters(vec3 p, float density){
  vec3 base = floor(p - .5), g = vec3(0.);
  for(int k=0;k<8;k++){
    vec3 o = vec3(mod(float(k),2.), mod(floor(float(k)/2.),2.), floor(float(k)/4.));
    vec3 c = base + o, r = h33(c + 17.);
    if(r.z > density) continue;
    vec3 d = p - (c + .5 + (r - .5) * .34);
    float rad = .07 + .16 * r.x * r.x, q = length(d) / rad;
    if(q < 1.5){ float s = q < 1. ? 1.9 * q : -2.4 * (1.5 - q); g += normalize(d + 1e-6) * s * smoothstep(0., .12, abs(q - 1.) + .06); }
  }
  return g;
}
vec3 rockColor(vec3 n, vec3 view, float foot, mat3 axes, vec3 tint, float kind){
  bool luna = kind < .5; vec3 m = n * axes; // x towards Earth, z north
  vec3 bump = vec3(0.); float f = 3.1;
  for(int i=0;i<11;i++){
    float w = 1. - smoothstep(.12, .5, foot * f);
    if(w <= 0.) break;
    bump += craters(m * f + float(i) * 3.7, i < 3 ? .5 : .62) * w * (i < 2 ? .16 : .25);
    f *= 2.13;
  }
  bump += (vec3(noise(m*90.), noise(m*90.+9.), noise(m*90.+19.)) - .5) * .25 * (1. - smoothstep(.1,.6,foot*90.));
  vec3 bn = m + bump * .55; bn = normalize(bn); bn = normalize(axes * bn);
  float seas = luna ? smoothstep(.47, .6, fbm(m * 2.1 + 4.) + .16 * m.x + .05 * m.z - .05 * abs(m.y)) : .5 * smoothstep(.4, .65, fbm(m * 2.6 + 11.));
  float tone = mix(.62, .33, seas) * (.86 + .28 * fbm(m * 14.));
  vec3 ty = normalize(vec3(.72, .13, -.68)); float td = distance(m, ty);
  if(luna) tone += .22 * smoothstep(.09, .03, td) + .11 * smoothstep(.9, .08, td) * smoothstep(.62, .8, noise(normalize(m - ty) * 9.));
  float mu0 = dot(bn, uSun), mu = max(dot(bn, -view), .08), day = smoothstep(-.02, .05, dot(n, uSun));
  float light = mu0 > 0. ? 2. * mu0 / (mu0 + mu) * day : 0.;
  vec3 earthshine = luna ? vec3(.012,.016,.024) * max(m.x, 0.) : vec3(.004);
  return tint * tone * light * 1.05 + earthshine * tone;
}
vec3 earthColor(vec3 n, vec3 view, mat3 axes){
  vec3 e = n * axes; float lat = asin(clamp(e.z, -1., 1.)), lon = atan(e.y, e.x);
  float warp = fbm(e * 22.) - .5;
  vec4 tx = texture2D(uMap, vec2(lon / 6.2831853 + .5, .5 - lat / 3.1415927), -1.);
  float land = smoothstep(.42, .58, tx.r + warp * .5), ice = smoothstep(.4, .6, tx.g + warp * .3), al = abs(lat);
  ice = max(ice, smoothstep(1.24, 1.36, al + warp * .15) * step(0., lat));
  float dry = smoothstep(.12, .0, abs(al - .4) - .12) * smoothstep(.35, .6, fbm(e * 3.5 + 2.) + .12);
  vec3 ground = mix(vec3(.10, .19, .07), vec3(.50, .38, .22), dry); ground = mix(ground, vec3(.27, .27, .2), smoothstep(.85, 1.15, al));
  vec3 c = mix(vec3(.012, .045, .12), ground, land); c = mix(c, vec3(.86, .9, .93), ice);
  float mu = dot(n, uSun), day = smoothstep(-.08, .22, mu);
  vec3 hv = normalize(uSun - view);
  c += (1. - land) * (1. - ice) * vec3(.42, .38, .3) * pow(max(dot(n, hv), 0.), 420.);
  vec3 cp = e * vec3(2.6, 2.6, 4.6) + vec3(uClouds, -uClouds * .6, 0.);
  float cloud = smoothstep(.5, .74, fbm(cp + 1.4 * vec3(fbm(cp * 1.7), fbm(cp * 1.7 + 5.), 0.) - .5));
  c = mix(c, vec3(.93, .95, .97), cloud * .92);
  float rim = pow(1. - max(dot(n, -view), 0.), 3.);
  c = c * (max(mu, 0.) * 1.15 + .02) * day + vec3(.22, .45, .95) * rim * day * .9;
  float city = land * (1. - ice) * smoothstep(.62, .8, noise(e * 60.)) * smoothstep(.45, .6, noise(e * 9.)) * (1. - cloud);
  return c + vec3(1., .72, .35) * city * .35 * smoothstep(.02, -.15, mu);
}
vec3 marsColor(vec3 n, vec3 view, float foot, mat3 axes){
  vec3 m = n * axes, bump = vec3(0.); float f = 5.;
  for(int i=0;i<9;i++){ float w = 1. - smoothstep(.12, .5, foot * f); if(w <= 0.) break; bump += craters(m * f + float(i) * 5.1, .3) * w * .13; f *= 2.2; }
  vec3 bn = normalize(axes * normalize(m + bump * .5 + (vec3(fbm(m*30.), fbm(m*30.+5.), fbm(m*30.+9.)) - .5) * .12));
  float dark = smoothstep(.46, .62, fbm(m * vec3(2.4, 2.4, 3.6) + 2.7) + .06 * cos(3. * m.z - .4));
  vec3 c = mix(vec3(.72, .38, .19), vec3(.27, .16, .11), dark * .85); c = mix(c, vec3(.82, .52, .3), smoothstep(.5, .75, fbm(m * 5. + 20.)) * .5);
  float edge = (fbm(m * 9.) - .5) * .1; c = mix(c, vec3(.92, .9, .88), max(smoothstep(.955, .975, m.z + edge), smoothstep(.93, .955, -m.z + edge)));
  float canyon = smoothstep(.022, 0., abs(m.z + .16 + (noise(m * 9.) - .5) * .09)) * smoothstep(.35, .2, distance(m, normalize(vec3(.3, -.95, -.16)))); c *= 1. - .55 * canyon;
  float mu0 = max(dot(bn, uSun), 0.), day = smoothstep(-.06, .1, dot(n, uSun)), rim = pow(1. - max(dot(n, -view), 0.), 4.);
  return c * mu0 * day * 1.35 + vec3(.75, .52, .36) * rim * day * .35;
}
vec3 gasColor(vec3 n, vec3 view, float kind, mat3 axes, vec3 tint){
  vec3 m = n * axes; float z = m.z, mu0 = dot(n, uSun), mu = max(dot(n, -view), 0.); vec3 c = tint;
  float wob = fbm(vec3(m.xy * 5., z * 16.) + uClouds) - .5;
  if(kind < 2.5){ vec3 q = vec3(m.xy * 1.6, abs(z) * 5. - .8 * length(m.xy)); c = tint * (.9 + .22 * (fbm(q * 1.7 + wob) - .5)); }
  else if(kind < 4.5){
    float lat = z + wob * .035, b = .5 + .5 * sin(lat * 27. + 1.1 * sin(lat * 9.));
    c = mix(vec3(.88, .80, .68), vec3(.60, .38, .23), smoothstep(.45, .9, b) * (1. - .75 * smoothstep(.5, .85, abs(z))));
    c = mix(c, vec3(.55, .52, .50), smoothstep(.7, .95, abs(z)) * .7); c *= .86 + .4 * fbm(vec3(m.xy * 11., z * 46.) + wob * 3.);
    vec2 s = vec2(atan(m.y, m.x) - .6, z + .37) / vec2(.21, .1); float rr = length(s);
    c = mix(c, vec3(.70, .27, .14) * (.85 + .3 * sin(rr * 9. + atan(s.y, s.x))), smoothstep(1.05, .85, rr)); c = mix(c, vec3(.9, .84, .75), smoothstep(.25, 0., abs(rr - 1.2)) * .5);
  }
  else if(kind < 5.5){ float lat = z + wob * .012; c = mix(vec3(.86, .76, .56), vec3(.72, .60, .42), .5 + .5 * sin(lat * 30. + sin(lat * 11.))); c *= .94 + .12 * fbm(vec3(m.xy * 4., z * 40.)); c = mix(c, vec3(.60, .60, .52), smoothstep(.82, .98, abs(z)) * .6); }
  else if(kind < 6.5) c = tint * (1. + .1 * smoothstep(.3, .9, z) + .04 * wob);
  else if(kind < 7.5){ c = tint * (1. + .3 * wob + .1 * sin(z * 17.)); vec2 s = vec2(atan(m.y, m.x) - .5, z + .35) / vec2(.17, .07); c *= 1. - .4 * smoothstep(1.1, .5, length(s)); c += .5 * smoothstep(.66, .8, fbm(vec3(m.xy * 5., z * 34.))) * smoothstep(.2, .4, abs(z)); }
  else c = tint * (.95 + .12 * wob);
  float limb = pow(mu, kind < 2.5 || kind > 7.5 ? .25 : .42), soft = kind > 7.5 || kind < 2.5 ? .22 : .06;
  vec3 col = c * max(smoothstep(-soft, .9, mu0) * 1.25, 0.) * limb;
  if(kind > 7.5) col += vec3(.45, .4, .85) * pow(1. - mu, 5.) * smoothstep(-.3, .3, mu0) * .8;
  return col;
}
vec3 stars(vec3 d, float px){
  vec3 c = vec3(0.);
  for(int i=0;i<2;i++){
    float f = i == 0 ? 90. : 210.; vec3 p = d * f, id = floor(p), r = h33(id + float(i) * 41.);
    if(r.z > (i == 0 ? .986 : .982)){ float a = length(cross(d, normalize(id + .5 + (r - .5) * .3))); float w = clamp(px * .9, .00012, .0011);
      c += mix(vec3(1., .82, .66), vec3(.75, .85, 1.), r.x) * exp(-a * a / (w * w)) * (i == 0 ? .35 + r.y * .9 : .3); }
  }
  float band = exp(-pow(dot(d, normalize(vec3(-.09, .87, .5))) * 4.2, 2.));
  return c + vec3(.03, .029, .037) * band * fbm(d * 7.);
}
void main(){
  vec2 q = (2. * gl_FragCoord.xy - uSize) / uSize.y; float px = 2. * uTan / uSize.y;
  vec3 d = normalize(uFwd + uTan * (q.x * uRight + q.y * uUp));
  vec3 col = stars(d, px) * uHaze; float s = max(dot(d, uSun), 0.);
  float cover = 0.;
  for(int i=0;i<2;i++){ // the farther world comes first
    vec3 c = i == 0 ? uC0 : uC1, tint = i == 0 ? uTint0 : uTint1; float kind = i == 0 ? uKind0 : uKind1; if(kind < -.5) continue;
    mat3 axes; if(i == 0) axes = uAxes0; else axes = uAxes1;
    float b = dot(d, c); vec3 off = c - b * d; float o = length(off);
    vec4 ring = vec4(0.); float rt = -1.;
    if(kind > 4.5 && kind < 6.5){
      vec3 pole = axes * vec3(0., 0., 1.); float dn = dot(d, pole); rt = dot(c, pole) / (abs(dn) < 1e-5 ? 1e-5 : dn);
      if(rt > 0.){ vec3 p = d * rt - c; float R = length(p);
        if(kind < 5.5){
          float a = smoothstep(1.24, 1.30, R) * smoothstep(2.28, 2.26, R); a *= mix(.35, .95, smoothstep(1.5, 1.56, R)) * (1. - .92 * smoothstep(1.94, 1.96, R) * smoothstep(2.035, 2.015, R)) * (R > 2.02 ? .72 : 1.) * (.78 + .3 * noise(vec3(R * 70., 1., 2.)));
          float back = dot(p, uSun), shade = back < 0. && length(p - back * uSun) < 1. ? .04 : 1.; ring = vec4(vec3(.80, .70, .54) * shade * (.75 + .3 * noise(vec3(R * 25., 5., 1.))), a);
        } else ring = vec4(vec3(.25), .3 * smoothstep(.012, 0., abs(R - 2.))); } }
    { float tall = mix(260., 1., smoothstep(1.02, 3.5, length(c)));
      if((kind > .5 && kind < 3.5) || (kind > 7.5 && kind < 8.5)){ float g = o - 1.; vec3 air = kind < 1.5 ? vec3(.25, .5, 1.) : kind < 2.5 ? vec3(.9, .8, .55) : kind < 3.5 ? vec3(.5, .33, .22) : vec3(.55, .42, .75); if(g > 0. && b > -.35) col += air * smoothstep(-.35, 0., b) * exp(-g * max(tall, kind > 7.5 ? 28. : 55.)) * .75 * smoothstep(-.25, .35, dot(normalize(-off), uSun)); }
      float edge = px * b, a = 1. - smoothstep(1. - edge, 1. + edge * .2, o), t = b - sqrt(max(1. - o * o, 0.));
      if(a > 0. && b > 0.){ vec3 n = normalize(d * t - c); float foot = px * t / max(dot(n, -d), .15); vec3 w;
        if(kind < .5 || kind > 8.5) w = rockColor(n, d, foot, axes, tint, kind); else if(kind < 1.5) w = earthColor(n, d, axes); else if(kind > 2.5 && kind < 3.5) w = marsColor(n, d, foot, axes); else w = gasColor(n, d, kind, axes, tint);
        if(kind > 4.5 && kind < 5.5){ vec3 pole = axes * vec3(0., 0., 1.); float q = -dot(n, pole) / dot(uSun, pole), R = length(n + uSun * q); if(q > 0. && R > 1.5 && R < 2.27) w *= .4; }
        if(rt > t) { col = mix(col, ring.rgb, ring.a); ring.a = 0.; }
        col = mix(col, w, a); cover = max(cover, a); }
    }
    col = mix(col, ring.rgb, ring.a);
  }
  if(cover < .5) col += vec3(1., .96, .88) * (smoothstep(.99998, .999993, s) * 2. + pow(s, 1800.) * .7 + pow(s, 90.) * .10);
  if(uGlow > 0.){ // hot gas streaming up past the window from the shield below
    vec2 e = q - vec2(0., -1.5); float r = length(e), a = atan(e.x, e.y);
    float streak = fbm(vec3(a * 16., r * 1.3 - uTime * 3.2, uTime * .35)), fine = noise(vec3(a * 70., r * 3. - uTime * 9., 4.));
    float body = exp(-max(r - .55, 0.) * 1.9), wisp = smoothstep(.42, .8, streak) * exp(-max(r - .5, 0.) * .85);
    col *= 1. - uGlow * .55 * body;
    col += uGlow * (mix(vec3(1., .34, .16), vec3(.95, .42, .75), smoothstep(.8, 2.4, r)) * (body * .75 + wisp * .8) + vec3(1., .85, .7) * (exp(-max(r - .45, 0.) * 5.) + fine * wisp * .35)); }
  col = col / (1. + max(col - .75, 0.) * .5);
  gl_FragColor = vec4(pow(max(col, 0.), vec3(1. / 2.2)), 1.);
}`;

  function createWindow(canvas) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a');
    gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, earthMap());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const at = {}, u = (n) => (at[n] ??= gl.getUniformLocation(prog, n));
    // view: { fwd, up, fov, sun, bodies, clouds, stars, glow }
    function draw(v) {
      const scale = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale);
      const k = Math.min(1, 1280 / w), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      gl.viewport(0, 0, W, H);
      const { cross, norm } = root.Moonshot.vec, right = norm(cross(v.fwd, v.up)), up = cross(right, v.fwd);
      gl.uniform2f(u('uSize'), W, H); gl.uniform1f(u('uTan'), Math.tan(v.fov / 2));
      gl.uniform3fv(u('uRight'), right); gl.uniform3fv(u('uUp'), up); gl.uniform3fv(u('uFwd'), v.fwd);
      gl.uniform3fv(u('uSun'), v.sun);
      // bodies: { kind, c: centre relative to us in its own radii, radius, axes, tint }, farthest first
      const far = [...v.bodies].sort((a, b) => Math.hypot(...b.c) * b.radius - Math.hypot(...a.c) * a.radius);
      for (let i = 0; i < 2; i++) {
        const b = far[i];
        gl.uniform1f(u(`uKind${i}`), b ? b.kind : -1);
        if (!b) continue;
        gl.uniform3fv(u(`uC${i}`), b.c); gl.uniform3fv(u(`uTint${i}`), b.tint ?? [1, 0.975, 0.93]); gl.uniformMatrix3fv(u(`uAxes${i}`), false, b.axes);
      }
      gl.uniform1f(u('uClouds'), v.clouds); gl.uniform1f(u('uHaze'), v.stars ?? 1); gl.uniform1f(u('uGlow'), v.glow ?? 0); gl.uniform1f(u('uTime'), (performance.now() / 1000) % 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return { draw };
  }
  // Kinds the shader knows
  const KIND = { moon: 0, earth: 1, venus: 2, mars: 3, jupiter: 4, saturn: 5, uranus: 6, neptune: 7, titan: 8, rock: 9 };
  const vec = {
    add: (a, b) => a.map((x, i) => x + b[i]), sub: (a, b) => a.map((x, i) => x - b[i]), scale: (a, k) => a.map((x) => x * k),
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    // Columns of a matrix from a pole and a rotation angle
    spin: (pole, angle) => {
      const z = vec.norm(pole), x0 = vec.norm(Math.abs(z[2]) > 0.999 ? [1, 0, 0] : vec.cross([0, 0, 1], z)), y0 = vec.cross(z, x0), c = Math.cos(angle), k = Math.sin(angle);
      const x = x0.map((v, i) => v * c + y0[i] * k);
      return [...x, ...vec.cross(z, x), ...z];
    },
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); },
  };
  root.Moonshot = Object.assign(root.Moonshot, { createWindow, KIND, vec });
})(globalThis);
