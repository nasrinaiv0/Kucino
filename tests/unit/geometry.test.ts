import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Group,Mesh,MeshBasicMaterial,SphereGeometry,Vector3} from 'three'
import {Figure, inspect, clearModel} from '../../apps/mobile/viewer/figure.ts'
import {contains} from '../../apps/mobile/viewer/space.ts'

test('conservative all-yaw support bounds enclose every real vertex, including off-axis children',()=>{
 const asset=new Group()
 const child=new Mesh(new SphereGeometry(.7,16,20),new MeshBasicMaterial())
 child.position.set(.8,-.12,.5)
 child.scale.set(1,.4,1.5)
 child.rotation.z=.35
 asset.add(child)
 const shape=new Figure(asset)
 let previous=0
 for(let pitch=12;pitch<=86;pitch+=9){
 for(let yaw=0;yaw<=360;yaw+=12){
 const slot={x:75,y:20,w:124,h:92}
 const pose=shape.pose(slot,yaw,pitch,1)
 const box=shape.apply(pose,400,240)
 const actual=new Box3().setFromObject(shape.pivot,true).expandByScalar(-.001)
 assert(box.containsBox(actual),'projection must cover rotating mesh')
 const rect=inspect(box,400,240)
 assert(contains(slot,rect))
 assert(box.containsPoint(actual.getCenter(new Vector3())))
 if(yaw)assert.equal(pose.scale,previous,'no yaw pumping')
 previous=pose.scale
 }
 }
 let disposed=0
 child.geometry.addEventListener('dispose',()=>disposed++)
 child.material.addEventListener('dispose',()=>disposed++)
 clearModel(asset)
 assert.equal(disposed,2)
})
