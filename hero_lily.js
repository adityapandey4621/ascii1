// Step 2: Full 3D Lily Bouquet (6 large spaced lilies + 3 buds, arching leaves,
// thick gathered green stems, and solid tan satin bow with no mask holes)

import * as THREE from "three";

const TAU = Math.PI * 2;

export const HERO_PALETTES = {
  stargazer: {
    throat: [0.84, 0.96, 0.42],
    mid: [0.95, 0.12, 0.48],
    edge: [1.0, 0.97, 0.99],
    speckle: [0.38, 0.01, 0.10],
  },
  white: {
    throat: [0.80, 0.94, 0.44],
    mid: [0.97, 0.96, 0.94],
    edge: [1.0, 1.0, 1.0],
    speckle: [0.78, 0.70, 0.48],
  },
  orange: {
    throat: [1.0, 0.90, 0.22],
    mid: [0.98, 0.36, 0.04],
    edge: [1.0, 0.72, 0.16],
    speckle: [0.42, 0.06, 0.01],
  },
  yellow: {
    throat: [0.76, 0.88, 0.22],
    mid: [1.0, 0.76, 0.08],
    edge: [1.0, 0.95, 0.44],
    speckle: [0.54, 0.20, 0.02],
  },
  crimson: {
    throat: [0.48, 0.02, 0.08],
    mid: [0.78, 0.04, 0.14],
    edge: [0.98, 0.22, 0.32],
    speckle: [0.20, 0.01, 0.04],
  },
  violet: {
    throat: [0.84, 0.90, 0.52],
    mid: [0.62, 0.34, 0.96],
    edge: [0.92, 0.82, 1.0],
    speckle: [0.32, 0.10, 0.56],
  },
};

// 9 large 3D lilies + 3 buds in a lush overlapping 3D hemisphere
// [x, y, z, dirX, dirY, dirZ, scale, paletteKey, maxOpen, delay]
export const BOUQUET_LILIES = [
  [0.06, 1.56, -0.30, 0.04, 1.0, 0.42, 0.84, "white", 1.00, 0.00],       // 0: top hero white
  [-0.72, 1.28, -0.14, -0.40, 0.96, 0.54, 0.78, "stargazer", 0.98, 0.14], // 1: upper-left stargazer
  [0.74, 1.24, -0.12, 0.42, 0.96, 0.54, 0.78, "orange", 0.96, 0.24],     // 2: upper-right orange
  [-1.08, 0.74, 0.08, -0.58, 0.90, 0.65, 0.74, "yellow", 0.92, 0.36],    // 3: outer-left yellow
  [1.08, 0.70, 0.08, 0.58, 0.90, 0.65, 0.74, "violet", 0.92, 0.46],      // 4: outer-right violet
  [-0.48, 0.90, 0.28, -0.22, 0.92, 0.76, 0.82, "crimson", 1.00, 0.32],   // 5: mid-left crimson
  [0.50, 0.86, 0.28, 0.24, 0.92, 0.76, 0.82, "white", 0.98, 0.42],       // 6: mid-right white
  [0.00, 0.56, 0.66, 0.02, 0.84, 0.92, 0.88, "stargazer", 1.00, 0.58],   // 7: center-front hero
  [-0.56, 0.26, 0.48, -0.34, 0.84, 0.82, 0.72, "orange", 0.88, 0.68],    // 8: lower-left orange
  [0.58, 0.24, 0.48, 0.34, 0.84, 0.82, 0.72, "yellow", 0.22, 0.76],      // 9: closed yellow bud
  [-0.92, 0.36, 0.22, -0.52, 0.88, 0.68, 0.64, "white", 0.18, 0.82],     // 10: closed white bud
  [0.92, 0.34, 0.22, 0.52, 0.88, 0.68, 0.64, "crimson", 0.28, 0.88],     // 11: half-open crimson bud
];

export const WAIST_Y = -0.32;

