// Materials. Everything extends three's standard material so all lights, shadows and the environment agree.
import * as THREE from 'three';

// Hair lighting: soft wrapped diffuse, two highlights across the strand (Kajiya-Kay), and light glowing through from behind.
const HAIR = /* glsl */`
varying vec3 vT; varying float vTip; varying float vK;
#undef RE_Direct
void RE_Direct_Hair(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight o){
  float nl = dot(N, L.direction), w = clamp((nl + .35) / 1.35, 0., 1.); w = mix(w, w*w, .35);
  o.directDiffuse += w * L.color * BRDF_Lambert(m.diffuseColor);
  vec3 T = normalize(vT), H = normalize(L.direction + V);
  float a = dot(T, H) + .06, b = dot(T, H) - .10, s = smoothstep(-.1, .5, nl) * vTip;
  float s1 = pow(max(0., 1. - a*a), 90.), s2 = pow(max(0., 1. - b*b), 22.);
  o.directSpecular += L.color * s * (s1 * .045 + s2 * .11 * m.diffuseColor);
  float thru = pow(clamp(dot(V, -L.direction), 0., 1.), 3.) * vTip * smoothstep(1., .15, abs(dot(N, V)));
  o.directDiffuse += L.color * thru * .42 * sqrt(m.diffuseColor) * (1. - .5*step(.5, vK));
}
#define RE_Direct RE_Direct_Hair
`;

export function furMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aRoot; attribute vec4 aN; attribute vec4 aD; attribute vec4 aP; attribute vec4 aC;
      uniform float uTime, uPix, uWide, uSwell; uniform vec4 uTouch; uniform vec3 uStroke, uWind;
      varying vec3 vT; varying float vTip; varying float vK; varying vec3 vC; varying float vR;`)
      .replace('#include <beginnormal_vertex>', `
        float t = position.y, kd = aN.w * 3.175; vK = kd; vR = aP.y; vTip = t; vC = aC.rgb * aC.rgb;
        #include <skinbase_vertex>
        mat4 M = skinWeight.x*boneMatX + skinWeight.y*boneMatY + skinWeight.z*boneMatZ + skinWeight.w*boneMatW;
        M /= max(M[3][3], .001);
        vec3 Rt = (M * vec4(aRoot, 1.)).xyz, Nn = normalize(mat3(M) * aN.xyz), Dd = normalize(mat3(M) * aD.xyz + 1e-4);
        float L = aP.x * (1. + uSwell), h1 = aP.y * 6.2832, h2 = aP.w * 6.2832;
        vec3 Bt = cross(Nn, Dd);
        Dd = normalize(Dd + Bt * sin(h1) * .17 + Nn * (aP.w - .4) * .34);
        float air = .5 + .5 * sin(uTime * 1.7 + dot(Rt, vec3(2.1, 1.3, 2.7)));
        vec3 bend = vec3(0., -.9, 0.) * L + uWind * (.4 + air) ;
        float tq = smoothstep(uTouch.w, 0., distance(Rt, uTouch.xyz)); 
        vec3 dir = normalize(mix(Dd, uStroke + Dd * .3, tq * .8) + bend * (kd > .5 ? .12 : 1.));
        float lift = kd > .5 ? .55 : mix(.55, .34, smoothstep(.05, .2, aP.x)) * (1. - .6*tq);
        vec3 c1 = normalize(mix(dir, Nn, lift + .18)), c2 = normalize(mix(dir, Nn, lift * .25));
        if (kd > .5) { c1 = normalize(aN.w > 0. ? mix(dir, Nn, .35) : Nn); c2 = normalize(dir + vec3(0., -.28, 0.)); }
        vec3 crv = (Bt * cos(h2) + Nn * sin(h2)) * L * .09 * (kd > .5 ? .2 : 1.);
        vec3 Pp = Rt + L * (c1 * (t - .5*t*t) + c2 * .5*t*t) * 1.05 + crv * sin(t * 4.2);
        vec3 Tn = normalize(c1 * (1. - t) + c2 * t + crv / max(L, .01) * 4.2 * cos(t * 4.2));
        float low = Pp.y - .012 - .02 * aP.y; if (low < 0.) { Pp.y -= low; Tn.y *= .2; }
        vec3 Vv = normalize(cameraPosition - Pp); float dst = distance(cameraPosition, Pp);
        vec3 Sd = normalize(cross(Tn, Vv) + 1e-5);
        float wd = kd > .5 ? .0032 * (1. - t * .9) : .0066 * uWide * aP.z * (1. - pow(t, 1.6) * .93);
        wd = max(wd, dst * uPix * (kd > .5 ? .55 : .5) * (1. - t * .5));
        Pp += Sd * position.x * wd * .5;
        vT = normalize(mat3(viewMatrix) * Tn);
        vec3 fc = normalize(cross(Sd, Tn)); if (dot(fc, Vv) < 0.) fc = -fc;
        vec3 objectNormal = normalize(Nn * .82 + fc * .25 + Tn * .12 + Sd * position.x * .12);
        if (kd > .5) objectNormal = normalize(Nn + Vv);`)
      .replace('#include <skinnormal_vertex>', '').replace('#include <begin_vertex>', 'vec3 transformed = Pp;').replace('#include <skinning_vertex>', '');
    // the block above already declared the bone matrices
    const i = s.vertexShader.indexOf('#include <skinbase_vertex>'), j = s.vertexShader.lastIndexOf('#include <skinbase_vertex>');
    if (j > i) s.vertexShader = s.vertexShader.slice(0, j) + s.vertexShader.slice(j + 26);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + HAIR + 'varying vec3 vC; varying float vR;')
      .replace('#include <color_fragment>', `
        float ao = vK > .5 ? 1. : mix(.42, 1.06, smoothstep(0., .75, vTip)) * (.86 + .28 * vR);
        diffuseColor.rgb = pow(vC, vec3(mix(1.22, .94, vTip))) * ao;`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;');
  };
  return m;
}

export function skinMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: .75, vertexColors: true, shadowSide: THREE.BackSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFur, aKind, aTongue; uniform float uTongue; varying float vFur, vKd; varying vec3 vT, vO; varying float vTip, vK;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position + vec3(0., -.35*aTongue*aTongue, 1.) * aTongue * uTongue; vFur = aFur; vKd = aKind; vO = position; vTip = .35; vK = 0.; vT = normalize(cross(objectNormal, vec3(.3,.2,1.)));');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + HAIR.replace('RE_Direct_Hair(const', 'RE_Direct_Hair(const').replace('#define RE_Direct RE_Direct_Hair', `
      varying float vFur, vKd; varying vec3 vO;
      void RE_Direct_Skin(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight o){
        if (vKd < .5) { RE_Direct_Hair(L, P, N, V, cc, m, o); return; }
        RE_Direct_Physical(L, P, N, V, cc, m, o);
        float back = clamp(-dot(N, L.direction), 0., 1.);
        if (vKd > 1.5 && vKd < 2.5) o.directDiffuse += L.color * back * vec3(.55, .16, .10) * .5;
        else o.directDiffuse += L.color * vec3(.10, .02, .015) * clamp(.4 - abs(dot(N, L.direction)), 0., 1.);
      }
      #define RE_Direct RE_Direct_Skin`))
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vKd < .5) { float n = fract(sin(dot(floor(vO * 260.), vec3(12.9, 78.2, 37.7))) * 43758.5); diffuseColor.rgb *= mix(.95, .46, smoothstep(.02, .12, vFur)) * (.8 + .3 * n); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKd > 2.5 ? .34 : vKd > .5 ? .48 : .95;');
  };
  return m;
}

