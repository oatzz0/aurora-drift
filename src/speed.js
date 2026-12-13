import * as T from 'three'

// Work on the finished scene before the glass and HUD. Sampling the framebuffer
// preserves the existing tone mapping, reflections and transparent exhaust.
export function createSpeedBlur(renderer){
  const scene=new T.Scene(),screen=new T.Camera(),direction=new T.Vector3()
  const uniforms={frame:{value:null},motion:{value:new T.Vector3()},strength:{value:0}}
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,toneMapped:false,blending:T.NoBlending,
    vertexShader:`
      varying vec2 tex;
      void main(){
        tex=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D frame;
      uniform vec3 motion;
      uniform float strength;
      varying vec2 tex;
      void main(){
        vec2 p=tex-.5;
        float edge=smoothstep(.21,.56,length(p*vec2(1.1,.98)));
        if(edge<.002)discard;
        // Camera-space travel projects radially ahead and laterally in side views.
        vec2 flow=p*motion.z-motion.xy;
        vec2 streak=flow*strength*edge;
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        vec3 color=texture2D(frame,tex).rgb*1.6;
        float weight=1.6;
        for(int i=0;i<16;i++){
          float t=(float(i)+jitter)/16.;
          float w=1.-.78*t;
          color+=texture2D(frame,clamp(tex-streak*t,0.,1.)).rgb*w;
          weight+=w;
        }
        gl_FragColor=vec4(color/weight,1.);
      }`
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
  quad.frustumCulled=false
  scene.add(quad)
  return function draw(camera,p){
    if(!p.burst)return
    const fraction=T.MathUtils.clamp(p.speed*3.6/(p.targetHeight?600:360),0,1)
    const power=fraction*T.MathUtils.smoothstep(p.burst,0,.2)
    if(power<.01)return
    const {width,height}=renderer.domElement
    const prev=uniforms.frame.value
    if(!prev||prev.image.width!==width||prev.image.height!==height){
      prev?.dispose()
      const texture=new T.FramebufferTexture(width,height)
      texture.magFilter=texture.minFilter=T.LinearFilter
      uniforms.frame.value=texture
    }
    direction.set(Math.sin(p.course),0,-Math.cos(p.course)).transformDirection(camera.matrixWorldInverse)
    const projection=camera.projectionMatrix.elements
    uniforms.motion.value.set(.5*direction.x*projection[0],.5*direction.y*projection[5],-direction.z)
    uniforms.strength.value=.099*power
    renderer.copyFramebufferToTexture(uniforms.frame.value)
    const clear=renderer.autoClear
    renderer.autoClear=false
    renderer.render(scene,screen)
    renderer.autoClear=clear
  }
}