class MeshAssembler {
  constructor() {
    this.pos = [];
    this.uv = [];
    this.col = [];
    this.speckle = [];
    this.part = [];     // 0=stem, 1=leaf, 2=ribbon, 3=petal, 4=stamen/pistil, 5=anther
    this.bloomInfo = []; // vec4(delay, petalIdx, maxOpen, petalU)
    this.anchor = [];   // vec3(anchorX, anchorY, anchorZ)
    this.idx = [];
  }

  addVert(x, y, z, u, v, r, g, b, sr, sg, sb, part, delay, petalIdx, maxOpen, petalU, ax, ay, az) {
    const i = this.pos.length / 3;
    this.pos.push(x, y, z);
    this.uv.push(u, v);
    this.col.push(r, g, b);
    this.speckle.push(sr, sg, sb);
    this.part.push(part);
    this.bloomInfo.push(delay, petalIdx, maxOpen, petalU);
    this.anchor.push(ax, ay, az);
    return i;
  }

  addGrid(uSteps, vSteps, evalFn) {
    const cols = vSteps + 1;
    const base = this.pos.length / 3;
    for (let iu = 0; iu <= uSteps; iu++) {
      const u = iu / uSteps;
      for (let iv = 0; iv <= vSteps; iv++) {
        const v = (iv / vSteps) * 2 - 1;
        const d = evalFn(u, v);
        this.addVert(
          d[0], d[1], d[2], u, v,
          d[3], d[4], d[5], d[6], d[7], d[8],
          d[9], d[10], d[11], d[12], d[13],
          d[14], d[15], d[16]
        );
      }
    }
    for (let iu = 0; iu < uSteps; iu++) {
      for (let iv = 0; iv < vSteps; iv++) {
        const a = base + iu * cols + iv;
        const b = base + (iu + 1) * cols + iv;
        const c = base + (iu + 1) * cols + (iv + 1);
        const d = base + iu * cols + (iv + 1);
        this.idx.push(a, b, c, a, c, d);
      }
    }
  }

  addThickPetal(uSteps, vSteps, evalTop, thickness = 0.012) {
    const cols = vSteps + 1;
    const topBase = this.pos.length / 3;
    const pts = [];

    for (let iu = 0; iu <= uSteps; iu++) {
      const u = iu / uSteps;
      for (let iv = 0; iv <= vSteps; iv++) {
        const v = (iv / vSteps) * 2 - 1;
        const d = evalTop(u, v);
        pts.push(d);
        this.addVert(
          d[0], d[1], d[2], u, v,
          d[3], d[4], d[5], d[6], d[7], d[8],
          d[9], d[10], d[11], d[12], d[13],
          d[14], d[15], d[16]
        );
      }
    }

    const botBase = this.pos.length / 3;
    for (let iu = 0; iu <= uSteps; iu++) {
      const u = iu / uSteps;
      const edgeTaper = Math.sin(u * Math.PI);
      for (let iv = 0; iv <= vSteps; iv++) {
        const v = (iv / vSteps) * 2 - 1;
        const d = pts[iu * cols + iv];
        const thick = thickness * edgeTaper * (1 - 0.65 * v * v);
        this.addVert(
          d[0], d[1] - thick, d[2] - thick * 0.35, u, v,
          d[3] * 0.88, d[4] * 0.88, d[5] * 0.88, d[6], d[7], d[8],
          d[9], d[10], d[11], d[12], d[13],
          d[14], d[15], d[16]
        );
      }
    }

    for (let iu = 0; iu < uSteps; iu++) {
      for (let iv = 0; iv < vSteps; iv++) {
        const a = topBase + iu * cols + iv;
        const b = topBase + (iu + 1) * cols + iv;
        const c = topBase + (iu + 1) * cols + (iv + 1);
        const d = topBase + iu * cols + (iv + 1);
        this.idx.push(a, b, c, a, c, d);

        const ba = botBase + iu * cols + iv;
        const bb = botBase + (iu + 1) * cols + iv;
        const bc = botBase + (iu + 1) * cols + (iv + 1);
        const bd = botBase + iu * cols + (iv + 1);
        this.idx.push(ba, bc, bb, ba, bd, bc);
      }
    }
  }

