// Step 2: Full 3D Lily Bouquet + BVH Ray-Traced Shadows + Visible Light Shafts + 300+ Col ASCII

import * as THREE from "three";
import {
  MeshBVH,
  MeshBVHUniformStruct,
  shaderStructs,
  shaderIntersectFunction,
} from "three-mesh-bvh";
import {
  BOUQUET_LILIES,
  HERO_PALETTES,
  WAIST_Y,
  buildBouquetGeometry,
  buildSinglePetalGeometry,
} from "./hero_lily.js";

const RAMP = " .,:;i1tfLCG08@#";
const EDGE_GLYPHS = "/\\|_";
const ALL_GLYPHS = RAMP + EDGE_GLYPHS;

const BOUQUET_VS = /* glsl */ `
attribute vec3 aColor;
attribute vec3 aSpeckleColor;
attribute float aPartType;
attribute vec4 aBloomInfo; // (delay, petalIdx, maxOpen, petalU)
attribute vec3 aAnchor;

uniform float uTime;
uniform float uGrowthTime;
uniform float uWind;
uniform float uMouseWind;
uniform vec2 uPointer;
uniform float uIsPetalParticle;
uniform vec3 uParticleTint;

varying vec3 vWorldPos;
varying vec3 vRestPos;
varying vec3 vNormal;
varying vec3 vRestNormal;
varying vec3 vColor;
varying vec3 vSpeckle;
varying vec2 vUv;
varying float vPartType;
varying float vClip;
varying float vPetalU;

float easeOutCubic(float t) {
  float f = 1.0 - clamp(t, 0.0, 1.0);
  return 1.0 - f * f * f;
}

float smooth01(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

vec3 calcWind(vec3 p, float t, float windStr, float mouseWind, float partType, float petalU, float delay) {
  float h = max(0.0, p.y - (${WAIST_Y.toFixed(2)}));
  float n1 = sin(t * 1.15 + p.y * 0.8 + delay * 2.0);
  float n2 = sin(t * 2.45 + p.x * 1.4 + p.z * 1.1) * 0.45;
  float n3 = cos(t * 0.55 + p.x * 0.5) * 0.35;
  float gust = (0.35 + 0.65 * (n1 + n2 + n3) * 0.55) * windStr + mouseWind;

  float bend = pow(h, 1.45) * 0.055 * gust;
  vec3 disp = vec3(bend, -abs(bend) * 0.08, bend * 0.16);

  if (partType > 2.5 && partType < 3.5) {
    float flutter = sin(t * 2.8 + p.x * 5.0 + p.y * 3.0) * 0.012 * windStr * petalU;
    disp.y += flutter;
    disp.x += flutter * 0.5;
  } else if (partType > 0.5 && partType < 1.5) {
    disp.y += sin(t * 2.4 + p.x * 4.0) * 0.010 * windStr * petalU;
  } else if (partType > 1.5 && partType < 2.5 && p.y < ${WAIST_Y.toFixed(2)}) {
    float tailDrop = (${WAIST_Y.toFixed(2)} - p.y);
    disp.x += sin(t * 1.8 + p.x * 2.0) * 0.032 * windStr * tailDrop + mouseWind * 0.04 * tailDrop;
  }
  return disp;
}

void main() {
  vUv = uv;
  vPartType = aPartType;
  vColor = (uIsPetalParticle > 0.5) ? uParticleTint : aColor;
  vSpeckle = aSpeckleColor;
  vClip = 1.0;

  vec3 pos = position;
  vec3 norm = normal;

  if (uIsPetalParticle < 0.5) {
    float gt = uGrowthTime;

    if (aPartType < 0.5) {
      // Stems grow up from bottom (0.0s .. 1.8s)
      float stemGrow = easeOutCubic(gt / 1.8);
      float maxY = mix(-1.55, 1.95, stemGrow);
      if (pos.y > maxY) vClip = -1.0;
    } else if (aPartType < 1.5) {
      // Leaves unfurl (1.1s .. 2.7s)
      float leafGrow = easeOutCubic((gt - 1.1 - aBloomInfo.x) / 1.3);
      if (leafGrow <= 0.01) vClip = -1.0;
      pos = mix(aAnchor, pos, leafGrow);
    } else if (aPartType < 2.5) {
      // Ribbon bow ties in (2.1s .. 3.3s)
      float bowGrow = easeOutCubic((gt - 2.1) / 1.2);
      if (bowGrow <= 0.01) vClip = -1.0;
      pos = mix(aAnchor, pos, bowGrow);
    } else {
      // Lily buds form (2.4s .. 3.3s), then open petal by petal (2.9s .. 6.0s)
      float flowerDelay = aBloomInfo.x;
      float petalIdx = aBloomInfo.y;
      float maxOpen = aBloomInfo.z;
      float petalU = aBloomInfo.w;

      float budGrow = easeOutCubic((gt - 2.3 - flowerDelay * 0.55) / 0.85);
      if (budGrow <= 0.01) vClip = -1.0;

      float openStart = 2.85 + flowerDelay * 0.9 + petalIdx * 0.14;
      float openAmt = smooth01(openStart, openStart + 1.4, gt) * maxOpen;

      vec3 rel = pos - aAnchor;
      float rXZ = length(rel.xz);
      vec2 dirXZ = (rXZ > 1e-4) ? rel.xz / rXZ : vec2(0.0);
      vec3 closedRel = vec3(dirXZ.x * (0.04 + petalU * 0.12), petalU * 0.50, dirXZ.y * (0.04 + petalU * 0.12));
      rel = mix(closedRel, rel, 0.16 + 0.84 * openAmt);
      pos = aAnchor + rel * budGrow;
    }
  }

  vRestPos = pos;
  vRestNormal = normalize((modelMatrix * vec4(norm, 0.0)).xyz);

  vec4 wp = modelMatrix * vec4(pos, 1.0);
  if (uIsPetalParticle < 0.5) {
    wp.xyz += calcWind(wp.xyz, uTime, uWind, uMouseWind, aPartType, aBloomInfo.w, aBloomInfo.x);
    // Localized gentle cursor interaction: blooms near pointer lean softly away
    vec2 ptrWorld = vec2(uPointer.x * 1.8, uPointer.y * 1.4 + 0.3);
    vec2 delta = wp.xy - ptrWorld;
    float d = length(delta);
    float push = exp(-d * d * 1.4) * 0.10 * max(0.0, wp.y - (${WAIST_Y.toFixed(2)}));
    if (d > 0.001) {
      wp.xy += (delta / d) * push;
      wp.z += push * 0.4;
    }
  }

  vWorldPos = wp.xyz;
  vNormal = normalize((modelMatrix * vec4(norm, 0.0)).xyz);
  vPetalU = aBloomInfo.w;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const BOUQUET_FS = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp usampler2D;

${shaderStructs}
${shaderIntersectFunction}

uniform BVH bvh;
uniform vec3 uMoonPos;
uniform vec3 uKeyLightPos;
uniform vec3 uWarmFillPos;
uniform int uShadowSamples;
uniform float uIsPetalParticle;

varying vec3 vWorldPos;
varying vec3 vRestPos;
varying vec3 vNormal;
varying vec3 vRestNormal;
varying vec3 vColor;
varying vec3 vSpeckle;
varying vec2 vUv;
varying float vPartType;
varying float vClip;
varying float vPetalU;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  if (vClip < 0.0) discard;

  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 Lkey = normalize(uKeyLightPos - vWorldPos);
  vec3 Lwarm = normalize(uWarmFillPos - vWorldPos);
  vec3 Lmoon = normalize(uMoonPos - vWorldPos);

  vec3 albedo = vColor;

  // Woven satin fabric micro-texture on ribbon bow
  if (vPartType > 1.5 && vPartType < 2.5) {
    float weave = sin(vUv.x * 95.0) * 0.035 + sin(vUv.y * 70.0) * 0.025;
    N = normalize(N + vec3(weave, weave * 0.5, 0.0));
    albedo *= (0.96 + 0.06 * sin(vUv.x * 95.0));
  }

  if (vPartType > 2.5 && vPartType < 3.5 && uIsPetalParticle < 0.5) {
    float rib = exp(-vUv.y * vUv.y * 18.0);
    float veins = sin(vUv.y * 28.0 + vUv.x * 3.0) * 0.5 + 0.5;
    // Perturb petal normal slightly along veins & centre rib for realistic 3D sheen
    N = normalize(N + vec3(cos(vUv.y * 28.0) * 0.08, rib * 0.14, 0.0));
    albedo = mix(albedo, albedo * (0.92 + 0.14 * veins), 0.40);
    albedo = mix(albedo, albedo * 1.16, rib * 0.34);

    if (vUv.x > 0.10 && vUv.x < 0.68 && abs(vUv.y) < 0.72) {
      vec2 sg = vec2(vUv.x * 26.0, vUv.y * 14.0);
      vec2 sid = floor(sg);
      vec2 sf = fract(sg) - 0.5;
      float h = hash12(sid + floor(vRestPos.xy * 7.0));
      if (h > 0.70) {
        float d = length(sf + (vec2(h, fract(h * 13.7)) - 0.5) * 0.42);
        float m = 1.0 - smoothstep(0.14, 0.28, d);
        albedo = mix(albedo, vSpeckle, m * 0.88);
      }
    }
  }

  // BVH Ray-Traced Soft Shadows (moving with wind)
  float shadowAcc = 0.0;
  if (uIsPetalParticle < 0.5 && uShadowSamples > 0) {
    vec3 windShift = vWorldPos - vRestPos;
    vec3 rayOrigin = vRestPos + vRestNormal * 0.022;
    vec3 toLight = normalize(uKeyLightPos - vWorldPos - windShift * 0.55);
    vec3 up = abs(toLight.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 t1 = normalize(cross(up, toLight));
    vec3 t2 = cross(toLight, t1);

    for (int s = 0; s < 4; s++) {
      if (s >= uShadowSamples) break;
      float r1 = hash12(gl_FragCoord.xy + float(s) * 19.3) - 0.5;
      float r2 = hash12(gl_FragCoord.yx + float(s) * 31.7) - 0.5;
      vec3 rDir = normalize(toLight + (t1 * r1 + t2 * r2) * 0.11);

      uvec4 faceIndices = uvec4(0u);
      vec3 faceNormal = vec3(0.0);
      vec3 barycoord = vec3(0.0);
      float side = 1.0;
      float hitDist = 0.0;

      if (bvhIntersectFirstHit(bvh, rayOrigin, rDir, faceIndices, faceNormal, barycoord, side, hitDist)) {
        if (hitDist > 0.02 && hitDist < 6.0) {
          shadowAcc += 1.0;
        }
      }
    }
    shadowAcc /= float(uShadowSamples);
  }

  vec3 warmFillCol = vec3(1.0, 0.91, 0.78);
  vec3 keyCol = vec3(0.96, 0.98, 1.0);
  vec3 moonRimCol = vec3(0.68, 0.82, 1.0);

  float diffKey = max(dot(N, Lkey), 0.0);
  float diffWarm = clamp((dot(N, Lwarm) + 0.35) / 1.35, 0.0, 1.0);
  float sss = (vPartType > 2.5 && vPartType < 3.5)
    ? pow(clamp(dot(V, -Lmoon) * 0.5 + 0.5, 0.0, 1.0), 2.0) * 0.42
    : 0.0;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4) * 0.38;

  vec3 H = normalize(Lkey + V);
  float specPow = (vPartType > 1.5 && vPartType < 2.5) ? 32.0 : 24.0;
  float specStr = (vPartType > 1.5 && vPartType < 2.5) ? 0.95 : 0.22;
  float spec = pow(max(dot(N, H), 0.0), specPow) * specStr;

  // Deep 3D throat Ambient Occlusion on lily petals for true volumetric depth
  float throatAO = (vPartType > 2.5 && vPartType < 3.5 && uIsPetalParticle < 0.5)
    ? (0.30 + 0.70 * smoothstep(0.0, 0.42, vPetalU))
    : 1.0;

  float vis = 1.0 - shadowAcc * 0.76;
  vec3 linearCol =
    (albedo * 0.08 +
     albedo * warmFillCol * (diffWarm * 0.30) +
     albedo * keyCol * (diffKey * 1.04) * vis +
     albedo * albedo * sss * 1.25) * throatAO +
    moonRimCol * rim * (0.32 + 0.68 * vis) +
    keyCol * spec * vis;

  gl_FragColor = vec4(linearCol, 1.0);
}
`;

