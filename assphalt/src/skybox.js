import * as THREE from 'three';
import { noiseTexture } from './textures.js';

// Project the box at infinity. Removing the view translation keeps the sky
// centred on the camera without ever having to move the mesh.
const vertexShader = /* glsl */ `
  varying vec3 vRay;
  void main() {
    vRay = position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = clip.xyww;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vRay;
  uniform vec3 sky[4], cloud[2], glow, sun;
  uniform float radius;
  uniform bool night;
  uniform sampler2D noiseMap;

  float noise(vec2 p) {
    return texture2D(noiseMap, p / 256.0).r;
  }

  // A few octaves of streaky noise, projected onto a horizontal cloud layer.
  float clouds(vec2 p) {
    float n = 0.0;
    float strength = 0.53;
    for (int i = 0; i < 6; i++) {
      n += strength * noise(p);
      p = mat2(2.03, -0.28, 0.28, 2.03) * p + 37.5;
      strength *= 0.5;
    }
    return n;
  }

  void main() {
    vec3 ray = normalize(vRay);
    float y = max(ray.y, 0.0);
    float dist = length(ray - sun);
    vec3 color = mix(sky[0], sky[1], smoothstep(0.0, 0.17, y));
    color = mix(color, sky[2], smoothstep(0.08, 0.37, y));
    color = mix(color, sky[3], smoothstep(0.26, 0.65, y));
    if (night) {
      vec2 starUv = ray.xy * 185.0;
      float star = noise(floor(starUv) + 0.5);
      float spot = 1.0 - smoothstep(0.01, 0.22, length(fract(starUv) - 0.5));
      color += spot * smoothstep(0.98, 1.0, star) * smoothstep(0.03, 0.3, y);
    }

    vec2 uv = ray.xz * vec2(2.8, 6.0) / (y + 0.075);
    float density = clouds(uv + 5.0);
    float cover = smoothstep(0.55, 0.73, density) * smoothstep(0.01, 0.15, y);
    vec3 bank = mix(cloud[1], cloud[0], smoothstep(0.15, 0.52, y + density - 0.6));
    color = mix(color, bank, cover * 0.77);

    float halo = exp(-dist * 5.5) + 1.4 * exp(-abs(dist - radius) * 29.0);
    color += glow * halo * (night ? 0.19 : 0.93);
    float disk = 1.0 - smoothstep(radius - 0.001, radius + 0.001, dist);
    color = mix(color, night ? vec3(0.83, 0.91, 1.0) : vec3(1.0, 1.0, 0.94), disk);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createSkybox() {
  const uniforms = {
    noiseMap: { value: noiseTexture(256) },
    sky: { value: [] }, cloud: { value: [] },
    sun: { value: new THREE.Vector3() },
    glow: { value: new THREE.Color() },
    radius: { value: 0 }, night: { value: false },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms,
    side: THREE.BackSide, depthWrite: false,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(), material);
  box.frustumCulled = false;
  box.renderOrder = 10;
  box.setLighting = (name, preset) => {
    uniforms.sky.value = preset.sky.map(hex => new THREE.Color(hex));
    uniforms.cloud.value = preset.cloud.map(hex => new THREE.Color(hex));
    uniforms.glow.value.setHex(preset.glow);
    uniforms.sun.value.fromArray(preset.direction).normalize();
    uniforms.radius.value = preset.radius;
    uniforms.night.value = name === 'night';
  };
  return box;
}