  addTube(points, radii, radialSegs, colFn, part, delay = 0, ax = 0, ay = 0, az = 0) {
    const rings = points.length;
    const cols = radialSegs + 1;
    const base = this.pos.length / 3;

    for (let i = 0; i < rings; i++) {
      const u = i / Math.max(1, rings - 1);
      const [px, py, pz] = points[i];
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(rings - 1, i + 1)];
      let tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;

      let rx = ty * 0 - tz * 0, ry = tz * 1 - tx * 0, rz = tx * 0 - ty * 1;
      if (Math.hypot(rx, ry, rz) < 1e-4) { rx = 1; ry = 0; rz = 0; }
      else { const rl = Math.hypot(rx, ry, rz); rx /= rl; ry /= rl; rz /= rl; }
      const bx = ty * rz - tz * ry;
      const by = tz * rx - tx * rz;
      const bz = tx * ry - ty * rx;

      const rad = radii[i];
      const [r, g, b] = colFn(u);
      for (let k = 0; k <= radialSegs; k++) {
        const a = (k / radialSegs) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        this.addVert(
          px + (ca * rx + sa * bx) * rad,
          py + (ca * ry + sa * by) * rad,
          pz + (ca * rz + sa * bz) * rad,
          u, k / radialSegs, r, g, b, r, g, b,
          part, delay, 0, 1, u, ax, ay, az
        );
      }
    }

    for (let i = 0; i < rings - 1; i++) {
      for (let k = 0; k < radialSegs; k++) {
        const a = base + i * cols + k;
        const b = base + (i + 1) * cols + k;
        const c = base + (i + 1) * cols + (k + 1);
        const d = base + i * cols + (k + 1);
        this.idx.push(a, b, c, a, c, d);
      }
    }
  }

  toBufferGeometry() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geom.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geom.setAttribute("aColor", new THREE.Float32BufferAttribute(this.col, 3));
    geom.setAttribute("aSpeckleColor", new THREE.Float32BufferAttribute(this.speckle, 3));
    geom.setAttribute("aPartType", new THREE.Float32BufferAttribute(this.part, 1));
    geom.setAttribute("aBloomInfo", new THREE.Float32BufferAttribute(this.bloomInfo, 4));
    geom.setAttribute("aAnchor", new THREE.Float32BufferAttribute(this.anchor, 3));
    geom.setIndex(this.idx);
    geom.computeVertexNormals();
    return geom;
  }
}

function makeBasis(dirX, dirY, dirZ) {
  const len = Math.hypot(dirX, dirY, dirZ) || 1;
  const ux = dirX / len, uy = dirY / len, uz = dirZ / len;
  let rx = uy, ry = -ux, rz = 0;
  let rl = Math.hypot(rx, ry, rz);
  if (rl < 1e-4) { rx = 1; ry = 0; rz = 0; rl = 1; }
  rx /= rl; ry /= rl; rz /= rl;
  const fx = ry * uz - rz * uy;
  const fy = rz * ux - rx * uz;
  const fz = rx * uy - ry * ux;
  return { r: [rx, ry, rz], u: [ux, uy, uz], f: [fx, fy, fz] };
}

function toWorld(b, ox, oy, oz, lx, ly, lz) {
  return [
    ox + lx * b.r[0] + ly * b.u[0] + lz * b.f[0],
    oy + lx * b.r[1] + ly * b.u[1] + lz * b.f[1],
    oz + lx * b.r[2] + ly * b.u[2] + lz * b.f[2],
  ];
}