const SKY_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.9999, 1.0);
}
`;

const SKY_FS = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uAspect;
uniform vec2 uMoonScreen;
uniform float uGrowthTime;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

// Realistic shooting star with bright meteoroid head + tapered ionized plasma wake
vec3 meteorStreak(vec2 p, vec2 start, vec2 dir, float prog, float len, float t) {
  if (prog <= 0.0 || prog >= 1.0) return vec3(0.0);
  vec2 head = start + dir * prog;
  vec2 tail = head - normalize(dir) * len;
  vec2 pa = p - tail;
  vec2 ba = head - tail;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  float d = length(pa - ba * h);
  float fade = pow(sin(prog * 3.14159265), 0.75);

  // Tapered wake: sharper & brighter near the head, fading & thinning toward tail
  float wakeWidth = mix(360.0, 140.0, h);
  float trail = exp(-d * wakeWidth) * pow(h, 2.6);
  float headGlow = exp(-length(p - head) * 110.0) * 1.4;
  float flicker = 0.85 + 0.15 * sin(t * 28.0 + h * 18.0);

  vec3 headCol = vec3(1.0, 0.98, 0.92);
  vec3 tailCol = mix(vec3(0.45, 0.72, 1.0), vec3(1.0, 0.78, 0.45), h);
  return (tailCol * trail * flicker + headCol * headGlow) * fade;
}

void main() {
  float fadeIn = clamp(uGrowthTime / 1.5, 0.0, 1.0);
  vec3 col = vec3(0.0);

  vec2 p = (vUv - uMoonScreen) * vec2(uAspect, 1.0);
  float d = length(p);
  float r = 0.14;
  if (d < r) {
    float nz = sqrt(max(0.0, 1.0 - (d / r) * (d / r)));
    float maria = sin(p.x * 26.0 + 0.8) * cos(p.y * 24.0 - 0.5) * 0.5 + sin((p.x + p.y) * 42.0) * 0.2;
    float limb = 0.66 + 0.34 * nz;
    col = vec3(0.88, 0.93, 1.0) * limb * (0.86 + maria * 0.14) * fadeIn;
  } else {
    float halo = exp(-(d - r) * 8.5) * 0.22;
    col += vec3(0.45, 0.62, 0.95) * halo * fadeIn;
  }

  // Rich twinkling starfield with 4-point sparkles
  vec2 grid = vUv * vec2(95.0 * uAspect, 95.0);
  vec2 id = floor(grid);
  vec2 f = fract(grid) - 0.5;
  float h = hash(id);
  if (h > 0.962) {
    float tw = 0.35 + 0.65 * sin(uTime * (1.2 + h * 3.2) + h * 40.0);
    float dist = length(f);
    float crossSpark = exp(-abs(f.x) * 20.0) * exp(-abs(f.y) * 5.0) + exp(-abs(f.y) * 20.0) * exp(-abs(f.x) * 5.0);
    float star = (exp(-dist * 11.0) + (h > 0.988 ? crossSpark * 0.55 : 0.0)) * tw * fadeIn;
    vec3 starTint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.94, 0.82), fract(h * 19.7));
    col += starTint * star * 1.15;
  }

  // Periodic Meteor Shower (burst of 3 realistic shooting stars every ~7 seconds)
  vec2 ap = vec2(vUv.x * uAspect, vUv.y);
  float cycle = 7.0;
  float cIdx = floor(uTime / cycle);
  float cTime = fract(uTime / cycle);
  for (int m = 0; m < 3; m++) {
    float seed = cIdx * 13.7 + float(m) * 5.3;
    float r1 = hash(vec2(seed, 1.1));
    float r2 = hash(vec2(seed, 2.7));
    float mProg = (cTime - float(m) * 0.075) / 0.20;
    vec2 start = vec2((0.12 + r1 * 0.72) * uAspect, 0.74 + r2 * 0.22);
    vec2 dir = vec2(0.48 + r2 * 0.18, -0.26 - r1 * 0.10);
    col += meteorStreak(ap, start, dir, mProg, 0.22, uTime) * 1.45 * fadeIn;
  }

  gl_FragColor = vec4(col, 0.0);
}
`;

