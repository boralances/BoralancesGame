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
attribute vec3 cell;
uniform float time;
uniform float swell;
varying vec2 ground;
varying vec2 inside;
varying vec4 edge;
void main() {
  vec4 world = modelMatrix * vec4(position + cell, 1.0);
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
  // The stone channel covers the first 0.115 of a shored side.
  shoreline -= 0.115;
  float foam = 1.0 - smoothstep(0.02, 0.1, shoreline + (fine - 0.5) * 0.08);
  float shade = smoothstep(-0.02, 0.3, shoreline);
  #ifdef LAVA
    vec3 color = mix(deep * 0.55, deep * 1.7, slow);
    color = mix(color, bright, line * 0.95);
    color += bright * foam * 0.45;
  #else
    vec3 color = mix(mix(deep, bright, 0.42), mix(deep, bright, 0.22 + slow * 0.3), shade);
    color = mix(color, bright, line * 0.45);
    color = mix(color, vec3(0.92, 0.99, 1.0), foam * 0.7);
  #endif
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

/** Liquid rolling over an open edge. `flow` is the distance along the lip and the way down, 0 to 1. */
export const FALL_VERTEX = /* glsl */ `
attribute vec2 flow;
uniform float time;
uniform float swell;
varying vec2 sheet;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  world.y += (1.0 - flow.y) * swell * (sin(world.x * 3.1 + time * 1.7) + cos(world.z * 2.7 - time * 1.3)) * 0.5;
  sheet = flow;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const FALL_FRAGMENT = /* glsl */ `
uniform float time;
uniform vec3 deep;
uniform vec3 bright;
varying vec2 sheet;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}
void main() {
  float streak = noise(vec2(sheet.x * 11.0, sheet.y * 2.4 - time * 1.5));
  float thread = noise(vec2(sheet.x * 27.0, sheet.y * 1.6 - time * 2.1));
  float body = 0.55 * streak + 0.45 * thread;
  #ifdef LAVA
    vec3 color = mix(deep * 1.4, bright, smoothstep(0.4, 0.8, body));
  #else
    vec3 color = mix(mix(deep, bright, 0.45), vec3(0.92, 0.99, 1.0), smoothstep(0.42, 0.85, body));
    color = mix(vec3(0.92, 0.99, 1.0), color, smoothstep(0.0, 0.16, sheet.y));
  #endif
  // The sheet breaks into threads before it is gone.
  float alpha = smoothstep(sheet.y * 0.95, sheet.y * 0.95 + 0.35, body + 0.3) * (1.0 - smoothstep(0.55, 1.0, sheet.y));
  gl_FragColor = vec4(color, alpha * 0.94);
  #include <colorspace_fragment>
}`;

/** Motes rising out of a gap. `seed` holds x, z, phase and size. */
export const MOTE_VERTEX = /* glsl */ `
attribute vec4 seed;
uniform float time;
varying vec2 quad;
varying float glow;
void main() {
  float rise = fract(seed.z + time * (0.16 + seed.w * 0.1));
  vec4 view = modelViewMatrix * vec4(seed.x + sin(time * 0.9 + seed.w * 20.0) * 0.05, -0.62 + rise * 1.35, seed.y, 1.0);
  view.xy += position.xy * (0.05 + seed.w * 0.045);
  quad = position.xy * 2.0;
  glow = smoothstep(0.0, 0.3, rise) * smoothstep(1.0, 0.6, rise);
  gl_Position = projectionMatrix * view;
}`;

export const MOTE_FRAGMENT = /* glsl */ `
uniform vec3 ink;
varying vec2 quad;
varying float glow;
void main() {
  float r = clamp(1.0 - length(quad), 0.0, 1.0);
  gl_FragColor = vec4(ink, r * r * 1.4 * glow);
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

/** Wires in the seams. `run` is the distance walked, the side of the strip and the switch it belongs to. */
export const TRACE_VERTEX = /* glsl */ `
attribute vec3 run;
uniform float power[LANES];
varying vec2 wire;
varying float on;
void main() {
  wire = run.xy;
  on = 0.0;
  for (int i = 0; i < LANES; i++) if (abs(run.z - float(i)) < 0.5) on = power[i];
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Dim dashes while the switch is up. Pressing it fills the wire and sends pulses toward the bridge. */
export const TRACE_FRAGMENT = /* glsl */ `
uniform float time;
uniform vec3 idle;
uniform vec3 live;
varying vec2 wire;
varying float on;
void main() {
  float dash = smoothstep(0.3, 0.36, abs(fract(wire.x * 5.0) - 0.5) + 0.12);
  float ahead = fract(wire.x * 0.42 - time * 0.55);
  float pulse = smoothstep(0.8, 1.0, ahead);
  float core = 1.0 - smoothstep(0.25, 1.0, abs(wire.y)) * 0.55;
  vec3 color = mix(idle, live, on) + vec3(pulse * on * 0.7);
  float alpha = mix(0.85 * dash, 0.8 + 0.2 * pulse, on) * core;
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}`;

/**
 * Hard-light panels that flip open one after another. `leaf` is the panel's index and whether it is the ghost
 * outline; `span` is the tile's centre and the direction it unfolds in.
 */
export const BRIDGE_VERTEX = /* glsl */ `
attribute vec2 leaf;
attribute vec4 span;
uniform float open;
varying vec2 face;
varying float ghost;
varying float shade;
varying float place;
void main() {
  ghost = leaf.y;
  float turn = smoothstep(leaf.x * 0.2, leaf.x * 0.2 + 0.4, open);
  float angle = (1.0 - turn) * 3.14159;
  float grow = ghost > 0.5 ? 1.0 : smoothstep(0.0, 0.12, turn);
  if (ghost > 0.5) { angle = 0.0; turn = 1.0; }
  vec2 local = position.xy;
  vec2 bent = vec2(local.x * cos(angle) - local.y * sin(angle), local.x * sin(angle) + local.y * cos(angle));
  float along = (leaf.x - PANELS * 0.5) * REACH + bent.x * grow;
  float across = position.z * (ghost > 0.5 ? 1.0 : grow);
  vec3 at = vec3(span.x + span.z * along - span.w * across, 0.165 + bent.y + (1.0 - turn) * 0.05, span.y + span.w * along + span.z * across);
  face = vec2(local.x / REACH, position.z / 0.86 + 0.5);
  place = along;
  shade = abs(normal.y) > 0.5 ? 1.0 : 0.55;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
}`;

export const BRIDGE_FRAGMENT = /* glsl */ `
uniform float time;
uniform float open;
uniform vec3 ink;
varying vec2 face;
varying float ghost;
varying float shade;
varying float place;
void main() {
  vec2 rim = abs(face * 2.0 - 1.0);
  float side = smoothstep(0.86, 0.94, rim.y);
  float joint = smoothstep(0.72, 0.9, rim.x);
  if (ghost > 0.5) {
    float dash = step(0.5, fract(face.x * 2.0 + 0.25));
    float outline = smoothstep(0.93, 0.96, rim.y) * dash;
    if (outline < 0.5) discard;
    gl_FragColor = vec4(mix(ink, vec3(1.0), 0.35), 0.75 * (1.0 - smoothstep(0.0, 0.5, open)));
  } else {
    float sweep = smoothstep(0.75, 1.0, 1.0 - abs(fract(place * 0.8 - time * 0.35) * 2.0 - 1.0));
    float weave = 0.5 + 0.5 * sin(face.y * 44.0);
    vec3 color = ink * (0.62 + 0.1 * weave + 0.3 * sweep);
    color = mix(color, vec3(0.8, 0.99, 1.0), max(side * 0.95, joint * 0.4));
    gl_FragColor = vec4(color * shade, 0.93);
  }
  #include <colorspace_fragment>
}`;

/** A soft pool of colour on the ground under something that hovers. */
export const HALO_VERTEX = /* glsl */ `
varying vec2 disc;
void main() {
  disc = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const HALO_FRAGMENT = /* glsl */ `
uniform vec3 ink;
uniform float lift;
varying vec2 disc;
void main() {
  float r = length(disc);
  // Rises: the shadow spreads and pales. Falls: it tightens.
  float reach = 0.42 + 0.07 * lift;
  float shadow = (1.0 - smoothstep(reach * 0.35, reach, r)) * (0.34 - 0.06 * lift);
  float ring = smoothstep(0.62, 0.66, r) * (1.0 - smoothstep(0.7, 0.74, r));
  float alpha = max(shadow, ring * 0.7);
  gl_FragColor = vec4(mix(vec3(0.01, 0.02, 0.06), ink, ring), alpha);
  #include <colorspace_fragment>
}`;

/** The hero's contact shadow and team-coloured ring in one quad. `height` is 0 on the ground, 1 at the top of a jump. */
export const FOOT_FRAGMENT = /* glsl */ `
uniform vec3 ink;
uniform float height;
varying vec2 disc;
void main() {
  float r = length(disc);
  float reach = mix(0.62, 0.46, height);
  float shadow = (1.0 - smoothstep(reach * 0.3, reach, r)) * mix(0.5, 0.26, height);
  float ring = smoothstep(0.76, 0.79, r) * (1.0 - smoothstep(0.86, 0.89, r)) * mix(0.9, 0.35, height);
  float glow = smoothstep(0.45, 0.8, r) * (1.0 - smoothstep(0.84, 1.0, r)) * 0.22;
  float alpha = max(shadow, max(ring, glow));
  vec3 color = mix(vec3(0.01, 0.02, 0.06), ink, clamp((ring + glow) / max(alpha, 0.001), 0.0, 1.0));
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}`;
