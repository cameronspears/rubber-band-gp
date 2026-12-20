// One buffer per source array on this device, shared by all meshes and passes.
// The input names follow WGSL location order. A mat4 consumes four locations.
function createNativeGeometry(device) {
  const uploads = new WeakMap(), plans = new WeakMap();
  const defaults = {
    aRoad:[0,0,0,0], skinIndex:[0,0,0,0], uv: [0, 0], uv1: [0, 0], normal: [0, 0, 1], color: [1, 1, 1],
    instanceColor: [1, 1, 1], instanceMatrix: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]
  };
  for (const [name, values] of Object.entries(defaults)) {
    defaults[name] = { array:new Float32Array(values), itemSize:values.length, constant:true, version:0 };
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
      const raw = attr.isInterleavedBufferAttribute ? attr.data : attr;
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

  return function prepare(mesh,names,group) {
    const g=mesh.geometry, index=g.index, range=g.drawRange;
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
    return {layouts:plan.layouts,first,count,instances,indexFormat,draw(pass,state) {
      if (!count || !instances) return;
      for (let i=0; i<buffers.length; i++) {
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
        pass.drawIndexed(count,instances,first);
      } else pass.draw(count,instances,first);
    }};
  };
}
