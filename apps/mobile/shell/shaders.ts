/** The programs of the drawn glass (chip.ts), in the graphics chip's own language. */
export const PLACE = `#version 300 es
uniform vec4 to, from; uniform float up; out vec2 uv;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  uv = from.xy + corner * from.zw;
  vec2 at = (to.xy + corner * to.zw) * 2. - 1.;
  gl_Position = vec4(at.x, at.y * up, 0, 1);
}`
export const HEAD = `#version 300 es
precision highp float; in vec2 uv; out vec4 dot_;
`
/** A blur of 2 px in five looks that each take two dots at once. */
export const SOFTEN = `uniform sampler2D map; uniform vec2 along;
void main() {
  dot_ = texture(map, uv) * .2042
    + (texture(map, uv + along * 1.4073) + texture(map, uv - along * 1.4073)) * .3040
    + (texture(map, uv + along * 3.2943) + texture(map, uv - along * 3.2943)) * .0940;
}`
/** How far a curved edge moves what is seen at `p`, in shares of its reach, and to which side. */
const EDGE = `vec3 edge(vec2 p, vec2 size, float round_, float depth) {
  vec2 q = abs(p) - (size * .5 - round_);
  bool corner = q.x > 0. && q.y > 0.;
  float far = corner ? length(q) : max(q.x, q.y);
  float steep = clamp(1. + (far - round_) / depth, 0., 1.);
  vec2 way = corner ? q / far : q.x > q.y ? vec2(1, 0) : vec2(0, 1);
  return vec3(sign(p) * way * (1. - sqrt(1. - steep * steep)), far - round_);
}
`
/** The same colours as the CSS filters `saturate` and `brightness`, and then the veil on top. */
const TINT = `uniform vec3 light; uniform vec4 veil;
vec3 tint(vec3 c) {
  c = clamp(mix(vec3(dot(c, vec3(.213, .715, .072))), c, light.x), 0., 1.);
  return mix(min(min(c * light.y, 1.) * light.z, 1.), veil.rgb, veil.a);
}
`
/** A piece of glass: it looks at the page through the curve of curve.ts. */
export const GLASS = `uniform sampler2D map; uniform vec2 size, share; uniform vec3 shape;
${EDGE}${TINT}void main() {
  vec2 p = (uv - .5) * size;
  vec2 at = p - edge(p, size, shape.x, shape.y).xy * shape.z;
  dot_ = vec4(tint(texture(map, (at / size + .5) * share).rgb), 1);
}`
/** The edge of the drop over the tabs (rim.ts). `middle`, `bar` and `spot` are in px from the first dot of what lies behind. */
export const RIM = `uniform sampler2D map, soft, marks;
uniform vec2 size, whole, share, middle, stretch, spot; uniform vec4 shape, bar, ink; uniform vec3 pane; uniform float larger;
${EDGE}${TINT}
vec3 under(vec2 at) {
  vec3 c = texture(map, at / whole * share).rgb;
  vec2 p = at - bar.xy;
  vec3 bent = edge(p, bar.zw, pane.x, pane.y);
  vec3 glass = tint(texture(soft, (at - bent.xy * pane.z) / whole * share).rgb);
  c = mix(c, glass, clamp(.5 - bent.z * 2., 0., 1.));
  // The bar's own edge, as styles/material.css darkens it.
  c *= 1. - .16 * exp(-bent.z * bent.z);
  return mix(c, ink.rgb, ink.a * texture(marks, (spot + (at - middle) / larger) / whole).a);
}
void main() {
  vec2 p = (uv - .5) * size;
  vec2 bent = edge(p, size, shape.x, shape.y).xy;
  vec3 c;
  for (int i = 0; i < 3; i++)
    c[i] = under(middle + (p - bent * shape.z * (1. + float(i - 1) * shape.w)) * stretch)[i];
  float rim = clamp(length(bent) * 40., 0., 1.);
  dot_ = vec4(c * rim, rim);
}`
