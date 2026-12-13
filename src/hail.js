import * as T from 'three'
import {stoneCount} from './storm.js'

// A faceted, pale shell with a colder core, stretched along the fall direction.
export function hailField(scene){
  const shape=new T.IcosahedronGeometry(1,0)
  const mat=new T.MeshStandardMaterial({color:0xc4edff,roughness:.37,emissive:0x729abc,emissiveIntensity:.65})
  const ice=new T.InstancedMesh(shape,mat,stoneCount)
  ice.instanceMatrix.setUsage(T.DynamicDrawUsage)
  ice.frustumCulled=false
  ice.name='Hail'
  scene.add(ice)
  const pose=new T.Object3D()
  function update(storm,t){
    ice.count=storm.stones.length
    ice.visible=ice.count>0
    if(!ice.visible)return
    for(let j=0;j<ice.count;j++){
      const b=storm.stones[j],r=b.radius
      pose.position.set(b.x,b.y,b.z)
      pose.scale.set(r,r*(b.bounce?1:1.57),.87*r)
      pose.rotation.set(.1,t*3.5+j,b.bounce?t*8:b.wind/b.fall)
      pose.updateMatrix()
      ice.setMatrixAt(j,pose.matrix)
    }
    ice.instanceMatrix.needsUpdate=true
  }
  return {ice,update}
}