export function buildBouquetGeometry() {
  const ma = new MeshAssembler();

  // 1. Thick Gathered Green Stems + Long Narrow Leaves
  for (let i = 0; i < BOUQUET_LILIES.length; i++) {
    const [bx, by, bz] = BOUQUET_LILIES[i];
    const pts = [];
    const rads = [];
    const steps = 20;
    const xBot = bx * 0.16;
    const zBot = bz * 0.16;
    const shade = 0.82 + (i % 3) * 0.12;

    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const y = WAIST_Y - 1.02 + (by - (WAIST_Y - 1.02)) * u;
      const pinch = Math.exp(-Math.pow((u - 0.42) * 4.5, 2));
      const x = (xBot * (1 - u) + bx * u) * (1 - 0.62 * pinch);
      const z = (zBot * (1 - u) + bz * u) * (1 - 0.62 * pinch);
      pts.push([x, y, z]);
      rads.push(0.028 * (1 - 0.15 * u));
    }
    ma.addTube(
      pts, rads, 8,
      (u) => [(0.14 + u * 0.08) * shade, (0.48 + u * 0.18) * shade, (0.12 + u * 0.05) * shade],
      0, 0, bx, by, bz
    );

    // 2 long narrow lily leaves framing the bouquet
    for (let l = 0; l < 2; l++) {
      const idx = Math.floor((0.46 + l * 0.22) * steps);
      const [sx, sy, sz] = pts[idx];
      const angle = i * 2.1 + l * Math.PI * 0.85;
      const ca = Math.cos(angle), sa = Math.sin(angle);
      const leafLen = 0.58 + (l % 2) * 0.16;

      ma.addGrid(10, 4, (u, v) => {
        const w = Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.085;
        const arch = Math.sin(u * Math.PI * 0.85) * 0.18 - u * u * 0.22;
        const r = u * leafLen;
        const crease = (1 - Math.abs(v)) * 0.024;
        return [
          sx + ca * r - sa * v * w,
          sy + arch - crease,
          sz + sa * r + ca * v * w,
          0.16 + u * 0.08, 0.56 + u * 0.18, 0.16 + u * 0.06,
          0.16, 0.56, 0.16,
          1, i * 0.06, 0, 1, u,
          sx, sy, sz,
        ];
      });
    }
  }

  // Extra bundled cut stems below the bow for a lush gathered look
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + 0.2;
    const pts = [];
    const rads = [];
    for (let s = 0; s <= 10; s++) {
      const u = s / 10;
      const y = WAIST_Y - 1.05 + u * 1.18;
      const pinch = Math.exp(-Math.pow((u - 0.85) * 4.0, 2));
      const spread = (0.08 + (1 - u) * 0.15) * (1 - 0.55 * pinch);
      pts.push([Math.cos(a) * spread, y, Math.sin(a) * spread]);
      rads.push(0.025);
    }
    ma.addTube(pts, rads, 6, (u) => [0.14 + u * 0.06, 0.46 + u * 0.14, 0.12 + u * 0.04], 0, 0, 0, 0, 0);
  }

  // 2. Sculpted 3D Tan Satin Ribbon Bow (large, lush, no dark eye-like holes)
  const bowY = WAIST_Y + 0.02;
  const bowZ = 0.20;

  // Tight waist wrap band
  ma.addGrid(6, 28, (u, v) => {
    const a = (v + 1) * Math.PI;
    const y = bowY + (u - 0.5) * 0.14;
    return [
      Math.cos(a) * 0.18, y, Math.sin(a) * 0.16,
      0.86, 0.68, 0.44, 0.86, 0.68, 0.44,
      2, 0, 0, 1, u, 0, bowY, 0,
    ];
  });

  // Wide pleated satin bow loops with realistic silk gather folds near knot
  for (const side of [-1, 1]) {
    ma.addGrid(20, 14, (u, v) => {
      const arch = Math.sin(u * Math.PI);
      // 3 silk gather pleats radiating from the center knot
      const pleats = Math.sin(v * Math.PI * 3.0) * 0.016 * (1.0 - u * 0.5);
      const lx = side * (0.04 + u * 0.52);
      const ly = bowY + v * (0.035 + arch * 0.22);
      const lz = bowZ + 0.04 + arch * 0.13 + Math.cos(v * Math.PI * 0.5) * 0.03 + pleats;
      // Darken inside folds & near knot for 3D silk depth
      const foldShade = (0.74 + 0.26 * arch) * (0.86 + 0.14 * Math.cos(v * Math.PI * 3.0));
      return [
        lx, ly, lz,
        0.95 * foldShade, 0.77 * foldShade, 0.52 * foldShade, 0.95, 0.77, 0.52,
        2, 0, 0, 1, u, 0, bowY, bowZ,
      ];
    });

    // Long flowing swallowtail tails with gentle silk ripple
    ma.addGrid(18, 8, (u, v) => {
      const notch = u > 0.85 ? (1 - Math.abs(v)) * 0.13 : 0;
      const uu = Math.max(0, u - notch);
      const ripple = Math.sin(uu * 5.0 + v * 1.6) * 0.035;
      const tx = side * (0.05 + uu * 0.38) + v * 0.115 * (0.62 + 0.48 * uu);
      const ty = bowY - uu * 0.94;
      const tz = bowZ + 0.06 + ripple;
      const shade = 0.84 + 0.16 * Math.sin(uu * 5.0);
      return [
        tx, ty, tz,
        0.90 * shade, 0.72 * shade, 0.48 * shade, 0.90, 0.72, 0.48,
        2, 0, 1, 1, u, 0, bowY, bowZ,
      ];
    });
  }

  // Plump center knot
  ma.addGrid(8, 12, (u, v) => {
    const a = (v + 1) * Math.PI;
    const phi = (u - 0.5) * Math.PI;
    return [
      Math.cos(phi) * Math.cos(a) * 0.09,
      bowY + Math.sin(phi) * 0.08,
      bowZ + 0.08 + Math.cos(phi) * Math.sin(a) * 0.06,
      0.96, 0.80, 0.58, 0.96, 0.80, 0.58,
      2, 0, 0, 1, u, 0, bowY, bowZ,
    ];
  });

  // 3. 9 Large Oriental Stargazer Lilies + 3 Buds (each with natural organic variation)
  for (let i = 0; i < BOUQUET_LILIES.length; i++) {
    const [bx, by, bz, dx, dy, dz, scale, palKey, maxOpen, delay] = BOUQUET_LILIES[i];
    const pal = HERO_PALETTES[palKey];
    const basis = makeBasis(dx, dy, dz);
    const rotOffset = i * 0.55 + Math.sin(i * 2.7) * 0.18;

    for (let p = 0; p < 6; p++) {
      const isInner = p % 2 === 1;
      // Natural per-flower & per-petal variation so no two blooms look identical
      const seed = i * 7.31 + p * 2.17;
      const angleJitter = Math.sin(seed * 1.9) * 0.045;
      const a = (p / 6) * TAU + rotOffset + angleJitter;
      const ca = Math.cos(a), sa = Math.sin(a);
      const lenVar = 1.0 + Math.sin(seed * 3.1) * 0.06;
      const widVar = 1.0 + Math.cos(seed * 2.3) * 0.07;
      const curlVar = 1.0 + Math.sin(seed * 4.7) * 0.14;

      const len = (isInner ? 0.94 : 0.91) * scale * lenVar;
      const maxW = (isInner ? 0.27 : 0.21) * scale * widVar;
      const layerOffset = isInner ? 0.030 * scale : 0.0;

      ma.addThickPetal(18, 10, (u, v) => {
        // Elongated pointed tepal silhouette (wide open star-shaped trumpet)
        const w = Math.sin(Math.pow(u, 0.62) * Math.PI) * (1 - 0.18 * u * u) * maxW;
        const recurve = Math.max(0, u - 0.56) / 0.44;
        const r = 0.025 * scale + Math.pow(u, 0.90) * len * 0.88 + recurve * recurve * 0.14 * scale * curlVar;
        const yBase =
          0.02 * scale +
          Math.sin(u * Math.PI * 0.68) * 0.40 * scale -
          recurve * recurve * 0.30 * scale * curlVar +
          layerOffset;

        const rib = Math.exp(-v * v * 16.0) * 0.032 * scale * (1 - u * 0.28);
        const ruffle = Math.sin(u * 20.0 + p * 2.1 + i) * Math.pow(Math.abs(v), 1.8) * 0.017 * scale * Math.sin(u * Math.PI);
        const cup = (1 - v * v) * 0.052 * scale * (1 - recurve * 0.45);

        const lx = ca * r - sa * v * w;
        const lz = sa * r + ca * v * w;
        const ly = yBase + rib + ruffle - cup * 0.38;
        const [wx, wy, wz] = toWorld(basis, bx, by, bz, lx, ly, lz);

        const thrMix = Math.max(0, 1 - u * 3.8);
        const eClamp = Math.min(1, Math.pow(Math.abs(v), 2.3) * 0.92 + Math.pow(Math.max(0, u - 0.82) / 0.18, 1.5) * 0.55);

        let cr = pal.mid[0] * (1 - eClamp) + pal.edge[0] * eClamp;
        let cg = pal.mid[1] * (1 - eClamp) + pal.edge[1] * eClamp;
        let cb = pal.mid[2] * (1 - eClamp) + pal.edge[2] * eClamp;

        cr = cr * (1 - thrMix) + pal.throat[0] * thrMix;
        cg = cg * (1 - thrMix) + pal.throat[1] * thrMix;
        cb = cb * (1 - thrMix) + pal.throat[2] * thrMix;

        return [
          wx, wy, wz, cr, cg, cb,
          pal.speckle[0], pal.speckle[1], pal.speckle[2],
          3, delay, p, maxOpen, u, bx, by, bz,
        ];
      }, 0.012 * scale);
    }

    // 6 Curved Stamens + Tilted Orange Anthers
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * TAU + rotOffset + 0.26;
      const ca = Math.cos(a), sa = Math.sin(a);
      const pts = [];
      const rads = [];
      for (let k = 0; k <= 7; k++) {
        const u = k / 7;
        const r = (0.03 + Math.sin(u * Math.PI * 0.62) * 0.19) * scale * (0.3 + 0.7 * maxOpen);
        const y = (0.05 + u * 0.52) * scale;
        pts.push(toWorld(basis, bx, by, bz, ca * r, y, sa * r));
        rads.push(0.009 * scale);
      }
      ma.addTube(pts, rads, 5, (u) => [0.76 + u * 0.12, 0.90, 0.48 + u * 0.1], 4, delay, bx, by, bz);

      const tip = pts[pts.length - 1];
      const aPts = [];
      const aRads = [];
      for (let k = 0; k <= 4; k++) {
        const u = k / 4 - 0.5;
        aPts.push([tip[0] + ca * u * 0.10 * scale, tip[1] + u * 0.035 * scale, tip[2] + sa * u * 0.10 * scale]);
        aRads.push((Math.cos(u * Math.PI) * 0.028 + 0.005) * scale);
      }
      ma.addTube(aPts, aRads, 6, () => [0.98, 0.44, 0.05], 5, delay, bx, by, bz);
    }

    // 1 Longer Central Pistil + 3-Lobed Stigma
    const pPts = [];
    const pRads = [];
    for (let k = 0; k <= 7; k++) {
      const u = k / 7;
      pPts.push(toWorld(basis, bx, by, bz, Math.sin(u * 1.2) * 0.02 * scale, (0.04 + u * 0.66) * scale, 0));
      pRads.push((k >= 6 ? 0.028 : 0.012) * scale);
    }
    ma.addTube(pPts, pRads, 6, (u) => (u > 0.85 ? [0.74, 0.92, 0.44] : [0.56, 0.84, 0.40]), 4, delay, bx, by, bz);
  }

  return ma.toBufferGeometry();
}

export function buildSinglePetalGeometry() {
  const ma = new MeshAssembler();
  ma.addGrid(8, 5, (u, v) => {
    const w = Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.055;
    const cup = (1 - v * v) * 0.018;
    const curl = Math.max(0, u - 0.62) * 0.035;
    return [
      v * w, (u - 0.45) * 0.16, cup + Math.sin(u * Math.PI) * 0.02 - curl,
      1, 1, 1, 1, 1, 1,
      3, 0, 0, 1, u, 0, 0, 0,
    ];
  });
  return ma.toBufferGeometry();
}