const POST_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const POST_FS = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform sampler2D uScene;
uniform sampler2D uAtlas;
uniform vec2 uResolution;
uniform vec2 uCellSize;
uniform float uTotalGlyphs;
uniform float uAsciiOn;
uniform vec2 uMoonScreen;
uniform int uShaftSamples;
uniform float uGrowthTime;

vec3 acesToneMap(vec3 x) {
  float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 gradeColor(vec3 lin) {
  // ACES tone mapping first, then vivid post-ACES saturation boost so colors never look dull
  vec3 mapped = acesToneMap(max(lin * 1.14, vec3(0.0)));
  float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
  vec3 vivid = clamp(mix(vec3(luma), mapped, 1.38), 0.0, 1.0);
  return pow(vivid, vec3(1.0 / 2.2));
}

// Ray-marched volumetric moonlight shafts with smooth quadratic falloff (no circular ring)
vec3 calcLightShafts(vec2 uv) {
  if (uShaftSamples <= 0) return vec3(0.0);
  float distToMoon = length(uv - uMoonScreen);
  float f = 1.0 - smoothstep(0.10, 0.48, distToMoon);
  float radialFade = f * f;
  if (radialFade <= 0.001) return vec3(0.0);

  vec2 delta = (uv - uMoonScreen) / float(uShaftSamples) * 0.85;
  vec2 p = uv;
  float decay = 1.0;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 18; i++) {
    if (i >= uShaftSamples) break;
    p -= delta;
    vec4 s = texture2D(uScene, clamp(p, 0.0, 1.0));
    float skyMask = 1.0 - s.a;
    float bright = smoothstep(0.45, 0.95, dot(s.rgb, vec3(0.299, 0.587, 0.114))) * skyMask;
    acc += vec3(0.55, 0.74, 1.0) * bright * decay * 0.042;
    decay *= 0.88;
  }
  return acc * radialFade * clamp(uGrowthTime / 2.0, 0.0, 1.0);
}

