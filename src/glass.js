import * as T from 'three'

// The HTML buttons handle input and text. Only the strip of finished game
// pixels directly beneath them is copied, refracted and composited on the GPU.
export function createGlass(renderer,bar,reduced){
  const scene=new T.Scene(),camera=new T.Camera()
  const origin=new T.Vector2()
  const uniforms={
    background:{value:null},rect:{value:new T.Vector4()},size:{value:new T.Vector2()},
    selection:{value:0},stretch:{value:0},defense:{value:0}
  }
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,toneMapped:false,blending:T.NoBlending,
    vertexShader:`
      uniform vec4 rect;
      varying vec2 tex;
      void main(){
        tex=uv;
        gl_Position=vec4((rect.xy+uv*rect.zw)*2.-1.,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 tex;
      uniform sampler2D background;
      uniform vec2 size;
      uniform float selection,stretch,defense;
      // Distance to the capsule and its outward normal.
      vec3 capsule(vec2 p,vec2 halfSize){
        p.x-=clamp(p.x,halfSize.y-halfSize.x,halfSize.x-halfSize.y);
        float r=length(p);
        return vec3(p/max(r,.0001),halfSize.y-r);
      }
      vec3 refractScene(vec2 shift,float fringe){
        vec2 uv=tex-shift/size;
        vec2 split=shift*fringe/size;
        return vec3(texture2D(background,uv+split).r,texture2D(background,uv).g,texture2D(background,uv-split).b);
      }
      float glint(vec3 rim){
        float incident=dot(rim.xy,vec2(-.62,.785));
        return .24+.76*pow(abs(incident),3.);
      }
      void main(){
        vec2 p=(tex-.5)*size;
        vec3 wall=capsule(p,size*.5);
        if(wall.z<0.)discard;
        float scale=size.y/62.;
        float d=wall.z/scale;
        float bevel=1.-smoothstep(0.,12.,d);
        vec2 shift=wall.xy*bevel*16.*scale+p*vec2(.025,.088);
        vec3 ice=refractScene(shift,.055*bevel);
        float light=glint(wall);
        vec3 base=mix(ice,vec3(.018,.079,.133),.51-.22*bevel);
        base+=vec3(.58,.86,1.)*(light*bevel*.37+.11*pow(tex.y,3.)+.045*pow(1.-tex.y,5.));
        base+=light*(.93*exp(-1.12*d)+.23*exp(-abs(d-3.3)*1.6));
        float gap=scale*5.;
        float pitch=(size.x-gap*2.)*.25;
        vec2 q=p-vec2((selection-1.5)*pitch,0.);
        vec3 drop=capsule(q,vec2(pitch*(.5+stretch*.095),size.y*.5-gap-stretch*2.));
        float h=drop.z/scale;
        float edge=1.-smoothstep(0.,9.,h);
        float gleam=glint(drop);
        vec3 lens=refractScene(shift*.5+scale*drop.xy*edge*11.,.065*edge);
        vec3 dye=mix(vec3(.35,.94,.88),vec3(1.,.55,.60),defense);
        vec3 fluid=mix(lens,dye,.8-.38*edge);
        fluid+=gleam*edge*.48+vec3(.28,.22,.16)*pow(tex.y,2.);
        fluid+=.6*gleam*exp(-1.25*abs(h))+.08*exp(-abs(h-4.));
        base+=dye*.11*exp(-abs(h)*.2);
        base=mix(base,fluid,smoothstep(-.6,.6,h));
        gl_FragColor=vec4(mix(texture2D(background,tex).rgb,base,smoothstep(0.,.92,wall.z)),1.);
      }`
  })
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),material)
  plane.frustumCulled=false
  scene.add(plane)
  let resize=true,position=0,velocity=0,initial=true
  const modes=Array.from(bar.querySelectorAll('button'),b=>+b.dataset.mode)
  const observer=new ResizeObserver(()=>{resize=true})
  observer.observe(bar)
  observer.observe(bar.parentElement)
  observer.observe(renderer.domElement)
  function measure(){
    const {width:w,height:h}=renderer.domElement
    const bounds=bar.getBoundingClientRect()
    const width=Math.min(w,Math.round(bounds.width*w/innerWidth))
    const height=Math.min(h,Math.round(bounds.height*h/innerHeight))
    if(!width||!height)return
    origin.set(T.MathUtils.clamp(Math.round(bounds.left*w/innerWidth),0,w-width),
               T.MathUtils.clamp(Math.round((innerHeight-bounds.bottom)*h/innerHeight),0,h-height))
    const prev=uniforms.background.value
    if(!prev||width!==prev.image.width||height!==prev.image.height){
      prev?.dispose()
      const texture=new T.FramebufferTexture(width,height)
      texture.magFilter=texture.minFilter=T.LinearFilter
      uniforms.background.value=texture
    }
    uniforms.size.value.set(bounds.width,bounds.height)
    uniforms.rect.value.set(origin.x/w,origin.y/h,width/w,height/h)
    resize=false
  }
  return {
    resize(){resize=true},
    draw(dt,mode){
      if(resize)measure()
      if(resize)return
      const goal=modes.indexOf(mode)
      if(initial||reduced){position=goal;velocity=0;initial=false}
      // Critically damped slide with a slight widening during quick changes.
      const decay=Math.exp(-22*dt),delta=position-goal,v=velocity+22*delta
      position=goal+(delta+v*dt)*decay
      velocity=(velocity-22*v*dt)*decay
      uniforms.selection.value=position
      uniforms.stretch.value=Math.min(1,Math.abs(velocity)/10)
      uniforms.defense.value=mode===5?1:0
      renderer.copyFramebufferToTexture(uniforms.background.value,origin)
      const clear=renderer.autoClear,reset=renderer.info.autoReset
      renderer.autoClear=renderer.info.autoReset=false
      renderer.render(scene,camera)
      renderer.autoClear=clear
      renderer.info.autoReset=reset
    }
  }
}
