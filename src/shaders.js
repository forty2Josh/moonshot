// Programs for the graphics card: textures made once at the start, then the view, traced per pixel.
(function (root) {
  'use strict';
  const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
`;
  const QUAD = `${HEAD}in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

  // Made once. Crater field: slope (rg), height (b), brightness (a). Noise: two kinds of cloud (rg), puffs (b), ridges (a). Both repeat without a seam
  const BAKE = `${HEAD}
uniform float uWhich; uniform vec2 uSize; out vec4 o;
uvec3 pcg(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(vec2 c, float n, float k){ c = mod(c, n); return vec3(pcg(uvec3(uint(c.x), uint(c.y), uint(k)))) / 4294967295.; }
float soft(vec2 p, float n, float k){ vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float r[4];
  for(int j = 0; j < 4; j++){ vec2 q = vec2(j & 1, j >> 1); float a = rnd(i + q, n, k).x * 6.2831853; r[j] = dot(f - q, vec2(cos(a), sin(a))); }
  return mix(mix(r[0], r[1], u.x), mix(r[2], r[3], u.x), u.y) * 1.4; }
float cells(vec2 p, float n, float k){ vec2 i = floor(p), f = fract(p); float d = 9.; for(int y = -1; y < 2; y++) for(int x = -1; x < 2; x++){ vec2 q = vec2(x, y); d = min(d, length(q + rnd(i + q, n, k).xy - f)); } return d; }
float fbm(vec2 uv, float n, float k, int oct){ float s = 0., a = .5; for(int i = 0; i < oct; i++){ s += a * soft(uv * n, n, k + float(i)); n *= 2.; a *= .52; } return s; }
vec2 pits(vec2 uv){
  float h = 0., bright = 0., n = 3.;
  for(int o = 0; o < 9; o++){
    vec2 p = uv * n, id = floor(p); float k = 40. + float(o);
    for(int y = -1; y < 2; y++) for(int x = -1; x < 2; x++){
      vec2 c = id + vec2(x, y); vec3 r = rnd(c, n, k), s = rnd(c, n, k + 50.); if(r.z > .72) continue;
      vec2 d = p - (c + .5 + (r.xy - .5) * .9); float R = mix(.1, .4, s.x * s.x * s.x), q = length(d) / R; if(q > 2.6) continue;
      float a = atan(d.y, d.x); q *= 1. + .05 * sin(a * 3. + r.x * 20.) + .035 * sin(a * 7. + r.y * 20.) + .02 * sin(a * 13. + s.z * 20.);
      float fresh = s.y * s.y, D = .30 * R * mix(.08, 1., fresh) / n;
      h += D * (q < 1. ? mix(-1., .2, q * q * mix(1., q, .6)) : .2 * exp(-(q - 1.) * 3.4) * smoothstep(2.6, 1.8, q));
      if(R > .24 && o < 5) h += D * .35 * exp(-q * q * 34.);
      if(s.y > .9) bright += (s.y - .9) * 6. * smoothstep(2.6, .9, q) * (.55 + .45 * sin(a * 11. + s.z * 30.) * sin(a * 5. + r.x * 9.));
    }
    n = floor(n * 1.83) + 1.;
  }
  return vec2(h + .010 * fbm(uv, 6., 3., 8), bright);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  if(uWhich < .5){ float e = 1. / uSize.x; vec2 c = pits(uv); float x = pits(uv + vec2(e, 0.)).x - c.x, y = pits(uv + vec2(0., e)).x - c.x; o = vec4(clamp(vec2(x, y) / e * .25 + .5, 0., 1.), clamp(c.x * 8. + .6, 0., 1.), clamp(c.y * .5 + .25 + .5 * fbm(uv, 9., 90., 6), 0., 1.)); }
  else { float n = 6., w = 0., a = .55, z = 6.; for(int i = 0; i < 6; i++){ w += a * (1. - cells(uv * z, z, 20. + float(i)) * 1.15); z *= 2.; a *= .5; }
    float r = 0.; a = .5; z = 5.; for(int i = 0; i < 7; i++){ float q = 1. - abs(soft(uv * z, z, 70. + float(i))) * 2.2; r += a * q * q; z *= 2.; a *= .5; }
    o = clamp(vec4(fbm(uv, n, 1., 8) + .5, fbm(uv, n, 11., 8) + .5, w * .62 + .1, r * .85), 0., 1.); }
}`;

  const VIEW = `${HEAD}
uniform vec2 uSize; uniform float uTan, uUnit; uniform vec3 uRight, uUp, uFwd, uSun, uC0, uC1, uTint0, uTint1, uGalaxy, uCore;
uniform mat3 uAxes0, uAxes1; uniform float uKind0, uKind1, uClouds, uHaze, uTime, uSunSize, uSteps, uFlat; uniform sampler2D uLand, uLife, uRock, uNoise;
out vec4 frag;
const float PI = 3.14159265;
float sat(float x){ return clamp(x, 0., 1.); }
float hash(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 sides(vec3 m){ vec3 w = m * m; w *= w * w; w *= w; w /= w.x + w.y + w.z; w = max(w - .04, 0.); return w / (w.x + w.y + w.z); }
float level(float foot, float S){ return log2(max(foot * S * 1024., 1e-6)); }
vec4 tri(sampler2D t, vec3 p, vec3 w, float S, float lod){ vec4 r = vec4(0.); p = p * S + S * .37;
  if(w.x > .02) r += w.x * textureLod(t, p.yz, lod); if(w.y > .02) r += w.y * textureLod(t, p.zx + .31, lod); if(w.z > .02) r += w.z * textureLod(t, p.xy + .67, lod); return r / dot(w, step(.02, w)); }
vec4 cloudy(vec3 p, float S, float foot){ return tri(uNoise, p, sides(normalize(p)), S, level(foot, S)); }
vec3 place(float lon, float lat){ lon *= PI / 180.; lat *= PI / 180.; return vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)); }

// ---- Air. Light scattered once, followed along the line of sight
struct Air { float H; vec3 ray, mie, soak; float g; };
Air airOf(float k){
  if(k < 1.5) return Air(.00132, vec3(.046, .108, .262), vec3(.018), vec3(.012, .030, .003), .78);
  if(k < 2.5) return Air(.0010, vec3(.0, .01, .03), vec3(.16, .15, .12), vec3(.004, .02, .08), .7);
  if(k < 3.5) return Air(.0032, vec3(.0), vec3(.105, .080, .058), vec3(.010, .045, .095), .70);
  if(k > 7.5) return Air(.016, vec3(.02, .05, .16), vec3(.12, .10, .09), vec3(.02, .05, .16), .6);
  if(k < 4.5) return Air(.0007, vec3(.008, .016, .032), vec3(.010), vec3(0.), .7);
  if(k < 5.5) return Air(.0012, vec3(.012, .02, .032), vec3(.02, .017, .012), vec3(0.), .7);
  return Air(.0013, vec3(.02, .06, .14), vec3(.008), vec3(.02, .004, 0.), .7);
}
// How much more air a slanted ray crosses than one straight up (Schüler's formula)
float slant(float X, float mu){ float c = sqrt(X * PI * .5); if(mu >= 0.) return c / ((c - 1.) * mu + 1.); float s = sqrt(max(1. - mu * mu, 0.)), x = X * s; return min(2. * sqrt(x * PI * .5) * exp(min(X - x, 40.)) - c / ((c - 1.) * -mu + 1.), 1e6); }
vec3 sunThrough(Air a, float r, float mu){ return exp(-(a.ray + a.mie + a.soak) * exp(-max(r - 1., 0.) / a.H) * slant(r / a.H, mu)); }
void addAir(Air a, float wide, vec3 off, vec3 d, float s0, float s1, inout vec3 col, inout vec3 through){
  float o2 = dot(off, off), H = a.H * wide, top = 1. + 9. * H, half2 = top * top - o2; if(half2 <= 0.) return;
  float h = sqrt(half2); s0 = max(s0, -h); s1 = min(s1, h); if(s1 <= s0) return;
  float low = clamp(0., s0, s1), x0 = low > s0 + 1e-7 ? -1. : 0., x1 = low < s1 - 1e-7 ? 1. : 0., dx = (x1 - x0) / 16., j = hash(gl_FragCoord.xy); vec3 depth = vec3(0.), light = vec3(0.), ext = (a.ray + a.mie + a.soak);
  float mu = dot(d, uSun), pr = .0597 * (1. + mu * mu), g2 = a.g * a.g, pm = .1194 * (1. - g2) / (2. + g2) * (1. + mu * mu) / pow(1. + g2 - 2. * a.g * mu, 1.5);
  for(int i = 0; i < 16; i++){
    float x = x0 + (float(i) + j) * dx, L = x < 0. ? low - s0 : s1 - low, s = low + sign(x) * x * x * L, ds = 2. * abs(x) * L * dx, r = sqrt(o2 + s * s);
    float dens = exp(-max(r - 1., 0.) / H) * ds / H; vec3 step_ = ext * dens; float up = dot(-off + d * s, uSun) / r;
    vec3 sun = exp(-ext * exp(-max(r - 1., 0.) / H) * slant(r / H, up)); vec3 seen = exp(-(depth + step_ * .5));
    light += seen * dens * (sun * (a.ray * (pr + .035) + a.mie * (pm + .04)) + (a.ray + a.mie) * .012 * smoothstep(-.25, .1, up)); depth += step_;
  }
  vec3 T = exp(-depth); col = col * T + light * 6.6; through *= T;
}

// ---- Ground with real height: craters at five scales, from one baked field
const float SC[6] = float[6](.9, 5.3, 31., 183., 1080., 5900.); const float WT[6] = float[6](.30, .50, .8, .85, .8, .7);
float amount(int i, float smoother){ return WT[i] * mix(1., i < 2 ? .22 : .5, smoother); }
float height(vec3 m, vec3 w, float r, float foot, float smoother){ float h = 0.; for(int i = 0; i < 4; i++){ float l = level(foot, SC[i]); if(l > 7. || i > 1 && r - h > (i > 2 ? .0008 : .0045)) break; h += (tri(uRock, m, w, SC[i], l).b - .6) / 8. / SC[i] * amount(i, smoother) * uFlat; } return h; }
vec4 slopes(vec3 m, vec3 w, float foot, float smoother){
  vec4 g = vec4(0.); float b = 0.;
  for(int i = 0; i < 6; i++){ float S = SC[i], l = level(foot, S); if(l > 8.) break; float k = amount(i, smoother) * 4.; vec3 p = m * S + S * .37;
    if(w.x > .02){ vec4 t = textureLod(uRock, p.yz, l); g.yz += w.x * (t.rg - .5) * k; b += w.x * (t.a - .25); }
    if(w.y > .02){ vec4 t = textureLod(uRock, p.zx + .31, l); g.zx += w.y * (t.rg - .5) * k; b += w.y * (t.a - .25); }
    if(w.z > .02){ vec4 t = textureLod(uRock, p.xy + .67, l); g.xy += w.z * (t.rg - .5) * k; b += w.z * (t.a - .25); } }
  g.w = b; return g;
}
float spot(vec3 m, float lon, float lat, float r, float rough){ return smoothstep(1.12, .82, acos(clamp(dot(m, place(lon, lat)), -1., 1.)) * 57.2958 / r + rough); }
float maria(vec3 m, float foot){ // the seas, where they really are
  if(m.x < -.2) return max(spot(m, 147., 27., 4.5, 0.), spot(m, -93., -19., 5.5, 0.));
  vec4 n = cloudy(m, .9, foot), q = cloudy(m, 5., foot); float r = (n.r - .5) * 1.5 + (q.g - .5) * .5, s = 0.;
  s = max(s, spot(m, -17., 34., 18.5, r)); s = max(s, spot(m, 18., 27., 11., r)); s = max(s, spot(m, 31., 8., 13.5, r)); s = max(s, spot(m, 59., 17., 7.5, r * .5)); s = max(s, spot(m, 51., -7., 11., r));
  s = max(s, spot(m, 35., -15., 6., r)); s = max(s, spot(m, -16., -20., 12., r)); s = max(s, spot(m, -39., -24., 7., r * .6)); s = max(s, spot(m, -56., 20., 21., r)); s = max(s, spot(m, -46., -3., 15., r)); s = max(s, spot(m, -24., -8., 9., r)); s = max(s, spot(m, 4., 13., 5., r)); s = max(s, spot(m, -28., 8., 8., r));
  s = max(s, spot(m, -25., 57., 6., r)); s = max(s, spot(m, -8., 58., 6., r)); s = max(s, spot(m, 10., 57., 7., r)); s = max(s, spot(m, 27., 55., 6., r)); return s;
}
float rays(vec3 m, float lon, float lat, float reach, float foot){ vec3 c = place(lon, lat); float d = acos(clamp(dot(m, c), -1., 1.)) * 57.2958; if(d > reach) return 0.; vec3 e = normalize(cross(vec3(0., 0., 1.), c)), n = cross(c, e); float a = atan(dot(m, n), dot(m, e)), q = textureLod(uNoise, vec2(a / 2. / PI * 4. + lon * .1, .3 + d * .004), .5).r * .75 + .25 * cloudy(m, 8., foot).b; return (smoothstep(.54, .74, q) * smoothstep(reach, reach * .05, d) * .8 + .8 * smoothstep(reach * .09, reach * .04, d)) * (.7 + .6 * cloudy(m, 6., foot).g); }

// Follow the ray over the terrain. Returns the distance along it, or -1
float overGround(vec3 off, vec3 d, float s0, mat3 ax, float px, float b, float smoother, float hi){
  float o2 = dot(off, off), top = 1. + hi, q = top * top - o2; if(q <= 0.) return -9.; float h = sqrt(q), s = max(s0, -h), deep = .986, end = o2 < deep * deep ? -sqrt(deep * deep - o2) : h;
  float s_ = s, gap = 1.;
  for(int i = 0; i < 90; i++){ if(float(i) > uSteps || s > end) break; vec3 P = -off + d * s; float r = sqrt(o2 + s * s), foot = px * (s + b); vec3 m = (P / r) * ax; gap = r - 1. - height(m, sides(m), r - 1., foot, smoother);
    if(gap < foot * .3){ float a = s_, c = s; for(int j = 0; j < 5; j++){ float mid = .5 * (a + c); vec3 Q = -off + d * mid; float R = sqrt(o2 + mid * mid); vec3 n = (Q / R) * ax; if(R - 1. - height(n, sides(n), 0., foot, smoother) < foot * .3) c = mid; else a = mid; } return c; }
    s_ = s; s += max(gap / (max(-s / r, 0.) + .34), foot); }
  return gap < .0012 ? s : -9.;
}
float shaded(vec3 P, mat3 ax, float foot, float smoother){ float r0 = length(P), lit = 1., t = foot * 3.; for(int i = 0; i < 9; i++){ vec3 Q = P + uSun * t; float r = length(Q); vec3 m = (Q / r) * ax; float gap = r - 1. - height(m, sides(m), r - 1., max(foot, t * .03), smoother); lit = min(lit, .5 + gap / (t * .012)); if(lit < 0. || r > 1.012) break; t += max(gap * 1.6, t * .5); } return sat(lit); }

vec3 rockColor(vec3 P, vec3 n, vec3 view, float foot, mat3 axes, vec3 tint, float kind, float sea, float shade){
  bool luna = kind < .5; vec3 m = n * axes, w = sides(m); vec4 g = slopes(m, w, foot, sea);
  vec3 up = m, k = g.xyz - up * dot(g.xyz, up), bn = normalize(axes * normalize(up - k * 1.15));
  vec4 c0 = cloudy(m, 1.3, foot), c1 = cloudy(m, 9., foot), c2 = cloudy(m, 160., foot);
  float tone = luna ? mix(.42, .165, sea) : mix(.36, .26, smoothstep(.45, .62, c0.g)); tone *= .74 + .30 * c0.r + .16 * c1.g + .10 * c2.r; tone += (luna ? .10 : .13) * clamp(g.w, -.6, .9) * (1. - .55 * sea);
  if(luna){ tone += .24 * rays(m, -11., -43., 75., foot) + .09 * rays(m, -20., 10., 17., foot) + .08 * rays(m, -38., 8., 12., foot) + .13 * rays(m, -47., 24., 7., foot) + .13 * rays(m, 47., 16., 11., foot) + .12 * rays(m, 100., -40., 40., foot) + .12 * rays(m, 170., 5., 30., foot); tint *= mix(vec3(1.02, 1., .97), vec3(.94, .98, 1.06), sea * smoothstep(.4, .6, c0.g)); }
  else tone += .2 * rays(m, 30., -11., 60., foot) + .18 * rays(m, -120., 40., 70., foot) + .16 * rays(m, 150., -30., 50., foot) + .15 * rays(m, -40., 58., 50., foot);
  float mu0 = dot(bn, uSun), mu = max(dot(bn, -view), .06), flat_ = dot(n, uSun), day = smoothstep(-.012, .03, flat_) * shade;
  float light = mu0 > 0. ? mix(1.8 * mu0 / (mu0 + mu), mu0 * 1.25, .42) * day : 0.;
  light *= 1. + .28 * pow(sat(dot(-view, uSun)), 24.); // no shadows seen when the Sun is right behind you
  vec3 low = luna ? vec3(.013, .018, .027) * smoothstep(-.1, .6, m.x) * (.4 + .6 * max(dot(bn, axes[0]), 0.)) : vec3(.0022, .0024, .003);
  low += vec3(.018, .017, .016) * smoothstep(.0, .3, flat_) * tone; // light from the ground around it
  return tint * tone * light * 1.55 + low * tone * 1.6;
}

// ---- Earth
vec3 twist(vec3 p, vec3 c, float k, float r){ float d = 1. - dot(p, c); if(d > r * 4.) return p; float a = k * exp(-d / r), s = sin(a), q = cos(a); return p * q + cross(c, p) * s + c * dot(c, p) * (1. - q); }
float clouds(vec3 e, float foot, out float thick){
  vec3 p = e; float ca = cos(uClouds * .25), sa = sin(uClouds * .25); p.xy = mat2(ca, -sa, sa, ca) * p.xy;
  p = twist(p, place(-34., 54.), 2.0, .011); p = twist(p, place(165., 46.), 2.2, .012); p = twist(p, place(60., -52.), -2.2, .013); p = twist(p, place(-120., -50.), -2.1, .015); p = twist(p, place(-60., 20.), 3.6, .003); p = twist(p, place(125., 16.), 3.8, .004); p = twist(p, place(10., -56.), -2., .012); p = twist(p, place(-150., 50.), 2., .012);
  vec4 w = cloudy(p, .55, foot); vec3 v = p + .22 * vec3(w.r - .5, w.g - .5, w.r - w.g); vec3 stretch = v * vec3(1., 1., 1.5);
  vec4 a = cloudy(stretch, .62, foot), b = cloudy(v, 2.7, foot), c = cloudy(p, 13., foot), d = cloudy(p, 74., foot), f = cloudy(p, 420., foot);
  float lat = abs(e.z), wet = .05 * exp(-pow((e.z - .1) / .11, 2.)) + .085 * smoothstep(.5, .72, lat) - .075 * exp(-pow((lat - .4) / .13, 2.));
  float n = .44 * a.r + .27 * b.g + .15 * c.b + .10 * d.b + .06 * f.b + wet; thick = n; return smoothstep(.515, .675, n) * .96 + .14 * smoothstep(.5, .75, a.g * .6 + b.r * .4);
}
vec3 earthColor(vec3 n, vec3 view, float foot, mat3 axes, vec3 sunlight){
  vec3 e = n * axes, sun = uSun * axes; vec4 n0 = cloudy(e, 1.6, foot), n1 = cloudy(e, 9., foot), n2 = cloudy(e, 55., foot), n3 = cloudy(e, 330., foot);
  vec2 j = (n0.rg - .5) * .035 + (n1.rg - .5) * .014; float lat = asin(clamp(e.z, -1., 1.)), lon = atan(e.y, e.x); vec2 uv = vec2(lon / 2. / PI + .5, .5 - lat / PI) + j * vec2(.5, 1.);
  float ml = max(level(foot, .16) + 1., 1.); vec4 L = textureLod(uLand, uv, ml), F = textureLod(uLife, uv, max(ml - 1., 0.)); float rough = (n1.r - .5) * .7 + (n2.r - .5) * .55 + (n3.g - .5) * .3, edge = L.r + rough;
  float w = clamp(foot * 30., .03, .2), land = smoothstep(.5 - w, .5 + w, edge), ice = smoothstep(.35, .65, L.g + rough * .5), al = abs(lat), ml_ = smoothstep(1.24, 1.33, al + (n1.g - .5) * .3) * step(0., lat); ice = max(ice, ml_); 
  float hi = L.b * (.35 + 1.1 * n1.a) * 1.1, dry = sat(F.g * 1.15 + (n1.g - .5) * .9), wet = sat(F.b + (n1.r - .5) * .5);
  vec3 ground = mix(vec3(.105, .125, .045), vec3(.225, .205, .10), smoothstep(.35, .65, n0.g * .5 + n1.r * .5)); ground = mix(ground, vec3(.030, .065, .022), wet * .9); ground = mix(ground, mix(vec3(.46, .34, .15), vec3(.60, .47, .25), n1.b), dry); ground = mix(ground, vec3(.055, .075, .042), smoothstep(.82, .98, al) * (1. - smoothstep(1.13, 1.2, al)) * .8); ground = mix(ground, vec3(.19, .17, .13), smoothstep(1.12, 1.2, al));
  ground = mix(ground, vec3(.20, .155, .115), sat(hi * 1.3) * .8); ground *= .68 + .5 * n2.g + .22 * n3.r; float snow = smoothstep(.62, .95, hi + al * .35 + (n2.a - .5) * .5) * smoothstep(.1, .35, L.b); 
  float winter = smoothstep(.80, 1.02, al + (n1.r - .5) * .35 - .55 * sun.z * sign(lat)); snow = max(snow, winter * .85 * (1. - .5 * wet));
  vec3 bump = vec3(0.); float relief = (.05 + 1.5 * L.b) * land; vec3 t = normalize(sun - e * dot(sun, e)); float eps = max(foot * 1.5, .0012); relief *= (cloudy(normalize(e + t * eps), 9., foot).a - n1.a) / eps * .012 + (cloudy(normalize(e + t * eps), 55., foot).a - n2.a) / eps * .0018;
  float shelf = smoothstep(.12, .5, L.r + rough * .4); vec3 sea = mix(vec3(.006, .022, .062), vec3(.012, .085, .105), shelf * .75); sea *= .85 + .3 * n1.g;
  vec3 c = mix(sea, ground, land); c = mix(c, vec3(.80, .85, .90) * (.86 + .22 * n2.r), max(ice, snow * land));
  float mu = dot(n, uSun); c *= clamp(1. - relief, .35, 1.7);
  vec3 hv = normalize(uSun - view); float nh = max(dot(n, hv), 0.), wind = mix(900., 240., n0.r), fres = .03 + .97 * pow(1. - max(dot(-view, hv), 0.), 5.), glint = (1. - land) * (1. - ice) * (pow(nh, wind) + .10 * pow(nh, 36.)) * (.5 + fres * 6.) * (.6 + .8 * n2.b) * 1.3;
  float thick, cl = clouds(e, foot, thick), th2, s1 = clouds(normalize(e + t * .0045), foot, th2), below = clouds(normalize(e + t * .010), max(foot, .002), th2);
  vec3 amb = vec3(.030, .046, .072) * smoothstep(-.10, .35, mu);
  vec3 lit = c * (sunlight * max(mu, 0.) * 1.5 * (1. - .62 * below * smoothstep(.0, .2, mu)) + amb) + glint * sunlight * (1. - cl);
  float puff = clamp(1. + (cl - s1) * .6 + (thick - .60) * 1.1, .55, 1.3); vec3 top = vec3(1., 1.01, 1.03) * 1.12 * (sqrt(sunlight) * (max(mu, 0.) * 1.25 + .05 * smoothstep(-.06, .1, mu)) * puff + amb * 1.5);
  lit = mix(lit, top, cl);
  float grid = smoothstep(.44, .66, n2.b * .55 + n3.b * .45), city = pow(F.r, 1.5) * (.12 + 2.4 * grid * grid) * land; city += land * .22 * smoothstep(.62, .80, n2.b * .7 + n3.b * .3) * smoothstep(.45, .6, n0.r) * (1. - dry) * (1. - ice) * smoothstep(1.15, .9, al);
  lit += vec3(1., .66, .32) * city * 1.5 * smoothstep(.03, -.12, mu) * (1. - cl * .82) + vec3(.007, .010, .017) * (.5 + 2.5 * cl + 1.2 * land) * smoothstep(.1, -.1, mu);
  return lit;
}

// ---- Mars, with its real landmarks
float marsDark(vec3 m, float r){ float s = 0.; s = max(s, spot(m, 69., 10., 9., r) ); s = max(s, spot(m, 72., -2., 8., r)); s = max(s, spot(m, 5., -4., 9., r * 1.3)); s = max(s, spot(m, -20., -8., 10., r)); s = max(s, spot(m, -32., 45., 15., r)); s = max(s, spot(m, -40., -28., 17., r)); s = max(s, spot(m, 20., -28., 16., r)); s = max(s, spot(m, 105., -18., 17., r)); s = max(s, spot(m, 140., -24., 18., r)); s = max(s, spot(m, 170., -34., 18., r)); s = max(s, spot(m, -88., -26., 8., r)); s = max(s, spot(m, -140., -42., 18., r)); s = max(s, spot(m, 110., 48., 13., r)); return s; }
float cone(vec3 m, float lon, float lat, float r){ float d = acos(clamp(dot(m, place(lon, lat)), -1., 1.)) * 57.2958 / r; return smoothstep(1., 0., d) - 1.35 * smoothstep(.15, .1, d) * .35; }
vec3 marsColor(vec3 n, vec3 view, float foot, mat3 axes, vec3 sunlight, float shade){
  vec3 m = n * axes, w = sides(m); vec4 a = cloudy(m, 1.1, foot), b = cloudy(m, 7., foot), c = cloudy(m, 48., foot), q = cloudy(m, 420., foot); float north = smoothstep(-.05, .3, m.z + (a.r - .5) * .5);
  vec4 g = slopes(m, w, foot, .35 + .6 * north); vec3 k = g.xyz - m * dot(g.xyz, m); vec3 t = normalize(uSun * axes - m * dot(uSun * axes, m)); vec3 m2 = normalize(m + t * .012); float h = 0.;
  h += 3.2 * (cone(m2, -134., 18.6, 5.5) - cone(m, -134., 18.6, 5.5)) + 2.4 * (cone(m2, -104., 11., 4.) - cone(m, -104., 11., 4.)) + 2.2 * (cone(m2, -113., 1., 3.6) - cone(m, -113., 1., 3.6)) + 2.2 * (cone(m2, -120., -9., 4.) - cone(m, -120., -9., 4.));
  float lon = atan(m.y, m.x) * 57.2958, lat = asin(clamp(m.z, -1., 1.)) * 57.2958, along = smoothstep(-96., -86., lon) * smoothstep(-30., -48., lon), mid = -8.5 - 4.5 * smoothstep(-90., -45., lon) + (b.r - .5) * 7. + (c.g - .5) * 1.6, wide = mix(1.1, 2.6, smoothstep(.5, 0., abs(lon + 70.) / 22.)) * (.7 + .6 * b.g), can = along * smoothstep(wide, wide * .45, abs(lat - mid)), rim = along * smoothstep(wide * 1.5, wide, abs(lat - mid)) - can;
  float dark = marsDark(m, (a.g - .5) * 1.6 + (b.r - .5) * 1.1 + (c.r - .5) * .4), dust = smoothstep(.4, .65, a.r * .6 + b.g * .4);
  vec3 col = mix(vec3(.40, .165, .068), vec3(.52, .255, .118), dust * .8); col = mix(col, vec3(.58, .33, .175), max(spot(m, 70., -42., 17., (a.r - .5) * .6), spot(m, -43., -50., 9., 0.)) * .8); col = mix(col, vec3(.120, .072, .054), dark * .86); col *= .72 + .22 * c.g + .20 * q.r + .16 * clamp(g.w, -.6, .8); col = mix(col, vec3(.27, .125, .07), can * .8);
  float cap = max(smoothstep(.972, .984, m.z + (b.r - .5) * .05 + (c.a - .5) * .012), smoothstep(.984, .992, -m.z + (b.g - .5) * .04)); col = mix(col, vec3(.86, .85, .84), cap);
  vec3 bn = normalize(axes * normalize(m - k * 1.05 + (vec3(c.r, c.g, c.b) - .5) * .22 + (vec3(q.r, q.g, q.b) - .5) * .16)); float flat_ = dot(n, uSun), mu0 = max(dot(bn, uSun), 0.) * smoothstep(-.02, .05, flat_) * shade;
  float slope = 1. + clamp(h * 1.4, -.55, .6) - rim * .5 * sign((lat - mid) * t.z); vec3 sky = vec3(.075, .052, .036) * smoothstep(-.15, .3, flat_);
  vec3 o = col * (sunlight * mu0 * slope * 1.75 + sky); return o;
}

// ---- Worlds of cloud
vec4 bands(vec3 m, float S, vec3 squash, float foot, float drift){ float a = uClouds * drift, c = cos(a), s = sin(a); m.xy = mat2(c, -s, s, c) * m.xy; return tri(uNoise, m * squash, sides(m), S, level(foot, S)); }
vec3 gasColor(vec3 n, vec3 view, float foot, float kind, mat3 axes, vec3 tint, float ringShade){
  vec3 m = n * axes; float z = m.z, mu0 = dot(n, uSun), mu = max(dot(n, -view), 0.); vec3 c = tint; float glow = 0.;
  if(kind < 2.5){ // Venus: sulphuric cloud, faintly streaked in a sideways Y
    float lean = z * z * 1.5; vec3 p = m; float ca = cos(lean), sa = sin(lean); p.xy = mat2(ca, -sa, sa, ca) * p.xy; vec4 a = bands(p, .7, vec3(1., 1., 2.6), foot, 1.), b = bands(p, 3.1, vec3(1., 1., 3.4), foot, 1.), d = bands(p, 40., vec3(1., 1., 2.), foot, 1.);
    float s = a.r * .5 + b.g * .3 + d.r * .2; c = mix(vec3(.84, .72, .49), vec3(.95, .87, .69), smoothstep(.25, .75, s)); c *= .90 + .10 * b.r + .10 * d.g; }
  else if(kind < 4.5){ // Jupiter
    vec4 w = bands(m, .9, vec3(1., 1., 2.2), foot, .8), v = bands(m, 4.2, vec3(1., 1., 2.6), foot, .8); float lat = z + (w.r - .5) * .045 + (v.g - .5) * .030;
    vec2 s = vec2(atan(m.y, m.x) - .6, z + .37) / vec2(.215, .098); float rr = length(s), swirl = 3.4 * exp(-rr * rr * .55); // the Red Spot turns everything round it
    vec3 p = twist(m, normalize(vec3(cos(.6), sin(.6), -.398)), 5., .010); vec4 f = bands(p + vec3(0., 0., (w.g - .5) * .06), 7.5, vec3(1., 1., 3.2), foot, 1.), h = bands(p + (v.rgb - .5) * .06, 24., vec3(1., 1., 2.2), foot, 1.), k = bands(p, 170., vec3(1., 1., 1.6), foot, 1.);
    float belt = .5 + .5 * sin(lat * 25.5 + 1.2 * sin(lat * 8.6) + .35), edge = 1. - abs(belt * 2. - 1.); float N = smoothstep(.115, .15, z) * smoothstep(.31, .25, z), S = smoothstep(-.10, -.14, z) * smoothstep(-.36, -.30, z);
    c = mix(vec3(.86, .79, .68), vec3(.60, .40, .26), smoothstep(.42, .85, belt) * (1. - .7 * smoothstep(.45, .8, abs(z)))); c = mix(c, vec3(.55, .315, .19), max(N * .55, S * .45)); c = mix(c, vec3(.90, .86, .78), smoothstep(.09, .03, abs(z + .01)) * .55); c = mix(c, vec3(.44, .43, .45), smoothstep(.72, .95, abs(z)) * .75);
    float curl = (f.r - .5) * 1.0 + (h.g - .5) * .9 + (k.r - .5) * .6; c *= 1. + curl * (.38 + .5 * edge); c = mix(c, vec3(.93, .90, .84), smoothstep(.60, .74, h.b) * .35 * edge); c = mix(c, vec3(.40, .45, .55), smoothstep(.60, .70, f.g) * smoothstep(.12, .06, abs(z - .10)) * .6);
    float ang = atan(s.y, s.x); c = mix(c, vec3(.88, .83, .75), smoothstep(.35, 0., abs(rr - 1.22)) * .75); c = mix(c, mix(vec3(.60, .235, .13), vec3(.74, .36, .22), .5 + .5 * sin(rr * 13. - ang * 1. + h.r * 5.)), smoothstep(1.06, .86, rr) * .93);
    for(int i = 0; i < 7; i++){ float l = float(i) * .34 + 2.2; vec2 o = vec2(mod(atan(m.y, m.x) - l + 9.42478, 6.2831853) - PI, z + .555) / vec2(.055, .036); c = mix(c, vec3(.92, .90, .86), smoothstep(1., .7, length(o)) * .75); } }
  else if(kind < 5.5){ vec4 w = bands(m, 1.3, vec3(1., 1., 3.), foot, .8), f = bands(m, 8., vec3(1., 1., 5.), foot, .8), h = bands(m, 60., vec3(1., 1., 3.), foot, .8); float lat = z + (w.r - .5) * .012, b = .5 + .5 * sin(lat * 31. + 1.4 * sin(lat * 12.));
    c = mix(vec3(.84, .74, .54), vec3(.68, .56, .38), b * .8); c = mix(c, vec3(.90, .82, .64), smoothstep(.16, .04, abs(z)) * .6); c *= .93 + .16 * (f.r - .5) + .14 * (h.g - .5) + .10 * sin(lat * 118. + 3.); float hex = cos(PI / 6.) / cos(mod(atan(m.y, m.x), PI / 3.) - PI / 6.), pr = length(m.xy) / hex; c = mix(c, vec3(.50, .52, .44), smoothstep(.62, .95, abs(z)) * .55); if(z > 0.) c *= 1. - .22 * smoothstep(.012, 0., abs(pr - .215)); }
  else if(kind < 6.5){ vec4 w = bands(m, 1.1, vec3(1., 1., 3.), foot, .6), h = bands(m, 22., vec3(1., 1., 4.), foot, .6); c = tint * (1. + .10 * smoothstep(.45, .85, z) + .07 * (w.r - .5) + .07 * (h.r - .5) + .025 * sin(z * 15.)); }
  else if(kind < 7.5){ vec4 w = bands(m, 1.2, vec3(1., 1., 2.8), foot, 1.), f = bands(m, 6., vec3(1., 1., 5.), foot, 1.), h = bands(m, 44., vec3(1., 1., 4.), foot, 1.); c = tint * (1. + .42 * (w.r - .5) + .28 * (f.g - .5) + .2 * (h.r - .5) + .07 * sin(z * 15. + w.g * 2.)); vec2 s = vec2(atan(m.y, m.x) - .5, z + .35) / vec2(.17, .07); float rr = length(s); c *= 1. - .45 * smoothstep(1.1, .5, rr); c = mix(c, vec3(.86, .92, 1.), smoothstep(.56, .72, f.r * .6 + h.b * .4) * (smoothstep(.2, .4, abs(z)) * .5 + .9 * smoothstep(.35, .0, abs(rr - 1.25)) * step(s.y, 0.)) * smoothstep(.85, .6, abs(z))); }
  else c = tint * (.95 + .12 * (cloudy(m, 1.2, foot).r - .5));
  float limb = pow(mu, kind < 2.5 || kind > 7.5 ? .22 : .36), soft_ = kind > 7.5 || kind < 2.5 ? .20 : .05;
  vec3 col = c * max(smoothstep(-soft_, .95, mu0) * 1.32, 0.) * limb * ringShade;
  float dusk = smoothstep(-.02, .22, mu0); col *= mix(vec3(1., .72, .48), vec3(1.), dusk);
  if(kind > 7.5) col += vec3(.45, .4, .85) * pow(1. - mu, 5.) * smoothstep(-.3, .3, mu0) * .8;
  if(kind > 2.5 && mu0 < .05){ float night = smoothstep(.05, -.08, mu0); col += c * vec3(.026, .028, .038) * night; // starlight, then storms and the aurora
    if(kind < 5.5){ vec4 st = cloudy(m, 5., foot); vec3 cell = floor(m * 24.); float t = floor(uTime * 5.), r = fract(sin(dot(cell, vec3(12.99, 78.23, 37.72)) + t * 1.37) * 43758.55); vec3 q = fract(m * 24.) - .5; col += night * step(.9965, r) * vec3(.55, .65, 1.) * exp(-dot(q, q) * 26.) * (.25 + 1.6 * st.b * st.b) * .8;
      float ring = exp(-pow((abs(z) - .955 - (st.r - .5) * .012) / .006, 2.)); col += night * ring * (.45 + st.g) * vec3(.16, .10, .42); } }
  return col;
}

vec4 ringAt(float R, float foot){ // Saturn's rings, from the inside out: C, B, the Cassini gap, A with Encke's gap, and F
  float fine = textureLod(uNoise, vec2(R * 5.3, .21), level(foot, 5.3)).r, finer = textureLod(uNoise, vec2(R * 27., .73), level(foot, 27.)).g, grain = (fine - .5) * 1.5 + (finer - .5) * 1.1;
  float C = smoothstep(1.235, 1.245, R) * smoothstep(1.527, 1.523, R), B = smoothstep(1.523, 1.53, R) * smoothstep(1.953, 1.949, R), A = smoothstep(2.022, 2.03, R) * smoothstep(2.271, 2.267, R) * (1. - .95 * smoothstep(.006, .002, abs(R - 2.214))), gap = smoothstep(1.95, 1.96, R) * smoothstep(2.03, 2.02, R), F = smoothstep(.006, 0., abs(R - 2.326));
  float wide = textureLod(uNoise, vec2(R * 1.9, .47), 0.).a; grain += (wide - .5) * .9; float a = C * (.13 + .22 * sat(grain + .2)) + B * (.86 + .16 * grain) + A * (.62 + .13 * grain) + gap * .09 * (1. + grain) + F * .25; vec3 c = mix(vec3(.50, .44, .37), vec3(.86, .755, .60), B) * (1. + .42 * grain); c = mix(c, vec3(.66, .60, .51) * (1. + .26 * grain), A); return vec4(c, sat(a));
}
vec3 milkyWay(vec3 d){ float z = dot(d, uGalaxy), core = dot(d, uCore); vec4 n = tri(uNoise, d, sides(d), .8, 0.), q = tri(uNoise, d, sides(d), 3.7, 0.);
  float band = exp(-pow(z * mix(6.5, 3.6, sat(core)), 2.)), bulge = exp(-(1. - core) * 9.), lane = smoothstep(.44, .68, n.r * .5 + q.r * .3 + q.a * .25) * exp(-pow((z + (n.g - .5) * .12) * 11., 2.)) * smoothstep(-.5, .5, core);
  vec4 f = tri(uNoise, d, sides(d), 13., 0.); float knots = pow(sat(n.g * .5 + q.r * .3 + f.b * .35), 2.6) * 2.2; return (vec3(.021, .022, .030) * band * knots + vec3(.040, .033, .026) * bulge * (.3 + knots) * exp(-z * z * 14.)) * (1. - .72 * lane) * (.8 + .5 * f.g); }

void main(){
  vec2 q = (2. * gl_FragCoord.xy - uSize) / uUnit; float px = 2. * uTan / uUnit;
  vec3 d = normalize(uFwd + uTan * (q.x * uRight + q.y * uUp)), col = milkyWay(d) * uHaze, through = vec3(1.); float cover = 0.;
  for(int i = 0; i < 2; i++){ // the farther world comes first
    vec3 c = i == 0 ? uC0 : uC1, tint = i == 0 ? uTint0 : uTint1; float kind = i == 0 ? uKind0 : uKind1; if(kind < -.5) continue;
    mat3 axes; if(i == 0) axes = uAxes0; else axes = uAxes1;
    float b = dot(d, c), dist = length(c); vec3 off = c - b * d; float o2 = dot(off, off), o = sqrt(o2); bool gassy = kind > 3.5 && kind < 8.5 || kind > 1.5 && kind < 2.5, rocky = kind < .5 || kind > 8.5, aired = !rocky;
    vec4 ring = vec4(0.); float rt = -1.;
    if(kind > 4.5 && kind < 6.5){
      vec3 pole = axes[2]; float dn = dot(d, pole); rt = dot(c, pole) / (abs(dn) < 1e-5 ? 1e-5 : dn);
      if(rt > 0. && rt < dist + 6.){ vec3 p = d * rt - c; float R = length(p), foot = px * rt / max(abs(dn), .02); 
        if(kind < 5.5){ if(R > 1.2 && R < 2.35){ ring = ringAt(R, foot); float back = dot(p, uSun), shade = back < 0. ? smoothstep(.985, 1.01, length(p - back * uSun)) : 1., same = dot(uSun, pole) * -dn; 
          float lit = same > 0. ? 1. : .55 * (1. - ring.a) + .05, near = pow(sat(dot(d, uSun)), 8.); ring.rgb *= (lit + near * .8 * (1. - ring.a)) * shade * 1.05 * smoothstep(0., .06, abs(dot(uSun, pole))) + .004; } }
        else { float e = smoothstep(.010 + foot, .002, abs(R - 2.006)); ring = vec4(vec3(.20), .45 * e + .12 * smoothstep(.004 + foot, 0., abs(R - 1.75)) + .10 * smoothstep(.004 + foot, 0., abs(R - 1.87))); } } }
    float edge = px * max(b, 0.), a = 1. - smoothstep(1. - edge, 1. + edge * .2, o), sh = o2 < 1. ? -sqrt(1. - o2) : 0.; bool hit = a > 0. && b > 0. && (o2 >= 1. || sh > -b); float shade = 1.; vec3 P = -off + d * sh, m = vec3(0.); float sea = 0.;
    bool relief = (rocky || kind > 2.5 && kind < 3.5) && dist < 1.12 && uSteps > 0.;
    if(relief){ vec3 rough = normalize(o2 < 1. ? P : -off) * axes; sea = kind < .5 ? maria(rough, .002) : kind < 3.5 ? .35 + .6 * smoothstep(-.05, .3, rough.z) : .25;
      float s = overGround(off, d, -b, axes, px, b, sea, .0042 * uFlat + 1e-6); if(s > -8.){ hit = true; a = 1.; sh = s; P = -off + d * s; } else if(o2 > .985) hit = false; }
    else if(hit && kind < .5) sea = maria(normalize(P) * axes, px * (sh + b)); else if(!gassy) sea = .25;
    float r = length(P), s1 = hit ? sh : 1e3; vec3 n = P / r, w = vec3(0.);
    if(rt > 0. && hit && rt > sh + b || rt > 0. && !hit){ col = mix(col, ring.rgb, ring.a); through *= 1. - ring.a; ring.a = 0.; }
    if(hit){
      float foot = px * (sh + b) / max(dot(n, -d), .16); vec3 sunlight = vec3(1.); if(aired){ Air A = airOf(kind); if(kind < 3.5 && kind > .5) sunlight = sunThrough(A, 1., dot(n, uSun)); }
      if(relief && dot(n, uSun) > -.04) shade = shaded(P, axes, px * (sh + b), sea);
      if(rocky) w = rockColor(P, n, d, foot, axes, tint, kind, sea, shade); else if(kind < 1.5) w = earthColor(n, d, foot, axes, sunlight); else if(kind > 2.5 && kind < 3.5) w = marsColor(n, d, foot, axes, sunlight, shade);
      else { float rs = 1.; if(kind > 4.5 && kind < 5.5){ vec3 pole = axes[2]; float k = -dot(n, pole) / dot(uSun, pole); if(k > 0.) rs = 1. - .88 * ringAt(length(n + uSun * k), .01).a; } w = gasColor(n, d, foot, kind, axes, tint, rs); }
      col = mix(col, w, a); through *= 1. - a; cover = max(cover, a);
    }
    if(aired){ Air A = airOf(kind); float wide = max(1., 1.4 * px * dist / A.H * smoothstep(1.05, 1.6, dist)); addAir(A, wide, off, d, -b, s1, col, through);
      if(kind < 1.5 || kind > 3.5 && kind < 7.5){ float lo = kind < 1.5 ? 1.0132 : 1.0062, hi = kind < 1.5 ? 1.0158 : 1.0090; vec3 Q = -off + d * max(-sqrt(max(hi * hi - o2, 0.)), -b); float hh = sqrt(max(hi * hi - o2, 0.)), hl = sqrt(max(lo * lo - o2, 0.)), L = max(min(hh, s1) - max(-hh, -b), 0.) - max(min(hl, s1) - max(-hl, -b), 0.); col += L * smoothstep(.10, -.12, dot(normalize(Q), uSun)) * (kind < 1.5 ? vec3(.10, .24, .07) : vec3(.16, .08, .20)) * .55 / max(1., wide * .5); } }
    if(ring.a > 0.){ col = mix(col, ring.rgb, ring.a); through *= 1. - ring.a; }
  }
  float s = acos(clamp(dot(d, uSun), -1., 1.)), size = max(uSunSize, px * 1.4); vec3 seen = through * (1. - cover);
  float disc = smoothstep(size * 1.08, size * .92, s); col += seen * vec3(1., .97, .90) * (disc * 9. + .30 * exp(-s / (size * 1.5 + .004)) + .10 * exp(-s * 26.) + .035 * exp(-s * 7.));
  col = max(col, 0.) * .60; col = (col * (2.51 * col + .03)) / (col * (2.43 * col + .59) + .14); // film-like response
  col = pow(sat(1.) * clamp(col, 0., 1.), vec3(1. / 2.2)); col += (hash(gl_FragCoord.xy + 17.) - .5) / 255.;
  frag = vec4(col, dot(through, vec3(.333)));
}`;

  // Stars: single points, hidden behind worlds and drowned by bright air
  const STAR_V = `${HEAD}
in vec3 dir; in vec2 look; uniform vec2 uSize; uniform float uTan, uUnit, uDpr, uHaze, uTime; uniform vec3 uRight, uUp, uFwd, uC0, uC1; uniform float uKind0, uKind1; out vec3 tone; out float big;
float hid(vec3 c, float kind){ if(kind < -.5) return 1.; float b = dot(dir, c); if(b < 0.) return 1.; float o = length(c - b * dir), h = kind < .5 || kind > 8.5 ? 1.004 : kind > 7.5 ? 1.06 : 1.012; return smoothstep(h - .004, h + .004, o); }
void main(){
  float z = dot(dir, uFwd); gl_Position = z > .01 ? vec4(dot(dir, uRight) / z / uTan * uUnit / uSize.x, dot(dir, uUp) / z / uTan * uUnit / uSize.y, 0., 1.) : vec4(9., 9., 9., 1.);
  float f = pow(10., -.4 * look.x) * 9., s = sqrt(f); big = clamp(s, .55, 4.2); gl_PointSize = (3.0 + 2.6 * big) * uDpr;
  vec3 c = mix(vec3(.68, .80, 1.), look.y > .45 ? vec3(1., .74, .50) : vec3(1., .97, .92), smoothstep(0., look.y > .45 ? 1. : .45, look.y)); tone = c * clamp(.42 + f * 1.1, 0., 2.4) * uHaze * hid(uC0, uKind0) * hid(uC1, uKind1);
}`;
  const STAR_F = `${HEAD}
in vec3 tone; in float big; out vec4 frag; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); if(r > 1.) discard; float core = exp(-r * r * (6. + 2.4 * big)), halo = big > 1.6 ? .10 * exp(-r * 4.) : 0.; frag = vec4(tone * (core + halo) * (1. - r * r), 0.); }`;

  // What is between you and the view: hot gas, lens flare, glass, and the window frame or the telescope's eyepiece
  const GLASS = `${HEAD}
uniform vec2 uSize; uniform float uUnit, uDpr, uGlow, uTime, uFlare, uScope, uSill, uBurn, uFog, uFade; uniform vec2 uSunXY; uniform vec3 uCabin, uGas, uFogColor; uniform sampler2D uNoise; out vec4 frag;
float hash(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float box(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){
  vec2 P = gl_FragCoord.xy, q = (2. * P - uSize) / uUnit; vec3 add = vec3(0.); float dim = 1.;
  if(uGlow > .004){ // gas heated by the shield, streaming up past the glass
    vec2 e = q - vec2(.12 * sin(uTime * .7), -1.75); float r = length(e), a = atan(e.x, e.y), t = uTime;
    float bend = (textureLod(uNoise, vec2(a * .35, r * .22 - t * .55), 2.).r - .5) * .12; a += bend * smoothstep(.4, 2.2, r);
    float sheet = textureLod(uNoise, vec2(a * 1.15 + .1, r * .055 - t * .50), 3.6).r * .55 + textureLod(uNoise, vec2(a * 3.4 + .5, r * .07 - t * .85), 3.).g * .45, thread = textureLod(uNoise, vec2(a * 4.6, r * .09 - t * 1.25), 2.).a, spark = textureLod(uNoise, vec2(a * 5.1, r * .55 - t * 2.6), 0.).b;
    float body = exp(-max(r - .62, 0.) * 1.35), wisp = smoothstep(.30, .80, sheet) * exp(-max(r - .7, 0.) * .62), hair = pow(thread, 4.) * exp(-max(r - .7, 0.) * .8), beat = .86 + .14 * sin(t * 23. + sin(t * 9.7) * 2.);
    vec3 hot = vec3(1., .86, .66), gas = mix(vec3(1., .40, .16), uGas, smoothstep(.75, 2.2, r)); dim = 1. - uGlow * (.35 + .45 * body);
    add += uGlow * beat * (gas * (body * .80 + wisp * .80 + hair * .45) + hot * (exp(-max(r - .5, 0.) * 2.6) * 1.15 + wisp * wisp * exp(-max(r - .6, 0.) * 1.5) * .5 + smoothstep(.80, .95, spark) * exp(-max(r - .8, 0.) * 1.3) * .5));
  }
  if(uBurn > .004){ float r = length(q - vec2(0., -1.5)), n = textureLod(uNoise, vec2(q.x * .15, uTime * 1.7), 3.).r; add += uBurn * vec3(.55, .66, 1.) * exp(-r * 1.9) * (.40 + .5 * n); }
  if(uFlare > .002){ vec2 s = uSunXY, v = q - s; float r = length(v), a = atan(v.y, v.x); add += uFlare * vec3(1., .95, .86) * (.055 / (r * 6. + .10) * (.35 + .65 * pow(abs(cos(a * 3. + .3)), 26.)) + .03 * exp(-r * 1.6));
    vec3 g = vec3(0.); for(int i = 0; i < 5; i++){ float k = float(i), at = -.35 - k * .33, w = .05 + .045 * mod(k * 2.3, 1.7); float dd = length(q - s * at); g += mix(vec3(.35, .75, .6), vec3(.75, .45, .9), mod(k * .37, 1.)) * smoothstep(w, w * .82, dd) * (.25 + .75 * smoothstep(w * .5, w, dd)) * .030; } add += g * uFlare * smoothstep(1.9, .3, length(s));
    float grime = textureLod(uNoise, P / uUnit * 1.3, 0.).a, scratch = smoothstep(.93, 1., textureLod(uNoise, vec2(q.x * .8 + q.y * .5, q.y * .03 - q.x * .05), 0.).a); add += uFlare * (.020 * grime * grime + .045 * scratch) * exp(-r * 1.1); }
  float cover = 0.; if(uFog > .002){ add = mix(add, uFogColor * (.85 + .3 * textureLod(uNoise, q * .22 + vec2(0., -uTime * .06), 0.).r), uFog); dim *= 1. - uFog; }
  vec3 wall = vec3(0.); float light = .5 + .5 * dot(uCabin, vec3(.33)); 
  if(uScope > .5){ float r = length(q), R = uSize.x < uSize.y ? uSize.x / uUnit * .985 : .965, w = 3. * uDpr / uUnit; dim *= mix(1., smoothstep(R * 1.06, R * .55, r), .55); add *= smoothstep(R + w, R - w, r); cover = smoothstep(R - w, R + w, r); wall = vec3(.012) + vec3(.05, .052, .058) * smoothstep(.022, 0., abs(r - R - .012)) * (.4 + .6 * q.y);
    float ang = atan(q.y, q.x), tick = abs(fract(ang / 6.2831853 * 36.) - .5) * 6.2831853 / 36. * R; float major = step(abs(fract(ang / 6.2831853 * 4. + .125) - .125), .012); add += vec3(.75, .72, .62) * .30 * smoothstep(1.3 * uDpr / uUnit, 0., tick) * step(R - .030 - .02 * major, r) * step(r, R - .008); }
  else if(uScope > -.5){ float rim = clamp(min(uSize.x, uSize.y) * .020, 7. * uDpr, 17. * uDpr); vec2 lo = vec2(rim, uSill + rim * .6), hi = uSize - rim, c = .5 * (lo + hi), h = .5 * (hi - lo); float R = min(min(h.x, h.y) * .42, 92. * uDpr), dd = box(P - c, h, R); vec2 dir = normalize(vec2(box(P - c + vec2(1., 0.), h, R) - dd, box(P - c + vec2(0., 1.), h, R) - dd) + 1e-5);
    cover = smoothstep(-.8 * uDpr, .8 * uDpr, dd); float grain = textureLod(uNoise, P / uDpr / 210., 0.).g; wall = vec3(.050, .052, .058) * (.55 + .5 * P.y / uSize.y) * (.82 + .36 * grain); float bev = smoothstep(rim * .85, 0., dd);
    float face = .5 - .5 * dot(dir, normalize(uSunXY - q * .4 + vec2(0., .4))); wall += (uCabin * .55 + .035) * bev * (.25 + .9 * (1. - face)) ; wall += uFlare * vec3(.45, .41, .34) * pow(max(1. - face, 0.), 4.) * smoothstep(rim * .5, 0., abs(dd - rim * .3)) * .6; wall *= mix(.22, 1., smoothstep(0., 3.2 * uDpr, dd)); wall += uGlow * vec3(.55, .24, .10) * bev * (.4 + .6 * smoothstep(.6, -.8, q.y));
    dim *= 1. - .42 * smoothstep(-13. * uDpr, 0., dd); add += (uCabin * .05 + .006) * smoothstep(-9. * uDpr, -2. * uDpr, dd) * (1. - cover); // the thick edge of the glass
    vec2 z = q - vec2(-.62, .38); float pane = smoothstep(.02, 0., abs(z.x + z.y * .55 - .02)) + .7 * smoothstep(.05, 0., abs(z.x + z.y * .55 - .16)); add += pane * .008 * smoothstep(1.4, .2, length(z)) * (1. - cover); }
  add += (hash(P + 5.) - .5) / 300.; vec3 c = mix(add, wall, cover); float a = mix(1. - dim, 1., cover); frag = vec4(c * (1. - uFade), max(a, uFade));
}`;
  root.Moonshot = Object.assign(root.Moonshot || {}, { shaders: { QUAD, BAKE, VIEW, STAR_V, STAR_F, GLASS } });
})(globalThis);