void main() {
  if (uAsciiOn < 0.5) {
    vec3 raw = texture2D(uScene, vUv).rgb;
    vec3 shafts = calcLightShafts(vUv);
    vec2 tx = 1.0 / uResolution;
    vec3 b = (
      texture2D(uScene, vUv + vec2(tx.x, 0.0)).rgb +
      texture2D(uScene, vUv - vec2(tx.x, 0.0)).rgb +
      texture2D(uScene, vUv + vec2(0.0, tx.y)).rgb +
      texture2D(uScene, vUv - vec2(0.0, tx.y)).rgb
    ) * 0.25;
    vec3 bloom = max(b - vec3(0.82), vec3(0.0)) * 0.35;
    gl_FragColor = vec4(gradeColor(raw + bloom + shafts), 1.0);
    return;
  }

  vec2 pixel = vUv * uResolution;
  vec2 cellIdx = floor(pixel / uCellSize);
  vec2 cellUv = fract(pixel / uCellSize);
  vec2 sampleUv = (cellIdx + 0.5) * uCellSize / uResolution;

  // Shared 5-tap sub-cell AA + bloom/edge sampling for 120+ FPS
  vec2 tx = uCellSize / uResolution;
  vec4 c0 = texture2D(uScene, sampleUv);
  vec4 nL = texture2D(uScene, sampleUv - vec2(tx.x * 0.45, 0.0));
  vec4 nR = texture2D(uScene, sampleUv + vec2(tx.x * 0.45, 0.0));
  vec4 nU = texture2D(uScene, sampleUv + vec2(0.0, tx.y * 0.45));
  vec4 nD = texture2D(uScene, sampleUv - vec2(0.0, tx.y * 0.45));
  vec4 centerTex = c0 * 0.40 + (nL + nR + nU + nD) * 0.15;

  vec3 shafts = calcLightShafts(sampleUv);
  vec3 blur = (nL.rgb + nR.rgb + nU.rgb + nD.rgb) * 0.25;
  vec3 bloom = max(blur - vec3(0.84), vec3(0.0)) * 0.30;

  vec3 col = gradeColor(centerTex.rgb + bloom + shafts);
  float lum = dot(col, vec3(0.299, 0.587, 0.114));

  // Pure pitch-black sky background while preserving twinkling stars & meteors
  if (centerTex.a < 0.5 && lum < 0.085) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  if (lum < 0.025) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // Smooth brightness glyph across 16-level ramp (indices 0..15)
  float gIdx = clamp(floor(lum * 15.0 + 0.5), 1.0, 15.0);
  vec2 atlasUv = vec2((gIdx + cellUv.x) / uTotalGlyphs, 1.0 - cellUv.y);
  float alpha = texture2D(uAtlas, atlasUv).r;

  // Subtle dark outline only at strong petal-overlap edges
  float lL = dot(gradeColor(nL.rgb), vec3(0.299, 0.587, 0.114));
  float lR = dot(gradeColor(nR.rgb), vec3(0.299, 0.587, 0.114));
  float lU = dot(gradeColor(nU.rgb), vec3(0.299, 0.587, 0.114));
  float lD = dot(gradeColor(nD.rgb), vec3(0.299, 0.587, 0.114));
  float edgeMag = length(vec2(lR - lL, lU - lD));
  float outline = (edgeMag > 0.36 && centerTex.a > 0.5) ? 0.80 : 1.0;

  // Silky photorealistic ASCII texture: 84% cell bg + 118% vivid glyph fg on bouquet
  float bgFactor = (centerTex.a > 0.5) ? 0.84 : 0.0;
  vec3 cellBg = col * bgFactor * outline;
  vec3 cellFg = min(col * 1.18, vec3(1.0)) * outline;

  gl_FragColor = vec4(mix(cellBg, cellFg, alpha), 1.0);
}
`;

export class BouquetAsciiEngine {
  constructor(canvas, onStats) {
    this.canvas = canvas;
    this.onStats = onStats;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setClearColor(0x000000, 1);

    this.time = 0;
    this.growthTime = 0;
    this.windStrength = 0.28; // Extremely subtle, natural gentle breeze
    this.mouseWind = 0;
    this.targetMouseWind = 0;
    this.pointer = new THREE.Vector2(0, 0);
    this.targetPointer = new THREE.Vector2(0, 0);
    this.asciiOn = true;
    this.paused = false;

    // Ultra-fast 1-ray BVH + 0.45x offscreen target for 120+ FPS
    this.shadowSamples = 1;
    this.shaftSamples = 6;
    this.renderScale = 0.45;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.fpsTimer = 0;

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
    this.camera.position.set(0, 0.28, 5.65);
    this.camera.lookAt(0, 0.28, 0);

    // Moon centered directly behind upper bouquet for clean symmetry
    this.moonWorldPos = new THREE.Vector3(0.0, 1.95, -4.5);
    this.keyLightPos = new THREE.Vector3(-2.6, 4.0, 5.2);
    this.warmFillPos = new THREE.Vector3(2.8, 1.5, 4.4);

    this.initScenes();
    this.resize();
  }

  buildGlyphAtlas() {
    const gw = 24, gh = 36;
    const c = document.createElement("canvas");
    c.width = gw * ALL_GLYPHS.length;
    c.height = gh;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${gh - 4}px "Cascadia Code", "JetBrains Mono", Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < ALL_GLYPHS.length; i++) {
      ctx.fillText(ALL_GLYPHS[i], i * gw + gw * 0.5, gh * 0.52);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  initScenes() {
    this.scene = new THREE.Scene();

    const geom = buildBouquetGeometry();
    const bvh = new MeshBVH(geom);
    const bvhUniform = new MeshBVHUniformStruct();
    bvhUniform.updateFrom(bvh);

    this.bouquetMat = new THREE.ShaderMaterial({
      vertexShader: BOUQUET_VS,
      fragmentShader: BOUQUET_FS,
      side: THREE.DoubleSide,
      uniforms: {
        bvh: { value: bvhUniform },
        uMoonPos: { value: this.moonWorldPos },
        uKeyLightPos: { value: this.keyLightPos },
        uWarmFillPos: { value: this.warmFillPos },
        uTime: { value: 0 },
        uGrowthTime: { value: 0 },
        uWind: { value: this.windStrength },
        uMouseWind: { value: 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uShadowSamples: { value: this.shadowSamples },
        uIsPetalParticle: { value: 0 },
        uParticleTint: { value: new THREE.Vector3(1, 1, 1) },
      },
    });
    this.scene.add(new THREE.Mesh(geom, this.bouquetMat));

    // Occasional gentle falling petals (10) + delicate floating golden pollen motes (18)
    const petalGeom = buildSinglePetalGeometry();
    const pollenGeom = new THREE.SphereGeometry(0.014, 5, 5);
    const paletteList = Object.values(HERO_PALETTES);
    this.petalParticles = [];
    for (let i = 0; i < 10; i++) {
      const mat = this.bouquetMat.clone();
      mat.uniforms.uIsPetalParticle.value = 1;
      const pal = paletteList[i % paletteList.length];
      mat.uniforms.uParticleTint.value.set(pal.mid[0], pal.mid[1], pal.mid[2]);
      const mesh = new THREE.Mesh(petalGeom, mat);
      const slot = BOUQUET_LILIES[i % BOUQUET_LILIES.length];
      this.scene.add(mesh);
      this.petalParticles.push({
        mesh,
        mat,
        isPollen: false,
        x: slot[0] + (Math.random() - 0.5) * 0.5,
        y: slot[1] + (Math.random() - 0.5) * 0.3,
        z: slot[2] + 0.3,
        vy: -(0.18 + Math.random() * 0.16),
        phase: Math.random() * Math.PI * 2,
        spin: 1.1 + Math.random() * 1.4,
      });
    }
    for (let i = 0; i < 18; i++) {
      const mat = this.bouquetMat.clone();
      mat.uniforms.uIsPetalParticle.value = 1;
      mat.uniforms.uParticleTint.value.set(1.0, 0.78, 0.24); // Warm golden pollen
      const mesh = new THREE.Mesh(pollenGeom, mat);
      const slot = BOUQUET_LILIES[i % BOUQUET_LILIES.length];
      this.scene.add(mesh);
      this.petalParticles.push({
        mesh,
        mat,
        isPollen: true,
        x: slot[0] + (Math.random() - 0.5) * 0.9,
        y: slot[1] + (Math.random() - 0.5) * 0.7,
        z: slot[2] + 0.35,
        vy: 0.04 + Math.random() * 0.06, // Floats gently upward/outward
        phase: Math.random() * Math.PI * 2,
        spin: 0.6 + Math.random() * 0.8,
      });
    }

    this.skyScene = new THREE.Scene();
    this.skyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS,
      fragmentShader: SKY_FS,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uMoonScreen: { value: new THREE.Vector2(0.32, 0.78) },
        uGrowthTime: { value: 0 },
      },
    });
    this.skyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.skyMat));

    this.sceneTarget = new THREE.WebGLRenderTarget(1280, 720, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postMat = new THREE.ShaderMaterial({
      vertexShader: POST_VS,
      fragmentShader: POST_FS,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uScene: { value: this.sceneTarget.texture },
        uAtlas: { value: this.buildGlyphAtlas() },
        uResolution: { value: new THREE.Vector2(1280, 720) },
        uCellSize: { value: new THREE.Vector2(4, 7) },
        uTotalGlyphs: { value: ALL_GLYPHS.length },
        uAsciiOn: { value: 1.0 },
        uMoonScreen: { value: new THREE.Vector2(0.32, 0.78) },
        uShaftSamples: { value: this.shaftSamples },
        uGrowthTime: { value: 0 },
      },
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat));
  }

  replayGrowth() {
    this.growthTime = 0;
  }

  setPointer(nx, ny, vx = 0) {
    this.targetPointer.set(nx, ny);
    this.targetMouseWind = Math.max(-1.0, Math.min(1.0, vx * 1.6));
  }

  toggleAscii() {
    this.asciiOn = !this.asciiOn;
    this.postMat.uniforms.uAsciiOn.value = this.asciiOn ? 1.0 : 0.0;
    return this.asciiOn;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    const w = this.canvas.width;
    const h = this.canvas.height;

    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();

    // 520+ ASCII columns for ultra-fine, stunningly realistic detail
    const cols = Math.max(520, Math.floor(w / (2.3 * dpr)));
    const cellW = w / cols;
    const cellH = cellW * 1.85;
    this.postMat.uniforms.uCellSize.value.set(cellW, cellH);
    this.postMat.uniforms.uResolution.value.set(w, h);
    // Render 3D scene at ~0.55x resolution (still >4x denser than ASCII grid, ~3.3x faster!)
    this.sceneTarget.setSize(
      Math.max(480, Math.floor(w * this.renderScale)),
      Math.max(270, Math.floor(h * this.renderScale))
    );
  }

  updateStats(dt) {
    this.fpsAccum += dt;
    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.45) {
      const avgDt = this.fpsAccum / Math.max(1, this.fpsFrames);
      const fps = Math.round(1 / Math.max(0.001, avgDt));
      const ms = (avgDt * 1000).toFixed(1);

      // Keep frame time ultra-low for 120Hz+ displays
      if (fps < 100 && this.shadowSamples > 1) {
        this.shadowSamples = 1;
        this.shaftSamples = 8;
      } else if (fps >= 135 && this.shadowSamples < 2) {
        this.shadowSamples = 2;
        this.shaftSamples = 12;
      }

      if (this.onStats) {
        const cols = Math.round(this.postMat.uniforms.uResolution.value.x / this.postMat.uniforms.uCellSize.value.x);
        this.onStats({ fps, ms, cols, asciiOn: this.asciiOn, shadowSamples: this.shadowSamples });
      }
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }
  }

  step(dt) {
    this.updateStats(dt);
    if (!this.paused) {
      this.time += dt;
      // Graceful ~12-second botanical growth sequence (0.5x speed)
      this.growthTime += dt * 0.50;
      this.mouseWind += (this.targetMouseWind - this.mouseWind) * Math.min(1, dt * 4.0);
      this.targetMouseWind *= Math.pow(0.20, dt);
      this.pointer.lerp(this.targetPointer, Math.min(1, dt * 5.0));

      // Restrained, stable camera parallax following pointer without shaking/bouncing
      this.camera.position.x = this.pointer.x * 0.24;
      this.camera.position.y = 0.26 + this.pointer.y * 0.12;
      this.camera.lookAt(0, 0.26, 0);
    }

    const moonProj = this.moonWorldPos.clone().project(this.camera);
    const mx = moonProj.x * 0.5 + 0.5;
    const my = moonProj.y * 0.5 + 0.5;

    this.skyMat.uniforms.uTime.value = this.time;
    this.skyMat.uniforms.uAspect.value = this.camera.aspect;
    this.skyMat.uniforms.uMoonScreen.value.set(mx, my);
    this.skyMat.uniforms.uGrowthTime.value = this.growthTime;

    this.bouquetMat.uniforms.uTime.value = this.time;
    this.bouquetMat.uniforms.uGrowthTime.value = this.growthTime;
    this.bouquetMat.uniforms.uWind.value = this.windStrength;
    this.bouquetMat.uniforms.uMouseWind.value = this.mouseWind;
    this.bouquetMat.uniforms.uPointer.value.copy(this.pointer);
    this.bouquetMat.uniforms.uShadowSamples.value = this.shadowSamples;

    this.postMat.uniforms.uMoonScreen.value.set(mx, my);
    this.postMat.uniforms.uShaftSamples.value = this.shaftSamples;
    this.postMat.uniforms.uGrowthTime.value = this.growthTime;

    const showPetals = this.growthTime > 3.5;
    const windPush = this.windStrength * (0.4 + 0.5 * Math.sin(this.time * 1.1)) + this.mouseWind;
    for (const p of this.petalParticles) {
      p.mesh.visible = showPetals;
      if (!showPetals) continue;
      if (!this.paused) {
        p.x += (windPush * (p.isPollen ? 0.18 : 0.28) + Math.sin(this.time * p.spin + p.phase) * (p.isPollen ? 0.08 : 0.14)) * dt;
        p.y += p.vy * dt;
        if (p.y < -1.9 || p.y > 2.3 || Math.abs(p.x) > 3.2) {
          const slot = BOUQUET_LILIES[Math.floor(Math.random() * BOUQUET_LILIES.length)];
          p.x = slot[0] + (Math.random() - 0.5) * 0.6;
          p.y = slot[1] + (Math.random() - 0.5) * 0.4;
          p.z = slot[2] + 0.3;
        }
      }
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.set(
        this.time * p.spin * 0.7 + p.phase,
        this.time * p.spin + p.phase,
        Math.sin(this.time + p.phase) * 0.6
      );
      p.mat.uniforms.uTime.value = this.time;
      p.mat.uniforms.uGrowthTime.value = this.growthTime;
    }

    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.autoClear = false;
    this.renderer.clear();
    this.renderer.render(this.skyScene, this.skyCam);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);

    this.renderer.setRenderTarget(null);
    this.renderer.clear();
    this.renderer.render(this.postScene, this.postCam);
  }
}