// The shadow comes from the skin pushed out to about where the fur ends.
export function depthMaterial(U) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFur;').replace('#include <begin_vertex>', 'vec3 transformed = position + normal * aFur * .32;'); };
  return m;
}

export function eyeMaterial([inner, outer]) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .06, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.1 });
  const U = m.userData.u = { uPupil: { value: .4 }, uIn: { value: new THREE.Color().setRGB(...inner, THREE.SRGBColorSpace) }, uOut: { value: new THREE.Color().setRGB(...outer, THREE.SRGBColorSpace) }, uGlow: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO, vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = normalize(position); vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vO, vE; uniform float uPupil, uGlow; uniform vec3 uIn, uOut;
      float h1(float n){ return fract(sin(n * 91.345) * 47453.5); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); float n = i.x + i.y*57.; return mix(mix(h1(n), h1(n+1.), f.x), mix(h1(n+57.), h1(n+58.), f.x), f.y); }`)
      .replace('#include <color_fragment>', `
        vec3 E = normalize(vE), O = normalize(vO), rf = refract(-E, O, .72);
        vec2 q = O.xy + rf.xy / max(.25, -rf.z) * .20 * clamp(O.z, 0., 1.);          // the iris sits below the cornea
        float r = length(q) / .93, an = atan(q.y, q.x);
        float fb = vn(vec2(an * 22., r * 3.)) * .55 + vn(vec2(an * 60., r * 5. + 9.)) * .45;
        vec3 ir = mix(uIn, uOut, smoothstep(.38, .92, r + (fb - .5) * .25)) * (.42 + 1.05 * fb);
        ir += uIn * .5 * smoothstep(.62, .3, r) * fb;
        ir *= mix(1., .10, smoothstep(.84, 1.03, r)) * mix(.62, 1.15, smoothstep(.75, -.6, q.y));
        float pw = mix(.05, .66, uPupil), ph = mix(.64, .70, uPupil);
        float pe = length(vec2(q.x / pw, q.y / ph)); pe = mix(max(abs(q.x) / (pw * sqrt(max(.0, 1. - pow(abs(q.y) / ph, 2.)) ) + 1e-3), abs(q.y) / ph), pe, .5);
        float aa = fwidth(pe) + .06; float pu = smoothstep(1. - aa, 1. + aa, pe);
        diffuseColor.rgb = mix(vec3(.004) + uGlow * vec3(.25, .8, .35), ir, pu);
        if (r > 1.08) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .48, .44), smoothstep(1.08, 1.2, r));
        float up = smoothstep(.95, .35, O.y); diffuseColor.rgb *= mix(.35, 1., up);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * .16;`);
  };
  return m;
}

export function lidMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <color_fragment>', `#include <color_fragment>
      float a = atan(vO.x, vO.z) * 90.; float n = fract(sin(floor(a + vO.y * 60.) * 12.98) * 43758.5); diffuseColor.rgb *= .72 + .4 * n;`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
  };
  return m;
}
