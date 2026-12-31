import {reveal, revealOnView} from './motion.js';

const canvas = document.getElementById('hero-canvas');
const hero = canvas.closest('.hero');
const visual = canvas.parentElement;
reveal([...hero.querySelectorAll('.hero-copy > *'), visual], {step: 90, offset: 16, duration: 520});
const roleArea = document.querySelector('.role-area');
revealOnView(new Map([[roleArea, [...roleArea.querySelectorAll('.role-heading, .role-card')]]]));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const gl = canvas.getContext('webgl', {alpha: true, antialias: true, premultipliedAlpha: true});

// A continuous, twisted ribbon represents the progression from a rough idea to a structured brief.
const vertexSource = `
attribute vec2 a_uv;
uniform float u_time;
uniform vec2 u_pointer;
uniform float u_aspect;
uniform float u_points;
varying float v_light;
varying float v_edge;
const float TAU = 6.28318530718;
mat2 rotation(float angle) {
  float s = sin(angle), c = cos(angle);
  return mat2(c, -s, s, c);
}
void main() {
  float u = a_uv.x * TAU;
  float v = a_uv.y * TAU;
  float warp = 0.12 * sin(u * 3.0 + u_time * .35);
  float r = 1.19 + warp;
  float tube = .36 + .08 * sin(u * 2.0 + u_time * .24);
  float twist = v + u * 2.0;
  vec3 position = vec3((r + tube * cos(twist)) * cos(u),
      (r + tube * cos(twist)) * sin(u), tube * sin(twist) + .34 * sin(u * 2.0));
  position.yz = rotation(.64 + u_pointer.y * .17) * position.yz;
  position.xz = rotation(.28 + sin(u_time * .24) * .24 + u_pointer.x * .25) * position.xz;
  position.xy = rotation(-.25 + u_time * .09) * position.xy;
  float depth = 5.0 + position.z;
  float perspective = 3.75 / depth;
  vec2 screen = position.xy * perspective;
  screen.x /= max(u_aspect, .9);
  gl_Position = vec4(screen * .78 + vec2(0.0, .035), position.z * .15, 1.0);
  gl_PointSize = u_points * (2.0 + 2.6 * perspective);
  v_light = clamp((1.3 - position.z) * .45, .2, 1.0);
  v_edge = .5 + .5 * cos(u * 3.0 + v * 2.0);
}
`;
const fragmentSource = `
precision mediump float;
uniform float u_mode;
varying float v_light;
varying float v_edge;
void main() {
  vec3 forest = vec3(.53, .67, .54);
  vec3 pale = vec3(.88, .92, .82);
  vec3 color = mix(forest, pale, v_light * .82 + .15);
  if (u_mode > 1.5) {
    vec3 surface = mix(vec3(.29, .40, .30), vec3(.56, .70, .56), v_light);
    gl_FragColor = vec4(surface, .44);
  } else if (u_mode > .5) {
    vec2 point = gl_PointCoord - .5;
    float shape = 1.0 - smoothstep(.18, .5, length(point));
    gl_FragColor = vec4(color, shape * (.35 + .65 * v_light));
  } else {
    gl_FragColor = vec4(color, (.35 + v_light * .62) * (.85 + v_edge * .15));
  }
}
`;

function compile(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram() {
  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function makeGeometry() {
  const segments = 80;
  const rings = 18;
  const lines = [];
  const points = [];
  const triangles = [];
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < rings; j++) {
      const u = i / segments;
      const v = j / rings;
      const nextU = (i + 1) / segments;
      const nextV = (j + 1) / rings;
      triangles.push(u, v, nextU, v, nextU, nextV, u, v, nextU, nextV, u, nextV);
      if (j % 2 === 0) lines.push(u, v, (i + 1) / segments, v);
      if (i % 4 === 0) lines.push(u, v, u, (j + 1) / rings);
      if (i % 8 === 0 && j % 3 === 0) points.push(u, v);
    }
  }
  return {lines: new Float32Array(lines), points: new Float32Array(points), triangles: new Float32Array(triangles)};
}

function start() {
  const program = createProgram();
  if (!program) return;
  const geometry = makeGeometry();
  const location = {
    uv: gl.getAttribLocation(program, 'a_uv'),
    time: gl.getUniformLocation(program, 'u_time'),
    pointer: gl.getUniformLocation(program, 'u_pointer'),
    aspect: gl.getUniformLocation(program, 'u_aspect'),
    points: gl.getUniformLocation(program, 'u_points'),
    mode: gl.getUniformLocation(program, 'u_mode')
  };
  function buffer(data) {
    const result = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, result);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return result;
  }
  const lineBuffer = buffer(geometry.lines);
  const pointBuffer = buffer(geometry.points);
  const surfaceBuffer = buffer(geometry.triangles);
  gl.useProgram(program);
  gl.enableVertexAttribArray(location.uv);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  const pointer = {x: 0, y: 0, targetX: 0, targetY: 0};
  const startTime = performance.now();
  let frame = 0;
  let visible = true;
  let lost = false;
  let lastDraw = 0;

  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 1.6);
    const width = Math.max(1, Math.round(canvas.clientWidth * scale));
    const height = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
  }
  function draw(now) {
    frame = 0;
    if (lost || document.hidden || !visible) return;
    if (!reducedMotion.matches && now - lastDraw < 30) {
      frame = requestAnimationFrame(draw);
      return;
    }
    lastDraw = now;
    pointer.x += (pointer.targetX - pointer.x) * .07;
    pointer.y += (pointer.targetY - pointer.y) * .07;
    resize();
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(location.time, reducedMotion.matches ? 0 : (now - startTime) / 1000);
    gl.uniform2f(location.pointer, pointer.x, pointer.y);
    gl.uniform1f(location.aspect, canvas.width / canvas.height);
    gl.uniform1f(location.points, 1);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1f(location.mode, 2);
    gl.bindBuffer(gl.ARRAY_BUFFER, surfaceBuffer);
    gl.vertexAttribPointer(location.uv, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, geometry.triangles.length / 2);
    gl.disable(gl.DEPTH_TEST);
    gl.uniform1f(location.mode, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.vertexAttribPointer(location.uv, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.LINES, 0, geometry.lines.length / 2);
    gl.uniform1f(location.mode, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
    gl.vertexAttribPointer(location.uv, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, geometry.points.length / 2);
    visual.classList.add('webgl-ready');
    if (!reducedMotion.matches) frame = requestAnimationFrame(draw);
  }
  function schedule() {
    if (!frame && !lost && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  hero.addEventListener('pointermove', event => {
    if (reducedMotion.matches) return;
    const bounds = visual.getBoundingClientRect();
    pointer.targetX = Math.max(-1, Math.min(1, (event.clientX - bounds.left) / bounds.width * 2 - 1));
    pointer.targetY = Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1));
  });
  hero.addEventListener('pointerleave', () => { pointer.targetX = 0; pointer.targetY = 0; });
  new ResizeObserver(schedule).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
  }).observe(visual);
  document.addEventListener('visibilitychange', schedule);
  reducedMotion.addEventListener('change', schedule);
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    cancelAnimationFrame(frame);
    visual.classList.remove('webgl-ready');
  });
  schedule();
}

if (gl) start();
