(function(){
'use strict';
const compact=matchMedia('(pointer:coarse), (max-width:860px)').matches ||
  (navigator.deviceMemory || 8)<=4
// Axis X. The nose faces -X. Dimensions are relative, not a production drawing.
function spindle(T, scene, finish) {
  const {satin,bright,oxide,carbon,blue,ball}=finish, TAU=Math.PI*2
  function group(parent,name){
    const g=new T.Group();g.name=name;parent.add(g);return g
  }
  const root=group(scene,'cartridge'), shell=group(root,'sleeve'), lid=group(root,'front cap'),
    screws=group(lid,'cap bolts'), tail=group(root,'rear cap'), pulley=group(root,'drive'),
    rotor=group(root,'spindle'), holder=group(rotor,'taper holder'), nut=group(root,'locknut')
  // Profile edges get separate normals. A variable radius cuts wrench flats,
  // axial slots and socket walls into the actual silhouette.
  function mesh(parent,name,positions,normals,colors,indices,mat){
    const g=new T.BufferGeometry()
    for(const [key,arr] of Object.entries({position:positions,normal:normals,color:colors}))
      g.setAttribute(key,new T.Float32BufferAttribute(arr,3))
    g.setIndex(indices)
    const m=new T.Mesh(g,mat); m.name=name; parent.add(m);return m
  }
  const surfaces=new Map()
  function turn(parent,name,mat,profile,n=128,closed=true){
    // Keep all flutes, slots, chamfers and mating edges. Reuse the exact
    // same buffers for repeated profiles without sharing selection state.
    const round=profile.every(p=>typeof p[1]==='number')
    if(compact&&closed&&round&&n>=96)n=Math.max(64,Math.round(n*.625))
    const key=round?JSON.stringify([profile,n,closed]):null
    if(key&&surfaces.has(key)){
      const copy=new T.Mesh(surfaces.get(key),mat)
      copy.name=name;parent.add(copy);return copy
    }
    const p=[],norm=[],c=[],idx=[], v=new T.Vector3()
    const rad=(r,a)=>typeof r==='function'?r(a):r
    for(let j=0;j<profile.length-(closed?0:1);j++){
      const A=profile[j],B=profile[(j+1)%profile.length],dx=B[0]-A[0]
      for(let i=0;i<=n;i++){
        const a=TAU*i/n,u=Math.cos(a),w=Math.sin(a),dr=rad(B[1],a)-rad(A[1],a)
        const k=p.length/3
        for(const [x,r,ao=1] of [A,B]){
          const R=rad(r,a),h=typeof r==='function'?(r(a+.001)-r(a-.001))/(.002*R):0
          p.push(x,R*u,R*w)
          v.set(-dr,dx*(u+h*w),dx*(w-h*u)).normalize()
          norm.push(v.x,v.y,v.z); c.push(ao,ao,ao)
        }
        if(i<n)idx.push(k,k+2,k+1,k+1,k+2,k+3)
      }
    }
    const result=mesh(parent,name,p,norm,c,idx,mat)
    if(key)surfaces.set(key,result.geometry)
    return result
  }
  function band(g,name,m,l,r,o,b,e=.009){
    return turn(g,name,m,[[l,b+e,.6],[l,o-e],[l+e,o],[r-e,o],[r,o-e],[r,b+e,.6],[r-e,b,.38],[l+e,b,.38]])
  }
  function pattern(n,r){return Array.from({length:n},(_,i)=>[r*Math.cos(i*TAU/n),r*Math.sin(i*TAU/n)])}
  // Triangulated annuli with open, chamfered and counterbored bolt holes.
  function flange(g,name,m,l,r,o,b,n,pitch,R,bore,depth){
    const part=group(g,name),holes=pattern(n,pitch),e=.015
    turn(part,'rim',m,[[l,o-e],[l+e,o],[r-e,o],[r,o-e]],160,false)
    turn(part,'seat',m,[[r,b+e,.7],[r-e,b,.53],[l+e,b,.53],[l,b+e,.7]],160,false)
    for(const [y,z] of holes){
      turn(part,'counterbore',m,[[r,bore+.007],[r-.007,bore,.36],[l+depth,bore,.22],[l+depth,R,.3],[l+.009,R,.58],[l,R+.009]],40,false).position.set(0,y,z)
    }
    const tapped=name==='mounting flange'?pattern(8,.952):[]
    for(const [y,z] of tapped){
      turn(part,'blind seat',m,[[l+.22,.0001,.03],[l+.19,.046,.08],[l+.007,.046,.32],[l,.053]],32,false).position.set(0,y,z)
    }
    for(const side of [-1,1]){
      const path=(count,r,y=0,z=0)=>pattern(count,r).map(([u,v])=>new T.Vector2(u+y,v+z))
      const outer=path(160,o-e),cuts=[path(160,b+e),...holes.map(([y,z])=>path(40,side<0?R+.009:bore+.007,y,z))]
      if(side<0)for(const [y,z] of tapped)cuts.push(path(32,.053,y,z))
      const faces=T.ShapeUtils.triangulateShape(outer,cuts),pts=outer.concat(...cuts),pos=[],norm=[],c=[]
      pts.forEach(({x,y},i)=>{pos.push(side<0?l:r,x,y);norm.push(side,0,0);const k=i>=160&&i<320?.68:1;c.push(k,k,k)})
      mesh(part,'face',pos,norm,c,faces.flatMap(f=>side<0?f.reverse():f),m)
    }
    // Counterbores and faces belong to one machined component.
    const positions=[],normals=[],colors=[],indices=[]
    for(const child of part.children){
      const g=child.geometry, offset=positions.length/3
      const {position,normal,color}=g.attributes
      for(let i=0;i<position.count;i++){
        positions.push(position.getX(i),position.getY(i)+child.position.y,position.getZ(i)+child.position.z)
      }
      normals.push(...normal.array);colors.push(...color.array)
      for(const i of g.index.array)indices.push(offset+i)
    }
    part.clear()
    mesh(part,name,positions,normals,colors,indices,m)
  }
  const slot=(r,n,depth,width)=>a=>{
    const f=Math.abs(a*n/TAU-Math.round(a*n/TAU))
    return r-depth*Math.max(0,Math.min(1,(width-f)*32))
  }
  function screw(g,x,y,z,R,length){
    const hex=k=>a=>R*k/Math.cos((a+TAU/12+TAU)%(TAU/6)-TAU/12)
    const bolt=turn(g,'socket screw',oxide,[[0,hex(.54)],[0,R*.90],[.006,R],[R,R],[R,R*.60],...(g===screws?[[.159,.045],[.17,.039],[length-.006,.039],[length,.034]]:[[length,R*.60]]),[length,.001],[R*.73,.001,.07],[R*.73,hex(.48),.1],[.004,hex(.48),.48]],36)
    bolt.position.set(x,y,z);bolt.rotation.x=y*3+z
    return bolt
  }
  flange(shell,'mounting flange',satin,-1.4,-1.10,1.40,.85,10,1.245,.100,.064,.143)
  turn(shell,'ground housing',satin,[[-1.10,.85,.5],[-1.10,1.08,.32],[-1.03,1.08,.88],[-.99,1.08],[-.99,1.064],[-.876,1.064],[-.876,1.08],[-.83,1.08],[-.80,1.05],[-.80,1.005],[-.784,1],[-.65,1],[-.64,.984],[-.612,.984,.65],[-.60,1],[-.305,1],[-.29,.967],[-.29,.915],[1.36,.915],[1.36,.964],[1.383,1],[1.74,1],[1.75,.985],[1.78,.985,.7],[1.79,1],[2.21,1],[2.25,.96],[2.25,.86],[2.24,.85,.4],[1.2,.85,.13],[-.5,.85,.13]],160)
  band(shell,'gasket',carbon,-.639,-.613,.994,.984,.003)
  band(shell,'gasket',carbon,1.752,1.778,.994,.985,.003)
  flange(lid,'retaining plate',bright,-1.68,-1.40,1.085,.708,8,.952,.087,.047,.096)
  pattern(8,.952).forEach(([y,z])=>screw(screws,-1.659,y,z,.075,.42))
  band(lid,'dust shield',oxide,-1.729,-1.68,.838,.698)
  band(lid,'seal lip',carbon,-1.722,-1.45,.698,.69,.003)
  band(tail,'rear cover',oxide,2.25,2.43,.96,.67)
  band(tail,'seal',bright,2.43,2.5,.74,.50)
  band(tail,'rear lip',carbon,2.43,2.50,.50,.382)
  band(pulley,'hub',bright,2.50,3.25,.498,.38)
  const grooves=[[2.56,.498],[2.56,.721],[2.575,.736],[2.638,.736]]
  for(let i=0;i<6;i++){
    const x=2.64+i*.084
    grooves.push([x,.734],[x+.031,.67,.6],[x+.044,.67,.6],[x+.075,.734])
  }
  turn(pulley,'poly-V pulley',oxide,[...grooves,[3.20,.736],[3.215,.721],[3.215,.498]])
  band(pulley,'end washer',satin,3.25,3.32,.47,.093)
  screw(pulley,3.46,0,0,.14,.47).rotation.y=Math.PI
  turn(rotor,'hollow shaft',bright,[[-2.05,.43],[-2.05,.648],[-2.02,.678],[-1.94,.678],[-1.932,.663],[-1.91,.663],[-1.902,.687],[-1.42,.687],[-1.4,.665],[-1.4,.48],[2.25,.48],[2.26,.45],[2.40,.45],[2.41,.38],[3.23,.38],[3.25,.36],[3.25,.09],[2.8,.09,.09],[2.7,.17,.09],[-.65,.17,.07],[-.91,.249,.22],[-2.032,.413,.72]],160)
  for(const sign of [-1,1]){
    const dog=new T.Mesh(new T.RoundedBoxGeometry(.105,.13,.113,2,.008),oxide)
    dog.geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(dog.geometry.attributes.position.count*3).fill(1),3))
    dog.position.set(-2.101,sign*.534,0);dog.name='drive key';rotor.add(dog)
    screw(rotor,-2.178,sign*.534,0,.028,.15)
  }
  turn(nut,'preload nut',oxide,[[2.25,.46],[2.25,slot(.626,6,.06,.078)],[2.26,slot(.64,6,.06,.078)],[2.39,slot(.64,6,.06,.078)],[2.40,slot(.626,6,.06,.078)],[2.4,.46]],192)
  turn(holder,'taper and gripper groove',bright,[[-3.09,.205,.65],[-3.09,.312],[-2.59,.349],[-2.55,.37],[-2.41,.529],[-2.40,.55],[-2.352,.55],[-2.315,.476],[-2.28,.476,.62],[-2.245,slot(.55,2,.105,.065)],[-2.10,slot(.55,2,.105,.065)],[-2.088,slot(.538,2,.10,.065)],[-2.088,.414],[-2.035,.412],[-.97,.257],[-.95,.24],[-.95,.125,.24],[-2.72,.125,.17]],192)
  band(holder,'collar',blue,-3.07,-2.94,.341,.323,.006)
  turn(holder,'collet nut',oxide,[[-3.52,.222],[-3.52,.314],[-3.467,.368],[-3.42,.368],[-3.39,slot(.368,6,.037,.14)],[-3.15,slot(.368,6,.037,.14)],[-3.122,.368],[-3.105,.368],[-3.09,.353],[-3.09,.228],[-3.48,.211,.36]],192)
  band(holder,'nose lip',bright,-3.525,-3.515,.302,.237,.003)
  // Separate spring fingers with through slits at the mouth.
  turn(holder,'split collet',satin,[[-3.534,.121],[-3.534,slot(.201,12,.080,.048)],[-3.526,slot(.209,12,.089,.048)],[-3.20,slot(.209,12,.088,.048)],[-3.16,.209],[-2.88,.154],[-2.88,.118,.1],[-3.525,.118,.46]],384)
  // Recessed drawbar face prevents a see-through spindle bore.
  band(rotor,'drawbar',oxide,-.87,2.6,.148,.002,.001)
  const bearings=[], separators=[]
  const sphere=new T.SphereGeometry(.104,compact?24:36,compact?16:22)
  for(const x of [-1.4,-.94,1.47,1.90]){
    const g=group(root,'angular contact bearing')
    g.position.x=x;bearings.push(g)
    const L=.35,mid=L/2
    // Concave raceways follow the rolling element envelope.
    for(const outer of [false,true]){
      const race=[]
      for(let j=-4;j<=4;j++){
        let a=j*.225
        race.push([mid+.106*Math.sin(a),.665+(outer?1:-1)*.106*Math.cos(a),.52])
      }
      const a=race[0][1],b=outer?.85:.48,e=outer?.011:-.011
      let points=[[0,a+e],[0,b-e],[.012,b],[L-.012,b],[L,b-e],[L,a+e],[L-.011,a],...race.reverse(),[.011,a]]
      turn(g,outer?'outer race':'inner race',bright,outer?points:points.reverse(),96)
    }
    const balls=new T.InstancedMesh(sphere,ball,17)
    pattern(17,.665).forEach(([y,z],i)=>balls.setMatrixAt(i,new T.Matrix4().makeTranslation(mid,y,z)))
    balls.name='rolling elements';g.add(balls)
    band(g,'retainer',oxide,.282,.306,.724,.605,.006)
  }
  for(const [l,r] of [[-1.05,-.94],[-.59,1.47],[1.82,1.90]]){
    const g=group(root,'spacer pair');separators.push(g)
    band(g,'inner spacer',satin,l,r,.577,.48)
    if(r-l>1)turn(g,'relieved spacer',oxide,[[l,.76],[l,.84],[l+.009,.849],[l+.18,.849],[l+.215,.798],[r-.215,.798],[r-.18,.849],[r-.009,.849],[r,.84],[r,.76]])
    else band(g,'outer spacer',satin,l,r,.849,.76)
  }
  // Ground helical flutes with separate land and rake normals.
  const mill=group(holder,'mill'),tip=-4.78,run=1.01,R=.1178
  band(mill,'shank',bright,tip+run,-2.845,R,.0003,.001)
  const p=[],idx=[],color=[]
  function vertex(x,a,r,l){
    p.push(x,r*Math.cos(a),r*Math.sin(a));color.push(l,l,l)
    return p.length/3-1
  }
  const strips=[[[0,1],[.058,1]],[[.058,1],[.245,.93]],
    [[.245,.93],[.40,.80],[.51,.69],[.57,.633],[.63,.60],[.69,.59],[.75,.603],[.81,.637],[.86,.682],[.905,.75],[.95,.848],[1,1]]]
  for(let f=0;f<4;f++)for(const strip of strips){
    const w=strip.length
    for(let j=0;j<=96;j++){
      const q=j/96,k=Math.max(0,(q-.85)/.15),blend=k*k*(3-2*k)
      strip.forEach(([a,r],i)=>{
        const x=tip+q*run+(1-r)*.062*(1-q)**12
        const b=vertex(x,(f+a)*TAU/4+q*5.4,R*(r+(1-r)*blend),.5+.5*r)
        if(i&&j)idx.push(b-w-1,b-w,b-1,b-1,b-w,b)
      })
    }
    for(let i=1;i<w;i++){
      const b=vertex(tip+.012,0,0,.71)
      for(const [a,r] of [strip[i],strip[i-1]])vertex(tip+(1-r)*.062,(f+a)*TAU/4,r*R,1)
      idx.push(b,b+1,b+2)
    }
  }
  mesh(mill,'flutes',p,new Float32Array(p.length),color,idx,finish.carbide).geometry.computeVertexNormals()
  const flat=a=>Math.min(.973,.925/Math.abs(Math.cos(a)))
  turn(shell,'body finish',oxide,[[-.29,.915],[-.29,.967],[-.273,.973],[-.14,.973],[-.076,flat],[1.122,flat],[1.18,.973],[1.355,.973],[1.36,.964],[1.36,.915]],192)
  for(const sign of [-1,1])for(const x of [.12,.947]){
    const g=group(shell,'gallery plug')
    g.position.set(x,sign*.926,0);g.rotation.z=-sign*Math.PI/2
    band(g,'seat',carbon,-.009,0,.089,.068,.003)
    screw(g,-.035,0,0,.068,.078).material=satin
  }
  function thread(parent,base,peak,start,end,pitch,name){
    const pts=[],ids=[],col=[],count=Math.ceil((end-start)/pitch*28)
    for(let j=0;j<=count;j++){
      const x=start+(end-start)*j/count,a=TAU*(x-start)/pitch
      const h=Math.min(1,(x-start)/pitch,(end-x)/pitch)
      for(const [dx,rr] of [[-.44,0],[-.065,1],[.065,1],[.44,0]]){
        const r=base+(peak-base)*rr*h
        pts.push(x+dx*pitch,r*Math.cos(a),r*Math.sin(a));col.push(1,1,1)
      }
      if(j)for(let i=0;i<3;i++){
        const b=(j-1)*4+i;ids.push(b,b+4,b+1,b+1,b+4,b+5)
      }
    }
    const obj=mesh(parent,name,pts,new Float32Array(pts.length),col,ids,satin)
    obj.geometry.computeVertexNormals()
    return obj
  }
  const crest=thread(screws.children[0],.0389,.0447,.18,.407,.014,'thread')
  for(const bolt of screws.children.slice(1))bolt.add(crest.clone())
  thread(rotor,.45,.458,2.27,2.389,.016,'shaft thread')
  band(shell,'seal collar',blue,-.99,-.876,1.084,1.064,.005)
  band(lid,'labyrinth',bright,-1.753,-1.729,.814,.796,.004)
  band(lid,'labyrinth',bright,-1.753,-1.729,.756,.740,.004)
  const bridge=new T.RoundedBoxGeometry(.167,.062,.029,compact?1:2,.006)
  for(const g of bearings){
    const links=new T.InstancedMesh(bridge,finish.cage,17)
    links.name='cage bridges'
    for(let i=0;i<17;i++){
      const a=(i+.5)*TAU/17
      links.setMatrixAt(i,new T.Matrix4().makeRotationX(a).setPosition(.202,.665*Math.cos(a),.665*Math.sin(a)))
    }
    g.add(links)
  }
// Dial indicator on the cylindrical portion of the tool shank.
  const gauge=group(root,'indicator'),dial=group(gauge,'dial')
  dial.rotation.y=-1.055
  band(dial,'case',satin,-.13,.15,.616,.001)
  band(dial,'knurled bezel',oxide,-.173,-.101,.645,.548)
  turn(dial,'grip',oxide,[[-.16,.644],[-.16,slot(.654,80,.009,.24)],[-.109,slot(.654,80,.009,.24)],[-.109,.644]],640)
  band(dial,'polished rim',bright,-.177,-.14,.592,.561,.006)
  const face=document.createElement('canvas');face.width=face.height=768
  const ctx=face.getContext('2d')
  ctx.fillStyle='#f5f4ef';ctx.fillRect(0,0,768,768)
  ctx.translate(384,384);ctx.fillStyle='#111a24';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='600 58px Arial'
  for(let i=0;i<100;i++){
    const a=i*TAU/100,major=i%10===0
    ctx.save();ctx.rotate(a)
    const w=major?7:4
    ctx.fillRect(-w/2,-350,w,major?46:i%5===0?39:25)
    ctx.restore()
    if(major)ctx.fillText(String(i),259*Math.sin(a),-259*Math.cos(a))
  }
  ctx.font='32px Arial';ctx.fillText('0,01 мм',0,131)
  const map=new T.CanvasTexture(face);map.colorSpace=T.SRGBColorSpace
  const disc=new T.Mesh(new T.CircleGeometry(.566,128),new T.MeshBasicMaterial({map,toneMapped:false}))
  disc.rotation.y=-Math.PI/2;disc.position.x=-.139;dial.add(disc)
  const needle=group(dial,'needle')
  turn(needle,'pointer',blue,[[-.175,.002],[-.167,.027],[.073,.016],[.498,.002]],24).rotation.z=Math.PI/2
  needle.position.x=-.156
  band(dial,'pin',oxide,-.19,-.14,.049,.001,.005)
  const stem=group(gauge,'stem')
  stem.rotation.z=Math.PI/2
  band(stem,'probe',bright,-1.284,-.885,.035,.0001,.002)
  band(stem,'tip',oxide,-1.304,-1.241,.052,.0001,.003)
  const point=new T.Mesh(new T.SphereGeometry(.041,32,20),ball)
  stem.add(point);point.position.x=-1.3212
  band(stem,'sleeve',satin,-1.049,-.605,.099,.035,.005)
  band(stem,'cap',oxide,.604,.721,.078,.0001,.006)
  band(stem,'cover',satin,.72,.781,.091,.0001,.004)
  // The support continues out of shot behind the indicator.
  band(dial,'lug',oxide,.148,.34,.18,.0001,.008)
  const support=group(dial,'support')
  support.position.x=.29;support.rotation.y=Math.PI/2
  band(support,'arm',satin,.07,5.5,.061,.0001,.005)

  return {root,gauge,needle,mill,rotor,holder,lid,screws,shell,tail,pulley,bearings,separators,nut}
}

