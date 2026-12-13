// Shared by the physical roof lights and the two custom terrain shaders.
// Dimensions in metres, slopes relative to the forward axis.
export const roofLight={x:.5,y:1.965,z:-.265,spread:.021,drop:.017,range:168,intensity:72}

// Keep the lenses, hardware lights and terrain projections in sync while
// the folding lamps clear the roof armor and pivot back toward the road.
export function roofPower(mode,armor=0){
  if(mode===5||armor>=.10)return 0
  const t=1-armor/.10
  return t*t*(3-2*t)
}

export const roofBeamGLSL=`
uniform float roofIntensity;
float roofBeam(float lateral,float height,float forwardDistance){
  float d=max(0.,forwardDistance+${roofLight.z});
  float fade=1.-smoothstep(116.,${roofLight.range.toFixed(1)},d);
  float axis=${roofLight.x}+${roofLight.spread}*d;
  vec2 dx=(vec2(lateral,-lateral)-axis)/(.23+.074*d);
  float dy=(height-${roofLight.y}+${roofLight.drop}*d)/(.17+.058*d);
  vec2 pair=exp(-dx*dx-dy*dy);
  return roofIntensity*(pair.x+pair.y)*.56*fade*smoothstep(1.,9.,d);
}
`
