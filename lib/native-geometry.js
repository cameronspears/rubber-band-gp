// One buffer per source array on this device, shared by all meshes and passes.
// The input names follow WGSL location order. A mat4 consumes four locations.
function createNativeGeometry(device) {
  const uploads = new WeakMap(), plans = new WeakMap();
  const defaults = {
    aRoad:[0,0,0,0], skinIndex:[0,0,0,0], uv: [0, 0], uv1: [0, 0], normal: [0, 0, 1], color: [1, 1, 1],
    instanceColor: [1, 1, 1], instanceMatrix: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]
  };
  // All unused attributes can read from the same zero-stride vertex.
  const neutral = { array:new Float32Array(Object.values(defaults).flat()), version:0 };
  let offset=0;
  for (const [name, values] of Object.entries(defaults)) {
    defaults[name] = { offset, itemSize:values.length, constant:true };
    offset+=values.length;
  }
  function attribute(mesh, name) {
    if (name === 'instanceMatrix' || name === 'instanceColor') return mesh[name] || defaults[name];
    return mesh.geometry.attributes[name] || defaults[name];
  }

  function upload(source, attr, index = false) {
    const raw = source.isInterleavedBufferAttribute ? source.data : source;
    const array = raw.array, version = raw.version;
    let previous = uploads.get(source);
    if (previous && previous.version === version && previous.array === array) return previous.buffer;
    let data = array;
    if (index) {
      if (!(array instanceof Uint32Array || array instanceof Uint16Array)) data = Uint32Array.from(array);
    } else if (attr) {
      // Three's normalized RGB8 colours and signed byte normals are triples.
      // WebGPU has no three-byte vertex format. Expand only on source change.
      const size = attr.itemSize, repeat = raw.meshPerAttribute || 1;
      data = new Float32Array(attr.count * size * repeat);
      for (let i=0; i<attr.count; i++) for (let k=0; k<size; k++) {
        const x = attr.isFloat16BufferAttribute
          ? THREE.DataUtils.fromHalfFloat(array[i*size+k]) : attr.getComponent(i,k);
        for (let j=0; j<repeat; j++) data[(i*repeat+j)*size+k] = x;
      }
    }
    // writeBuffer requires whole words, including the final odd uint16 index.
    const size = Math.max(4, Math.ceil(data.byteLength/4)*4);
    if (data.byteLength % 4) {
      const padded = new Uint8Array(size);
      padded.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
      data = padded;
    }
    if (!previous || previous.buffer.size !== size) {
      const usage = GPUBufferUsage.COPY_DST | (index ? GPUBufferUsage.INDEX : GPUBufferUsage.VERTEX);
      previous = { buffer:device.createBuffer({size,usage}) };
      uploads.set(source,previous);
    }
    if (data.byteLength) device.queue.writeBuffer(previous.buffer,0,data);
    previous.version = version;
    previous.array = array;
    return previous.buffer;
  }

  function build(mesh, names) {
    const layouts = [], slots = [], inputs = [];
    let location = 0;
    for (const spec of names) {
      const name = typeof spec === 'string' ? spec : spec.name;
      const attr = attribute(mesh,name);
      if (!attr) throw Error('Missing vertex attribute '+name);
      inputs.push({name,attr});
      const raw = attr.constant ? neutral : attr.isInterleavedBufferAttribute ? attr.data : attr;
      const instanced = raw.isInstancedBufferAttribute || raw.isInstancedInterleavedBuffer;
      const expand = !(raw.array instanceof Float32Array) || raw.meshPerAttribute > 1;
      const source = expand ? attr : raw;
      let slot = slots.findIndex(s=>s.source === source);
      if (slot < 0) {
        slot = slots.length;
        slots.push({source,expand,raw});
        layouts.push({
          arrayStride:attr.constant ? 0 : 4*(expand ? attr.itemSize : raw.stride || attr.itemSize),
          stepMode:instanced ? 'instance' : 'vertex', attributes:[]
        });
      }
      location = spec.location ?? location;
      const offset = expand ? 0 : 4*(attr.offset || 0);
      for (let j=0; j<attr.itemSize; j+=4) {
        const n = Math.min(4,attr.itemSize-j);
        layouts[slot].attributes.push({shaderLocation:location++,offset:offset+4*j,format:n===1?'float32':'float32x'+n});
      }
    }
    return {layouts,slots,inputs};
  }

  // A seam in UVs or a sharp normal is invisible to the opaque depth
  // shader. Reuse the first vertex with exactly the same three float bits.
  // The original position stream, triangle sequence and range offsets stay
  // intact. Never weld joints or cutouts across a material/UV seam.
  const shadowIndices=new WeakMap();
  function opaqueIndex(g){
    const p=g.attributes.position,index=g.index,n=p.count;
    if(n<4 || p.itemSize!==3 || p.isInterleavedBufferAttribute || p.isInstancedBufferAttribute ||
       !(p.array instanceof Float32Array) || p.usage!==THREE.StaticDrawUsage ||
       index && index.usage!==THREE.StaticDrawUsage)return index;
    const saved=shadowIndices.get(g);
    if(saved && saved.p===p && saved.index===index && saved.pv===p.version && saved.iv===index?.version &&
       saved.xyz===p.array && saved.ids===index?.array)return saved.result;
    const entry={p,index,pv:p.version,iv:index?.version,xyz:p.array,ids:index?.array,result:index};
    shadowIndices.set(g,entry);
    // If a source is changing, draw it directly instead of rehashing per frame.
    if(saved && saved.p===p && saved.index===index)return index;
    const pos=new Uint32Array(p.array.buffer,p.array.byteOffset,3*n);
    const slots=new Uint32Array(2**Math.ceil(Math.log2(2*n))),mask=slots.length-1;
    const Type=n<=65536?Uint16Array:Uint32Array;
    const remap=new Type(n);
    let unique=0;
    for(let i=0;i<n;i++){
      const j=3*i,x=pos[j],y=pos[j+1],z=pos[j+2];
      let h=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791);
      h=(h^(h>>>16))&mask;
      while(slots[h]){
        const k=3*(slots[h]-1);
        if(x===pos[k] && y===pos[k+1] && z===pos[k+2])break;
        h=(h+1)&mask;
      }
      if(!slots[h]){slots[h]=i+1;unique++;}
      remap[i]=slots[h]-1;
    }
    if(unique===n)return index;
    const array=index?new Type(index.count):remap;
    if(index)for(let i=0;i<index.count;i++)array[i]=remap[index.array[i]];
    return entry.result={array,count:array.length,version:0};
  }

  // A complete lap of kerb or fence can be one mesh. Cache conservative
  // bounds over consecutive triangles or prop instances. The camera and
  // light can each reject different portions without reordering surfaces.
  const point=new THREE.Vector3(), matrix=new THREE.Matrix4(), placement=new THREE.Box3();
  const partitions=new WeakMap();
  function divide(mesh,local=false){
    const g=mesh.geometry,idx=g.index,xyz=g.attributes.position,inst=local?null:mesh.instanceMatrix;
    const n=inst?inst.count:idx?.count??xyz.count;
    const pv=(xyz.data??xyz).version;
    const key=local?g:mesh;
    const saved=partitions.get(key);
    if(saved && saved.xyz===xyz && saved.inst===inst && saved.idx===idx && saved.iv===idx?.version && saved.pv===pv && saved.mv===inst?.version)return saved;
    const step=local?384:inst?Math.max(1,Math.ceil(1536/(idx?.count??xyz.count))):1536;
    if(inst && !g.boundingBox)g.computeBoundingBox();
    const boxes=[];
    for(let i=0;i<n;i+=step){
      const box=new THREE.Box3(),end=Math.min(n,i+step);
      for(let j=i;j<end;j++){
        if(inst){
          mesh.getMatrixAt(j,matrix);
          box.union(placement.copy(g.boundingBox).applyMatrix4(matrix));
        }else box.expandByPoint(point.fromBufferAttribute(xyz,idx?idx.array[j]:j));
      }
      boxes.push(box.expandByScalar(.05));
    }
    const result={step,boxes,xyz,inst,idx,iv:idx?.version,pv,mv:inst?.version};
    partitions.set(key,result);
    return result;
  }
  // A city tile mixes props from different streets. Consecutive instances
  // can be hundreds of metres apart. Bound occupied cells instead and
  // compact surviving transforms in their original material/draw order.
  const tiles=new WeakMap();
  function cityTile(mesh){
    const xyz=mesh.geometry.attributes.position,m=mesh.instanceMatrix,c=mesh.instanceColor;
    const old=tiles.get(mesh);
    if(old && old.xyz===xyz && old.m===m && old.c===c && old.pv===xyz.version &&
        old.mv===m.version && old.cv===c?.version && old.p===xyz.array && old.a===m.array && old.b===c?.array)return old;
    const bounds=new THREE.Box3().setFromBufferAttribute(xyz);
    const keys=new Map(),boxes=[],sizes=[],cell=new Uint32Array(m.count);
    for(let i=0;i<m.count;i++){
      mesh.getMatrixAt(i,matrix);
      const a=matrix.elements;
      const key=Math.floor(a[12]/24)*65536+Math.floor(a[14]/24);
      let j=keys.get(key);
      if(j===undefined){
        j=boxes.length;keys.set(key,j);
        boxes.push(new THREE.Box3());sizes.push(0);
      }
      boxes[j].union(placement.copy(bounds).applyMatrix4(matrix));
      cell[i]=j;sizes[j]++;
    }
    for(const box of boxes)box.expandByScalar(.05);
    const tile={xyz,m,c,pv:xyz.version,mv:m.version,cv:c?.version,p:xyz.array,a:m.array,b:c?.array,
      boxes,cell,sizes,views:[new WeakMap(),new WeakMap()]};
    tiles.set(mesh,tile);
    return tile;
  }
  function selectCells(tile,view,colors){
    const {boxes,cell,sizes,a,b}=tile,views=tile.views[+colors];
    let part=views.get(view);
    if(!part){
      part={seen:new Uint8Array(boxes.length),buffer:null};
      views.set(view,part);
    }
    const {seen}=part;
    let changed=false,n=0;
    for(let i=0;i<boxes.length;i++){
      const visible=+view.intersectsBox(boxes[i]);
      if(visible!==seen[i]){seen[i]=visible;changed=true;}
      if(visible)n+=sizes[i];
    }
    part.count=n;
    if(!changed||!n||n===cell.length)return part;
    // Camera and shadow use different buffers. Only cells crossing a plane
    // trigger a rewrite. Fully visible tiles fall back to their source data.
    if(!part.buffer){
      part.data=new Float32Array((colors?19:16)*cell.length);
      part.buffer=device.createBuffer({size:part.data.byteLength,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.VERTEX});
    }
    const dst=part.data;
    let j=0;
    for(let i=0;i<cell.length;){
      if(!seen[cell[i]]){i++;continue;}
      const start=i;
      do{i++;}while(i<cell.length&&seen[cell[i]]);
      dst.set(a.subarray(16*start,16*i),16*j);
      if(colors)dst.set(b.subarray(3*start,3*i),16*n+3*j);
      j+=i-start;
    }
    device.queue.writeBuffer(part.buffer,0,dst,0,(colors?19:16)*n);
    return part;
  }
  // Fully faded branches discard every fragment. The matching impostor
  // remains in the camera and shadow passes. Leave a centimetre for rounding.
  function faded(mesh,i) {
    const a=mesh.instanceMatrix.array,at=i*16,eye=NEAR.u.value;
    const x=a[at+12]-eye.x,y=a[at+13]-eye.y,z=a[at+14]-eye.z;
    return x*x+y*y+z*z>(eye.w+.01)**2;
  }
  // The whole tree can touch the frustum while most of its 41k wood
  // triangles are outside. Pull the crossing planes back into tree space
  // once per instance. Include the sun sweep, plus a guard in world metres.
  const localPlanes=Array.from({length:21},()=>new THREE.Plane());
  function cutTree(view,box,mesh,i){
    const a=mesh.instanceMatrix.array,j=16*i,lo=box.min,hi=box.max;
    let count=0;
    for(let k=0;k<6+(view.count||0);k++){
      const p=k<6?view.planes[k]:view.cuts[k-6],{x,y,z}=p.normal;
      if(x*(x>0?lo.x:hi.x)+y*(y>0?lo.y:hi.y)+z*(z>0?lo.z:hi.z)+p.constant>=0)continue;
      const q=localPlanes[count++];
      q.normal.set(x*a[j]+y*a[j+1]+z*a[j+2],x*a[j+4]+y*a[j+5]+z*a[j+6],x*a[j+8]+y*a[j+9]+z*a[j+10]);
      q.constant=x*a[j+12]+y*a[j+13]+z*a[j+14]+p.constant+.05;
    }
    return count;
  }
  function touches(box,n){
    const lo=box.min,hi=box.max;
    for(let i=0;i<n;i++){
      const p=localPlanes[i],a=p.normal;
      if(a.x*(a.x>0?hi.x:lo.x)+a.y*(a.y>0?hi.y:lo.y)+a.z*(a.z>0?hi.z:lo.z)+p.constant<0)return false;
    }
    return true;
  }
  function drawTrees(pass,mesh,view,boxes,local,instances,first,end){
    const {step}=local;
    let whole=-1;
    for(let i=0;i<=instances;i++){
      const live=i<instances && view.intersectsBox(boxes[i]) && !faded(mesh,i);
      const n=live?cutTree(view,boxes[i],mesh,i):0;
      if(live && !n){if(whole<0)whole=i;continue;}
      if(whole>=0){pass.drawIndexed(end-first,i-whole,first,0,whole);whole=-1;}
      if(!live)continue;
      let start=-1,tail=-1;
      for(let at=first;at<end;){
        const k=Math.floor(at/step),next=Math.min((k+1)*step,end);
        if(touches(local.boxes[k],n)){
          // Keep tiny gaps to avoid trading a few triangles for a draw.
          if(start>=0 && at-tail>step*3){pass.drawIndexed(tail-start,1,start,0,i);start=-1;}
          if(start<0)start=at;
          tail=next;
        }
        at=next;
      }
      if(start>=0)pass.drawIndexed(tail-start,1,start,0,i);
    }
  }
  // A closed PROP.box exposes at most one of each pair of parallel
  // faces. Use the source indices of +X, +Y and +Z. The vertex shader
  // selects the near face of each pair and preserves its UV orientation.
  const boxSides={array:new Uint16Array([0,2,1,2,3,1,8,10,9,10,11,9,16,18,17,18,19,17]),count:18,version:0};
  const solid=new WeakMap();
  function solidBoxes(mesh){
    const m=mesh.instanceMatrix;
    let entry=solid.get(m);
    if(entry && entry.version===m.version && entry.array===m.array)return entry.ok;
    // Only the static props builder uses orthogonal yaw and positive scale.
    // Leave mirrored instances, tilted boxes and collapsed axes untouched.
    const a=m.array;
    let ok=true;
    for(let i=0;i<a.length;i+=16){
      if(a[i+1]!==0||a[i+4]!==0||a[i+6]!==0||a[i+9]!==0||
         a[i+5]<=0||a[i]*a[i+10]-a[i+2]*a[i+8]<=0){ok=false;break;}
    }
    solid.set(m,{version:m.version,array:a,ok});
    return ok;
  }
  return function prepare(mesh,names,group,cull=false,weld=false,box=false) {
    const g=mesh.geometry,range=g.drawRange;
    const faces=box && !group && !weld && g===PROP.box && g.index?.count===36 &&
      range.start===0 && range.count>=36 && solidBoxes(mesh);
    const index=faces?boxSides:weld?opaqueIndex(g):g.index;
    const owner = mesh.isInstancedMesh ? mesh : g;
    let cache = plans.get(owner);
    if (!cache) { cache=new Map(); plans.set(owner,cache); }
    const key = names; // Stable attribute list shared by all scene passes.
    let plan=cache.get(key);
    if (!plan || plan.inputs.some(i=>attribute(mesh,i.name)!==i.attr)) {
      plan=build(mesh,names);
      cache.set(key,plan);
    }
    let instances = mesh.isInstancedMesh ? mesh.count : g.isInstancedBufferGeometry ? g.instanceCount : 1;
    const buffers = plan.slots.map(({source,expand,raw})=>{
      if (raw.isInstancedBufferAttribute || raw.isInstancedInterleavedBuffer)
        instances=Math.min(instances,raw.count*raw.meshPerAttribute);
      return upload(source,expand ? source : null);
    });
    if (!Number.isFinite(instances)) throw Error('Unbounded instance count');
    const first=Math.max(0,range.start,group?.start ?? 0);
    const end=Math.min(index ? index.count : g.attributes.position.count,range.start+range.count,
      group ? group.start+group.count : Infinity);
    const count=Math.max(0,end-first);
    const indexFormat=index ? (index.array instanceof Uint16Array ? 'uint16' : 'uint32') : undefined;
    const elements=index && upload(index,null,true);
    // Static prop shaders read the affine matrix and RGB only. Car rigs,
    // animated crowds, tree cards and grouped draws keep their own ranges.
    let tile,matSlot=-1,rgbSlot=-1;
    const m=mesh.instanceMatrix,c=mesh.instanceColor;
    if(cull && !group && mesh.patches?.length>1 && mesh.isInstancedMesh &&
        instances>=32 && instances===m.count && count*instances>=3072 &&
        m.usage===THREE.StaticDrawUsage && m.meshPerAttribute===1 &&
        m.itemSize===16 && m.array instanceof Float32Array &&
        (!c || c.usage===THREE.StaticDrawUsage && c.meshPerAttribute===1 && c.count===instances &&
         c.itemSize===3 && c.array instanceof Float32Array) && !g.attributes.position.isInterleavedBufferAttribute){
      matSlot=plan.slots.findIndex(s=>s.source===m);
      rgbSlot=c?plan.slots.findIndex(s=>s.source===c):-1;
      if(matSlot>=0 && plan.slots.every(s=>s.source===m || s.source===c ||
          !(s.raw.isInstancedBufferAttribute || s.raw.isInstancedInterleavedBuffer)))tile=cityTile(mesh);
    }
    const slices=!tile && cull && count*instances>=6144 && first%3===0 ? divide(mesh):null;
    return {layouts:plan.layouts,first,count,instances,indexFormat,faces,draw(pass,state,view) {
      if (!count || !instances) return;
      const part=tile?selectCells(tile,view,rgbSlot>=0):null;
      const number=part?part.count:this.instances;
      if(!number)return;
      for (let i=0; i<buffers.length; i++) {
        if(part && number<instances && (i===matSlot || i===rgbSlot)){
          const offset=i===matSlot?0:number*64;
          pass.setVertexBuffer(i,part.buffer,offset);
          state.vertices[i]=part.buffer;
          continue;
        }
        if (state.vertices[i]===buffers[i]) continue;
        pass.setVertexBuffer(i,buffers[i]);
        state.vertices[i]=buffers[i];
      }
      if (elements) {
        if (state.index!==elements || state.format!==indexFormat) {
          pass.setIndexBuffer(elements,indexFormat);
          state.index=elements;
          state.format=indexFormat;
        }
      }
      if(!slices){
        if(elements)pass.drawIndexed(count,number,first);
        else pass.draw(count,number,first);
        return;
      }
      const {step,boxes}=slices, inst=mesh.isInstancedMesh;
      const branch=step===1 && (mesh===NEAR.wood || mesh===NEAR.leaf);
      if(branch && elements)return drawTrees(pass,mesh,view,boxes,divide(mesh,true),instances,first,end);
      const a=inst?0:first,b=inst?instances:end;
      let run=-1;
      for(let i=Math.floor(a/step);;i++){
        const at=Math.min(b,Math.max(a,i*step));
        if(at<b && view.intersectsBox(boxes[i]) && !(branch && faded(mesh,i))){
          if(run<0)run=at;
        }else if(run>=0){
          const size=inst?count:at-run,reps=inst?at-run:instances;
          const start=inst?first:run,base=inst?run:0;
          if(elements)pass.drawIndexed(size,reps,start,0,base);
          else pass.draw(size,reps,start,base);
          run=-1;
        }
        if(at===b)break;
      }
    }};
  };
}