function studio(T,renderer,scene){
  // Linear HDR panoramic light tent. Long strips, negative fill, neutral floor.
  const W=compact?256:512,H=W/2,data=new Uint16Array(W*H*4)
  const strip=(x,c,w,s=.3)=>1/(1+Math.exp((Math.abs(x-c)/w-1)*3/s))
  for(let j=0,k=0;j<H;j++)for(let i=0;i<W;i++){
    const az=(i/W-.5)*Math.PI*2,el=(j/H-.5)*Math.PI
    const y=Math.sin(el),x=Math.cos(az)*Math.cos(el),z=Math.sin(az)*Math.cos(el)
    let l=.017+.19*Math.max(0,y)+.34*Math.pow(Math.max(0,-y),2)
    l+=3.6*strip(y,.65,.20)*strip(z,.45,.44)
    l+=4.8*strip(y,.32,.085)*strip(z,-.56,.38)
    l+=1.85*strip(y,-.48,.075)*strip(z,.35,.72)
    l+=1.6*strip(x,-.80,.16)*strip(z,-.1,.38)*strip(y,.05,.82)
    l+=2.6*strip(x,.78,.14)*strip(z,.01,.16)
    l+=.94*strip(z,.86,.13)*strip(y,.15,.28)
    l+=3.2*strip(y,-.19,.021)*strip(z,-.55,.55)
    l+=2.12*strip(y,.86,.037)*strip(z,-.1,.5)
    const tint=.082*z+.047*y
    for(let value of [l*(1-tint),l,l*(1+tint),1])data[k++]=T.DataUtils.toHalfFloat(value)
  }
  const hdr=new T.DataTexture(data,W,H,T.RGBAFormat,T.HalfFloatType)
  hdr.mapping=T.EquirectangularReflectionMapping;hdr.needsUpdate=true
  const pm=new T.PMREMGenerator(renderer)
  const env=pm.fromEquirectangular(hdr);scene.environment=env.texture
  pm.dispose();hdr.dispose()
  const key=new T.DirectionalLight(0xfff7ed,1.45);key.position.set(-4,6,4);if(!scene.children.some(c=>c.isLight))scene.add(key)
  // Object-space tool marks, circular on axial faces. Footprint filtering
  // progressively removes the fine frequencies as the camera retreats.
  function metal(color,roughness,metalness=1,grain=1){
    const m=new T.MeshPhysicalMaterial({anisotropy:.32*grain,color,roughness,metalness,vertexColors:true})
    m.onBeforeCompile=s=>{
      s.uniforms.cutAmount={value:grain}
      s.vertexShader='varying vec3 latheP; varying float faceX; varying vec3 anisDir;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlatheP=position;anisDir=normalMatrix*vec3(0.,-position.z,position.y);faceX=abs(normal.x);')
      s.fragmentShader=`
        uniform float cutAmount;
        varying vec3 latheP;
        varying float faceX; varying vec3 anisDir;
        float hashCut(float x){
          vec3 p=fract(vec3(x)*vec3(.1031,.1030,.0973));
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z)-.5;
        }
        float cut(float x){
          return mix(hashCut(floor(x)),hashCut(floor(x)+1.),smoothstep(0.,1.,fract(x)))*
            (1.-smoothstep(.55,2.,fwidth(x)));
        }
      `+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float u=faceX>.75?length(latheP.yz):latheP.x;
        float grain=cutAmount*(cut(u*440.)*.135+cut(u*185.)*.064+cut(u*62.)*.022);
        roughnessFactor+=grain;
        diffuseColor.rgb*=1.+grain*1.4;
      `)
      s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>',`
        #ifdef USE_ANISOTROPY
          vec3 tangentDir=cross(normal,anisDir);
          if(dot(tangentDir,tangentDir)<1.e-9)tangentDir=cross(normal,vec3(.3,.7,.45));
          tangentDir=normalize(tangentDir);
          tbn=mat3(tangentDir,cross(normal,tangentDir),normal);
        #endif
        #include <lights_physical_fragment>
      `)
    }
    return m
  }
  return {carbide:metal(0x90959a,.195,1,.18),cage:new T.MeshStandardMaterial({color:0x696765,metalness:.9,roughness:.32}),satin:metal(0xb9bec4,.297,.985),bright:metal(0xcdd2d7,.194,1,.65),
    oxide:metal(0x4c545f,.263,.94,.7),carbon:metal(0x17191b,.5,.35,0),
    blue:metal(0x275db2,.27,.84,.35),ball:new T.MeshStandardMaterial({color:0xb9bfc7,metalness:1,roughness:.14})}
}

// Half-resolution, view-space contact occlusion. A fixed spiral avoids temporal
// noise. Radius in object units keeps the crevices consistent during a dolly.
function contacts(T,r,s,c,materials){
  const depth=new T.WebGLRenderTarget(1,1)
  depth.depthTexture=new T.DepthTexture(1,1)
  const ao=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const zOnly=new T.MeshDepthMaterial({colorWrite:false})
  const screen=new T.Vector2(),pixel=new T.Vector2()
  const uniforms={zmap:{value:depth.depthTexture},inv:{value:c.projectionMatrixInverse},
    px:{value:pixel},lens:{value:new T.Vector2()}}
  const pass=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
    uniform sampler2D zmap;
    uniform vec2 px,lens;
    uniform mat4 inv;
    vec3 point(vec2 uv){
      vec4 q=inv*vec4(uv*2.-1.,textureLod(zmap,uv,0.).x*2.-1.,1.);
      return q.xyz/q.w;
    }
    void main(){
      vec2 uv=gl_FragCoord.xy*px;
      vec3 p=point(uv);
      if(p.z< -125.){gl_FragColor=vec4(1.);return;}
      vec2 ex=vec2(px.x,0.),ey=vec2(0.,px.y);
      vec3 l=p-point(uv-ex),r=point(uv+ex)-p,b=p-point(uv-ey),t=point(uv+ey)-p;
      vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
      float sum=0.;
      vec2 axis=vec2(1.,0.);
      for(int i=0;i<32;i++){
        axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
        float a=(float(i)+1.)/32.;
        vec2 sampleUv=uv+px*floor(.5+axis*(1.5+.38*a*a*lens/(-p.z*px)));
        vec3 d=point(sampleUv)-p;
        float dist=max(length(d),.00001);
        sum+=max(0.,dot(n,d)/dist-.055)*(1.-smoothstep(.12,1.,dist));
      }
      gl_FragColor=vec4(vec3(exp(-.184*sum)),1.);
    }`})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),pass),view=new T.Camera()
  quad.frustumCulled=false
  for(const mat of Object.values(materials)){
    const before=mat.onBeforeCompile
    mat.customProgramCacheKey=()=>mat.vertexColors?'turned':'smooth'
    mat.onBeforeCompile=shader=>{
      before.call(mat,shader)
      shader.uniforms.contactMap={value:ao.texture}
      shader.uniforms.res={value:screen}
      shader.fragmentShader='uniform sampler2D contactMap; uniform vec2 res;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 uvAO=gl_FragCoord.xy/res;
        vec2 offAO=1.28/res;
        float contact=texture2D(contactMap,uvAO).r*.36;
        contact+=.16*(texture2D(contactMap,uvAO+offAO).r+texture2D(contactMap,uvAO-offAO).r+
          texture2D(contactMap,uvAO+vec2(offAO.x,-offAO.y)).r+texture2D(contactMap,uvAO+vec2(-offAO.x,offAO.y)).r);
        outgoingLight*=contact;
        #include <opaque_fragment>
      `)
    }
  }
  return ()=>{
    r.getDrawingBufferSize(screen)
    const scale=compact?.36:.5
    const w=Math.ceil(screen.x*scale),h=Math.ceil(screen.y*scale)
    depth.setSize(w,h);ao.setSize(w,h)
    pixel.set(1/w,1/h)
    uniforms.lens.value.set(.5*c.projectionMatrix.elements[0],.5*c.projectionMatrix.elements[5])
    s.overrideMaterial=zOnly;r.setRenderTarget(depth);r.render(s,c);s.overrideMaterial=null
    r.setRenderTarget(ao);r.render(quad,view)
    r.setRenderTarget(null);r.render(s,c)
  }
}

// A logical part may use several meshes and share its steel with other parts.
// Clone materials only for selected meshes, retaining the PBR shader hooks.
function selection(T,m,canvas,camera,stage,render,jump,progress){
  const labels={
    gauge:['Часовой индикатор','Показывает перемещение наконечника при повороте вала.',6],
    mill:['Концевая фреза','Режущие кромки снимают металл, канавки выводят стружку.',1],
    chuck:['Зажимная гайка','При затяжке вдавливает цангу в коническое гнездо.',1],
    collet:['Цанга','Разрезная втулка равномерно обжимает хвостовик фрезы.'],
    taper:['Коническая оправка','Центрирует инструмент в конусе шпинделя.',2],
    key:['Ведущая шпонка','Входит в паз оправки и передаёт крутящий момент.'],
    shaft:['Шпиндельный вал','Вращается в подшипниках и несёт инструментальную оправку.',3],
    draw:['Тяга','Удерживает оправку в посадочном конусе вала.'],
    case:['Корпус шпинделя','В его расточках установлены наружные кольца подшипников.',0],
    flange:['Монтажный фланец','Через отверстия фланца узел крепится к станку.',0],
    plug:['Пробка канала','Закрывает технологическое отверстие в корпусе.'],
    lid:['Передняя крышка','Удерживает переднюю опору в корпусе.',0],
    seal:['Уплотнение','Защищает полость подшипника от загрязнений.'],
    shield:['Лабиринтное кольцо','Удлиняет путь пыли и капель к переднему подшипнику.'],
    bolt:['Винт с внутренним шестигранником','Стягивает сопряжённые детали.'],
    tail:['Задняя крышка','Закрывает корпус со стороны привода.'],
    pulley:['Приводной шкив','Передаёт вращение от поликлинового ремня валу.',0],
    washer:['Торцевая шайба','Прижимает ступицу шкива к уступу вала.'],
    nut:['Стопорная гайка','Фиксирует пакет внутренних колец на валу.'],
    inner:['Внутреннее кольцо','Сидит на шейке вала и вращается вместе с ним.',4],
    outer:['Наружное кольцо','Передаёт нагрузку от шариков корпусу.',4],
    balls:['Шарики подшипника','Катятся по дорожкам внутреннего и наружного колец.',4],
    cage:['Сепаратор','Распределяет шарики по окружности и разделяет их.',4],
    spacer:['Дистанционное кольцо','Задаёт расстояние между соседними подшипниками.'],
    sleeve:['Распорная втулка','Разделяет переднюю и заднюю пары подшипников.',5]
  }
  const select=stage.querySelector('select'),result=stage.querySelector('.picked'),
    close=result.querySelector('button'),bar=stage.querySelector('.chapters')
  const ray=new T.Raycaster(),uv=new T.Vector2(),lookup=new Map(),parts={},clones=new Map()
  function assign(key,...nodes){
    const part={key,meshes:[]}
    parts[key]??=part
    for(const n of nodes)n.traverse(o=>{if(o.isMesh)lookup.set(o,part)})
  }
  const named=(g,...names)=>g.children.filter(o=>names.includes(o.name))
  assign('gauge',m.gauge)
  assign('case',m.shell)
  assign('flange',...named(m.shell,'mounting flange'))
  for(const p of named(m.shell,'gallery plug'))assign('plug',p)
  assign('shaft',m.rotor)
  assign('draw',...named(m.rotor,'drawbar'))
  for(const p of named(m.rotor,'drive key'))assign('key',p)
  assign('taper',m.holder)
  assign('mill',m.mill)
  assign('chuck',...named(m.holder,'nose lip','collet nut'))
  assign('collet',...named(m.holder,'split collet'))
  assign('lid',m.lid)
  assign('shield',...named(m.lid,'labyrinth','dust shield'))
  assign('tail',m.tail)
  assign('pulley',m.pulley)
  assign('washer',...named(m.pulley,'end washer'))
  assign('nut',m.nut)
  for(const g of [m.shell,m.lid,m.tail])for(const p of named(g,'gasket','seal lip','rear lip','seal collar','seal'))assign('seal',p)
  for(const g of [m.rotor,m.screws,m.pulley])for(const p of named(g,'socket screw'))assign('bolt',p)
  for(const g of m.bearings){
    assign('inner',...named(g,'inner race'))
    assign('outer',...named(g,'outer race'))
    assign('balls',...named(g,'rolling elements'))
    assign('cage',...named(g,'retainer','cage bridges'))
  }
  m.separators.forEach((g,i)=>g.children.slice().reverse().forEach(o=>assign(i===1?'sleeve':'spacer',o)))
  for(const [mesh,part] of lookup)part.meshes.push(mesh)
  for(const [key,[name,,step]] of Object.entries(labels)){
    if(step!==undefined)select.add(new Option(name,key))
  }
  let picked,at,pointer=null
  function choose(part,redraw=true){
    if(picked)for(const o of picked.meshes)o.material=o.baseMaterial
    picked=part;at=progress()
    if(part){
      for(const o of part.meshes){
        const base=o.baseMaterial=o.material
        if(!clones.has(base)){
          const lit=base.clone()
          lit.onBeforeCompile=base.onBeforeCompile
          lit.customProgramCacheKey=base.customProgramCacheKey
          lit.color.setHex(0x3476ec);lit.metalness=.73;lit.emissive?.setHex(0x092b70);if(base.isMeshBasicMaterial)lit.color.setHex(0xc7dbff)
          clones.set(base,lit)
        }
        o.material=clones.get(base)
      }
    }
    bar.hidden=!!part;result.hidden=!part
    result.querySelector('b').textContent=part?labels[part.key][0]:''
    result.querySelector('span').textContent=part?labels[part.key][1]:''
    select.value=part&&labels[part.key][2]!==undefined?part.key:''
    if(redraw)render()
  }
  function hit(e){
    const r=canvas.getBoundingClientRect()
    uv.set(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height)
    ray.setFromCamera(uv,camera)
    return lookup.get(ray.intersectObjects(m.root.children.filter(g=>g.visible),true)[0]?.object)
  }
  const hover=document.createElement('span')
  hover.className='part-name';hover.hidden=true;hover.setAttribute('aria-hidden','true')
  stage.firstElementChild.append(hover)
  let hoverId=0
  function dismiss(){cancelAnimationFrame(hoverId);hoverId=0;hover.hidden=true}
  canvas.addEventListener('pointerleave',dismiss)
  canvas.addEventListener('pointerdown',dismiss)
  canvas.addEventListener('pointermove',e=>{
    if(pointer&&Math.hypot(e.clientX-pointer.clientX,e.clientY-pointer.clientY)>8)pointer=null
    if(e.pointerType==='mouse'&&!hoverId)hoverId=requestAnimationFrame(()=>{
      hoverId=0
      const part=hit(e)
      canvas.style.cursor=part?'pointer':''
      hover.hidden=!part||part===picked
      if(!hover.hidden){
        hover.textContent=labels[part.key][0]
        const r=stage.firstElementChild.getBoundingClientRect()
        const left=Math.min(e.clientX-r.left+16,r.width-hover.offsetWidth-8)
        hover.style.transform='translate('+Math.max(8,left)+'px,'+(e.clientY-r.top+16)+'px)'
      }
    })
  })
  canvas.addEventListener('pointerdown',e=>pointer=e.isPrimary&&e.button===0?e:null)
  canvas.addEventListener('pointercancel',()=>pointer=null)
  canvas.addEventListener('pointerup',e=>{
    if(e.pointerId!==pointer?.pointerId)return
    pointer=null
    const part=hit(e)
    choose(part===picked?null:part)
  })
  select.addEventListener('change',()=>{
    const key=select.value
    if(!key){choose(null);return}
    jump(labels[key][2],true)
    choose(parts[key])
    if(!select.getClientRects().length)close.focus({preventScroll:true})
  })
  function clear(){
    const focused=close===document.activeElement
    choose(null)
    if(focused)select.focus({preventScroll:true})
  }
  close.onclick=clear
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&picked)clear()})
  return (t,force=false)=>{if(!hover.hidden)dismiss();if(picked&&(force||Math.abs(t-at)>.05))choose(null,false)}
}

// Keyframes: progress, roll, yaw, vertical field (scene units), FOV,
// axial focus and screen offsets. The portrait composition reserves space below.
const wide=[
 [0,16,39,4.65,27,-.65,.045,-.058],
 [.08,34,72,3.67,28,-2.95,-.09,-.02],
 [.166,54,22,1.97,26,-4.03,-.18,.015],
 [.255,27,43,3.6,25,-3.3,-.06,-.02],
 [.333,12,19,4.75,23,-2.73,.035,-.16],
 [.41,3,6,6.7,27,-1.88,0,-.12],
 [.49,14,-24,3.89,23,-4.17,.03,-.14],
 [.558,5,15,5,27,-1.94,.11,0],
 [.632,-21,63,2.184,23,-1.145,.18,.025],
 [.703,-3,25,6.64,21,.36,.08,-.09],
 [.78,11,11,9.96,20,1.15,.018,-.14],
 [.876,15,79,4.54,25,-1.91,-.12,.018],
 [.972,24,151,4.21,22,-3.11,-.201,-.147],
 [1,24,153,4.21,22,-3.11,-.201,-.147]
]
const tall=[
 [0,49,43,7.43,25,-.76,.045,-.063],
 [.08,68,72,4.77,27,-2.9,0,0],
 [.166,54,15,1.78,26,-4.13,0,0],
 [.255,41,53,3.88,28,-3,0,0],
 [.333,48,21,7.55,21,-3.61,0,-.03],
 [.41,38,9,7,27,-1.85,0,0],
 [.49,51,-24,6,22,-4.35,0,0],
 [.558,17,14,5.1,25,-1.92,0,.015],
 [.632,23,59,2.4,21,-1.145,0,0],
 [.703,43,24,8,24,.36,0,0],
 [.78,58,14,17.7,19,.81,0,0],
 [.876,48,89,5.37,23,-2,0,0],
 [.972,39,148,5.16,25,-3.22,-.032,-.12],
 [1,39,150,5.16,25,-3.22,-.032,-.12]
]
// Non-uniform cubic Hermite interpolation with monotone tangents.
// Extrema stay bounded while velocity is continuous across each knot.
function track(keys,t){
  let i=0
  while(i<keys.length-2 && t>keys[i+1][0])i++
  const a=keys[i],b=keys[i+1],dt=b[0]-a[0],u=(t-a[0])/dt
  function tangent(i,k){
    if(i===0||i===keys.length-1)return 0
    const slope=n=>(keys[n+1][k]-keys[n][k])/(keys[n+1][0]-keys[n][0])
    const x=slope(i-1),y=slope(i)
    return x*y>0?2*x*y/(x+y):0
  }
  return a.map((v,k)=>v+(b[k]-v)*u*u*(3-2*u)+dt*u*(1-u)*((1-u)*tangent(i,k)-u*tangent(i+1,k)))
}

async function start(){
  const stage=document.querySelector('.film')
  if(!stage)return
  const find=s=>stage.querySelector(s),box=find('.film-image'),motion=matchMedia('(prefers-reduced-motion: reduce)')
  const title=find('h1'),hint=find('.hint'),shadow=find('.film-shadow'),nav=find('.chapters')
  const chapters=[...stage.querySelectorAll('.chapter')],stops=[0,.166,.333,.49,.632,.78,.972]
  const canvas=document.createElement('canvas')
  canvas.setAttribute('aria-label','Интерактивный шпиндель. Для выбора с клавиатуры используйте список деталей.')
  const context=!navigator.connection?.saveData && canvas.getContext('webgl2',
    {alpha:true,antialias:true,powerPreference:compact?'default':'high-performance',stencil:false})
  let T,renderer,scene,camera,materials,m,render
  if(context){
    stage.classList.toggle('live',!motion.matches)
    try{
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script')
        script.src='spindle/three.js?v=2'
        script.onload=resolve;script.onerror=reject;document.head.append(script)
      })
      // Let the poster and navigation paint before CPU-intensive setup.
      const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
      await paint()
      T=window.SpindleThree
      renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true})
      renderer.toneMapping=T.ACESFilmicToneMapping
      renderer.toneMappingExposure=.92
      scene=new T.Scene();camera=new T.PerspectiveCamera(28,1,.045,140)
      materials=studio(T,renderer,scene)
      await paint()
      m=spindle(T,scene,materials)
      render=contacts(T,renderer,scene,camera,materials)
      await paint()
    }catch{
      renderer?.dispose()
    }
  }
  if(!render){
    stage.classList.remove('live')
    stage.classList.add('stills')
    const prev=find('.prev'),next=find('.next')
    let current=0
    const b=chapters.map((el,i)=>{
      const button=document.createElement('button')
      button.textContent=el.dataset.title;button.type='button'
      button.onclick=()=>show(i)
      nav.insertBefore(button,next)
      return button
    })
    function show(i){
      if(!chapters[i])return
      current=i
      stage.style.setProperty('--progress',i/(b.length-1))
      find('source').srcset='spindle/portrait'+(i||'')+'.webp?v=2'
      find('img').src='spindle/landscape'+(i||'')+'.webp?v=2'
      find('img').alt='Шпиндель станка с ЧПУ. '+chapters[i].dataset.title
      title.hidden=shadow.hidden=i!==0
      b.forEach((button,k)=>k===i?button.setAttribute('aria-current','step'):button.removeAttribute('aria-current'))
      chapters.forEach((el,k)=>{el.inert=k!==i;fade(el,k===i?1:0)})
      prev.disabled=i===0;next.disabled=i===b.length-1
    }
    prev.onclick=()=>show(current-1);next.onclick=()=>show(current+1)
    find('.begin').onclick=()=>show(1)
    show(0)
    return
  }
  const inside=[...m.bearings,...m.separators,m.nut]
  const threads=m.screws.children.map(s=>s.children[0])
  let quality=1,slow=0,fast=0
  const clamp=x=>Math.max(0,Math.min(1,x)),rad=Math.PI/180
  const focus=new T.Vector3()
  let width,height,aspect,portrait,length,t=0,desired=0,id=0,last=0,speed=0,active=false,index=-1
  const prev=find('.prev'),next=find('.next')
  const buttons=chapters.map((el,i)=>{
    const b=document.createElement('button')
    b.type='button';b.textContent=el.dataset.title
    b.onclick=()=>jump(i);nav.insertBefore(b,next)
    return b
  })
  prev.onclick=()=>jump(index-1);next.onclick=()=>jump(index+1)
  find('.begin').onclick=()=>jump(1)
  const checkSelection=selection(T,m,canvas,camera,stage,render,jump,()=>t)
  function jump(i,immediate=false){
    if(stops[i]===undefined)return
    if(motion.matches){draw(t=stops[i]);return}
    const top=scrollY+stage.getBoundingClientRect().top+stops[i]*length
    scrollTo({top,behavior:immediate?'instant':'smooth'})
    if(immediate)update(true)
  }
  function fade(el,a,dy=0){
    el.style.opacity=a
    el.style.visibility=a<.001?'hidden':'visible'
    el.style.transform='translate3d(0,'+dy+'px,0)'
  }
  function draw(progress){
    checkSelection(progress)
    let j=0
    while(j<stops.length-2&&progress>stops[j+1])j++
    const u=clamp((progress-stops[j])/(stops[j+1]-stops[j]))
    const current=u>.5?j+1:j
    // Ease around each composition without stopping the travel of reflections.
    const ease=u-.139*Math.sin(2*Math.PI*u)
    const t=progress>stops.at(-1)?progress:stops[j]+ease*(stops[j+1]-stops[j])
    function sweep(a,b){const z=clamp((t-a)/(b-a));return z*z*z*(10+z*(-15+6*z))}
    function windowed(a,b,c,d){return sweep(a,b)*(1-sweep(c,d))}
    let [,roll,yaw,span,fov,axial,x,y]=track(portrait?tall:wide,t)
    if(portrait)span*=Math.max(1,.83/aspect)
    else span*=Math.max(1,(1.85+.12*windowed(.7,.755,.808,.86))/aspect)
    if(!portrait&&width<=700&&height<=410)x-=.09*(1-sweep(.03,.10))
    const pull=windowed(.22,.324,.843,.902)
    const loosen=windowed(.347,.418,.825,.869)
    const out=windowed(.374,.49,.708,.763)
    const release=windowed(.386,.487,.795,.857)
    const back=windowed(.363,.486,.8,.864)
    const spread=windowed(.409,.51,.793,.836)
    const lift=4.35*windowed(.535,.60,.654,.708)
    for(const part of inside)part.visible=t>.345&&t<.88
    for(const thread of threads)thread.visible=t>.345&&t<.88
    m.holder.position.x=-1.97*pull-1.12*release
    m.holder.rotation.x=-.53*windowed(.306,.46,.811,.85)
    m.rotor.position.x=-5.14*out
    m.lid.position.x=m.rotor.position.x-1.22*release
    m.screws.position.x=-.48*loosen
    m.screws.children.forEach(s=>s.rotation.x=s.position.y*3+s.position.z+21*loosen)
    m.shell.position.x=6.18*back
    m.tail.position.x=6.18*back+.29*loosen
    m.pulley.position.x=6.18*back+.68*loosen
    m.nut.position.x=2.29*spread
    m.nut.rotation.x=14*spread
    m.bearings.forEach((g,i)=>{
      g.position.x=[-1.40,-.94,1.47,1.90][i]+[.08,.65,1.54,2.06][i]*spread
      g.rotation.x=progress*(4+i*.6)
    })
    m.separators.forEach((g,i)=>g.position.x=[.37,1.04,1.80][i]*spread)
    m.rotor.rotation.x=.37+progress*15
    m.pulley.rotation.x=m.rotor.rotation.x
    const spin=1.07+progress*2.4
    m.root.rotation.set(spin,yaw*rad,roll*rad,'ZYX')
    // Once the shaft clears the bearing, lift normal to the common axis.
    const front=m.bearings[0]
    front.position.y=lift*Math.cos(spin);front.position.z=-lift*Math.sin(spin)
    const reach=1.48+6.8*(1-sweep(.903,.955))
    m.gauge.position.set(-3.662,reach*Math.cos(spin),-reach*Math.sin(spin))
    m.gauge.rotation.x=-spin
    m.gauge.visible=t>.898
    const measure=Math.max(0,progress-.937)*100
    m.rotor.rotation.x+=measure;m.pulley.rotation.x+=measure
    m.needle.rotation.x=.16*(1-Math.cos(measure))
    const orbit=-.38*Math.sin(progress*6.28)+.23*t
    m.root.rotateOnWorldAxis(camera.up,orbit)
    focus.set(axial,front.position.y,front.position.z).applyQuaternion(m.root.quaternion)
          const distance=span/(2*Math.tan(fov*rad/2))
      camera.position.set(Math.sin(orbit)*distance,0,Math.cos(orbit)*distance).add(focus)
      camera.lookAt(focus)
      camera.aspect=aspect; camera.fov=fov; camera.updateProjectionMatrix()
      camera.projectionMatrix.elements[8]=-2*x
      camera.projectionMatrix.elements[9]=-2*y
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()

    const d=Math.min(u,1-u)
    const a=clamp(((portrait?.495:current===1?.344:current===0?.464:.42)-d)/(portrait?.105:.12))
    const alpha=a*a*(3-2*a)
    if(current!==index){
      index=current
      buttons.forEach((b,i)=>i===index?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'))
      chapters.forEach((el,i)=>{el.inert=i!==index;if(el.inert)fade(el,0)})
      prev.disabled=index===0;next.disabled=index===stops.length-1
    }
    fade(chapters[index],alpha,(u>.5?1:-1)*(1-alpha)*(portrait?12:24))
    const opening=1-sweep(.008,.044)
    fade(title,opening,-(1-opening)*height*.12)
    fade(hint,opening)
    shadow.style.opacity=.3*opening
    shadow.style.left=portrait||index===0?'32%':'13%'
    nav.parentElement.style.setProperty('--progress',Math.min(1,progress/stops.at(-1)))
    render()
  }
    function tick(now){
      id=0
      if(last&&now-last<140){
        const ms=now-last
        slow=ms>25?slow+1:Math.max(0,slow-1)
        fast=ms<19?fast+1:0
        // Hysteresis avoids repeated allocations on irregular touch input.
        if(slow>=12&&quality>.7 || fast>=120&&quality<1){
          quality=slow>=12?Math.max(.7,quality-.15):Math.min(1,quality+.15)
          fast=slow=0;bufferSize()
        }
      }
      const dt=last?Math.min(.05,(now-last)/1000):1/60
      last=now
      // Critically damped response with a bounded lead on large wheel jumps.
      const goal=t+Math.min(.13,Math.max(-.13,desired-t))
      const omega=25, dec=Math.exp(-omega*dt), v=speed+omega*(t-goal)
      t=clamp(goal+(t-goal+v*dt)*dec)
      speed=(speed-omega*v*dt)*dec
      if(Math.abs(t-desired)<.00004 && Math.abs(speed)<.002){t=desired;speed=0}
      draw(t)
      if(t!==desired||speed)id=requestAnimationFrame(tick)
      else last=0
    }

  function update(snap=false){
    if(!active||motion.matches||document.hidden)return
    if(!snap&&box.clientWidth!==width)return
    const top=-stage.getBoundingClientRect().top
    desired=clamp(top/length)
    if(snap||top>length+height){
      cancelAnimationFrame(id);id=last=speed=0
      if(snap||t!==desired)draw(t=desired)
    }else if(!id&&desired!==t)id=requestAnimationFrame(tick)
  }
  function bufferSize(){
    const budget=compact?950000:3000000
    const ratio=quality*Math.min(devicePixelRatio,compact?1.65:2,Math.sqrt(budget/(width*height)))
    const w=Math.round(width*ratio),h=Math.round(height*ratio)
    if(w!==canvas.width||h!==canvas.height)renderer.setSize(w,h,false)
  }
  function resize(force=false){
    if(!active||!box.clientWidth||!box.clientHeight)return
    if(!force&&box.clientWidth===width&&box.clientHeight===height)return
    const keepChapter=!force&&!motion.matches&&desired>0&&desired<1
    width=box.clientWidth;height=box.clientHeight;aspect=width/height
    portrait=matchMedia('(max-aspect-ratio:1/1)').matches
    length=Math.max(1,stage.offsetHeight-stage.firstElementChild.offsetHeight)
    if(keepChapter)scrollTo({top:scrollY+stage.getBoundingClientRect().top+length*desired,behavior:'instant'})
    bufferSize()
    if(motion.matches)draw(t)
    else update(true)
  }
  function switchMode(){
    checkSelection(t,true)
    cancelAnimationFrame(id);id=last=speed=0;t=0;index=-1
    active=!context.isContextLost()
    stage.classList.toggle('ready',active)
    stage.classList.toggle('live',active&&!motion.matches)
    if(active){box.append(canvas);resize(true)}
    else{
      canvas.remove()
      for(const el of [stage,title,hint,shadow,...chapters]){el.removeAttribute('style');el.inert=false}
    }
  }
  addEventListener('scroll',()=>update(),{passive:true})
  if(window.ResizeObserver)new ResizeObserver(()=>resize()).observe(box)
  else addEventListener('resize',()=>resize())
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(id);id=last=speed=0
    if(!document.hidden)resize(true)
  })
  motion.addEventListener('change',switchMode)
  canvas.addEventListener('webglcontextlost',switchMode)
  canvas.addEventListener('webglcontextrestored',()=>{studio(T,renderer,scene);switchMode()})
  switchMode()
  // Warm the textured dial shader before the camera reaches the indicator.
  if(active&&renderer.compileAsync)renderer.compileAsync(m.gauge,camera,scene).catch(()=>{})
}
start()

})();
