/** Small GLSL programs for the quest scene. Inputs to pow() and log() stay positive so no driver warns. */

/** Used by the warp pads (a disc) and by the open exit (a doorway, with DOORWAY defined). */
export const VORTEX_VERTEX = /* glsl */ `
varying vec2 disc;
void main() {
  disc = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const VORTEX_FRAGMENT = /* glsl */ `
uniform float time;
uniform float spin;
uniform float power;
uniform vec3 ink;
varying vec2 disc;
void main() {
  float r = length(disc);
  float angle = atan(disc.y, disc.x);
  float fall = log(r + 0.12) * 5.0;
  float arms = 0.5 + 0.5 * sin(angle * 3.0 + (fall + time * 3.2) * spin);
  float streaks = 0.5 + 0.5 * sin(angle * 7.0 + (fall * 1.7 + time * 5.0) * spin);
  vec3 color = ink * (0.14 + arms * 0.62 * min(r, 1.0) + arms * streaks * 0.38);
  color += mix(vec3(1.0), ink, 0.35) * smoothstep(0.32, 0.0, r) * 0.85;
  #ifdef DOORWAY
    float shape = 1.0 - smoothstep(0.9, 1.0, max(abs(disc.x), abs(disc.y)));
  #else
    float shape = 1.0 - smoothstep(0.92, 1.0, r);
  #endif
  gl_FragColor = vec4(color, shape * power * 0.95);
  #include <colorspace_fragment>
}`;

export const LIQUID_VERTEX = /* glsl */ `
attribute vec4 shore;
uniform float time;
uniform float swell;
varying vec2 ground;
varying vec2 inside;
varying vec4 edge;
void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  world.y += swell * (sin(world.x * 3.1 + time * 1.7) + cos(world.z * 2.7 - time * 1.3)) * 0.5;
  ground = world.xz;
  inside = position.xz + 0.5;
  edge = shore;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const LIQUID_FRAGMENT = /* glsl */ `
uniform float time;
uniform vec3 deep;
uniform vec3 bright;
varying vec2 ground;
varying vec2 inside;
varying vec4 edge;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}
void main() {
  vec2 p = ground * 2.2;
  float slow = noise(p + vec2(time * 0.22, time * 0.13));
  float fine = noise(p * 2.3 - vec2(time * 0.31, time * 0.2) + slow * 1.6);
  // Bright where two drifting noise fields cross: ripples of light on water, cracks in lava crust.
  float line = 1.0 - smoothstep(0.0, 0.13, abs(slow - fine));
  // Distance to the nearest side that touches land.
  float shoreline = min(min(mix(1.0, 1.0 - inside.x, edge.x), mix(1.0, inside.x, edge.y)),
                        min(mix(1.0, 1.0 - inside.y, edge.z), mix(1.0, inside.y, edge.w)));
  float foam = 1.0 - smoothstep(0.03, 0.12, shoreline + (fine - 0.5) * 0.1);
  #ifdef LAVA
    vec3 color = mix(deep * 0.55, deep * 1.7, slow);
    color = mix(color, bright, line * 0.95);
    color += bright * foam * 0.45;
  #else
    vec3 color = mix(deep, mix(deep, bright, 0.55), slow);
    color = mix(color, bright, line * 0.55);
    color = mix(color, vec3(0.92, 0.99, 1.0), foam * 0.8);
  #endif
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

/** Particles move entirely on the GPU. `seed` holds each one's start point and phase. */
export const PARTICLE_VERTEX = /* glsl */ `
attribute vec4 seed;
uniform float time;
uniform float size;
uniform vec3 wind;
uniform vec3 room;
varying vec2 quad;
varying float fade;
varying float tint;
void main() {
  vec3 p = fract(seed.xyz + wind * time * (0.6 + seed.w * 0.8)) - 0.5;
  // Fade at the top and bottom of the room, so nothing pops when it wraps around.
  fade = smoothstep(0.5, 0.34, abs(p.y));
  p *= room;
  p.x += sin(time * (0.5 + seed.w) + seed.w * 40.0) * 0.35;
  p.y += room.y * 0.32;
  float turn = time * (seed.w - 0.5) * 2.4 + seed.w * 6.283;
  mat2 spin = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  view.xy += spin * position.xy * size * (0.6 + seed.w * 0.8);
  quad = position.xy * 2.0;
  tint = seed.w;
  gl_Position = projectionMatrix * view;
}`;

export const PARTICLE_FRAGMENT = /* glsl */ `
uniform vec3 inkA;
uniform vec3 inkB;
varying vec2 quad;
varying float fade;
varying float tint;
void main() {
  #ifdef LEAF
    // Two circles overlapping: a pointed petal or leaf.
    float shape = max(length(quad - vec2(0.62, 0.0)), length(quad + vec2(0.62, 0.0)));
    float alpha = 1.0 - smoothstep(0.98, 1.1, shape);
  #else
    float alpha = 1.0 - smoothstep(0.1, 1.0, length(quad));
    alpha *= alpha;
  #endif
  gl_FragColor = vec4(mix(inkA, inkB, tint), alpha * fade * 0.85);
  #include <colorspace_fragment>
}`;


export const HOLO_VERTEX = /* glsl */ `
varying vec2 along;
void main() {
  along = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Drifting light bands: the scan cone, the open exit's column and, with BARRIER, the locked door's field. */
export const HOLO_FRAGMENT = /* glsl */ `
uniform float time;
uniform float power;
uniform float density;
uniform vec3 ink;
varying vec2 along;
void main() {
  float bands = 0.62 + 0.38 * sin((along.y * density - time * 1.6) * 6.2832);
  #ifdef BARRIER
    vec2 rim = abs(along * 2.0 - 1.0);
    float shape = 0.34 + 0.5 * smoothstep(0.7, 1.0, max(rim.x, rim.y));
  #else
    float rest = clamp(1.0 - along.y, 0.0, 1.0);
    float shape = rest * rest * smoothstep(0.0, 0.05, along.y);
  #endif
  gl_FragColor = vec4(ink * (0.8 + 0.5 * bands), shape * bands * power);
  #include <colorspace_fragment>
}`;

export const GLASS_VERTEX = /* glsl */ `
varying vec3 facing;
varying vec3 toEye;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  facing = normalize(normalMatrix * normal);
  toEye = normalize(-view.xyz);
  gl_Position = projectionMatrix * view;
}`;

/** A clear centre, a bright rim and one window-shaped glint. */
export const GLASS_FRAGMENT = /* glsl */ `
uniform vec3 ink;
varying vec3 facing;
varying vec3 toEye;
void main() {
  vec3 n = normalize(facing);
  float edge = 1.0 - clamp(abs(dot(n, normalize(toEye))), 0.0, 1.0);
  float rim = edge * edge;
  float glint = smoothstep(0.955, 0.985, dot(n, normalize(vec3(-0.5, 0.62, 0.6))));
  gl_FragColor = vec4(mix(ink, vec3(1.0), glint), clamp(0.07 + rim * 0.85 + glint * 0.8, 0.0, 1.0));
  #include <colorspace_fragment>
}`;
