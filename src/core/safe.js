import * as THREE from 'three';

// One NaN or infinite pixel is enough for the bloom blur to spread it over the whole frame and turn
// the screen black. Every lit material passes through this chunk, so stop bad values at the source.
THREE.ShaderChunk.opaque_fragment = /* glsl */ `
if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = vec3(0.0);
outgoingLight = min(outgoingLight, vec3(400.0));
${THREE.ShaderChunk.opaque_fragment}`;
