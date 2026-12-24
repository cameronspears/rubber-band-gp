// One upload per Three texture version. Use the same view until the backing
// storage changes, so animated maps can keep their material bind groups.
function createNativeTextures(device) {
  const cache=new WeakMap(), {ready:pipelines,compile}=nativePrograms(device);
  const usage=GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT;
  const white=device.createTexture({size:[1,1],format:'rgba8unorm',usage});
  device.queue.writeTexture({texture:white},new Uint8Array([255,255,255,255]),{},[1,1]);
  const fallback=white.createView();
  const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'});
  const module=device.createShaderModule({label:'Texture mipmaps',code:`
    @group(0) @binding(0) var src:texture_2d<f32>;
    @group(0) @binding(1) var linearSampler:sampler;
    struct Corner { @builtin(position) p:vec4f, @location(0) uv:vec2f }
    @vertex fn vs(@builtin(vertex_index) i:u32)->Corner {
      let uv=vec2f(f32((i<<1u)&2u),f32(i&2u));
      return Corner(vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),uv);
    }
    @fragment fn fs(v:Corner)->@location(0) vec4f {
      return textureSampleLevel(src,linearSampler,v.uv,0.);
    }`});
  const descriptor=format=>({layout:'auto',vertex:{module,entryPoint:'vs'},
    fragment:{module,entryPoint:'fs',targets:[{format}]}});
  for(const format of ['rgba8unorm','rgba8unorm-srgb','rgba16float']){
    compile(format,descriptor(format),true);
  }
  function mipmaps(tex) {
    const pipeline=pipelines.get(tex.format)??compile(tex.format,descriptor(tex.format));
    const encoder=device.createCommandEncoder();
    let src=tex.createView({mipLevelCount:1});
    for(let level=1;level<tex.mipLevelCount;level++) {
      const dst=tex.createView({baseMipLevel:level,mipLevelCount:1});
      const pass=encoder.beginRenderPass({colorAttachments:[{view:dst,loadOp:'clear',storeOp:'store'}]});
      pass.setPipeline(pipeline);
      pass.setBindGroup(0,device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
        {binding:0,resource:src},{binding:1,resource:sampler}
      ]}));
      pass.draw(3);
      pass.end();
      src=dst;
    }
    device.queue.submit([encoder.finish()]);
  }
  function dispose() {
    cache.get(this)?.tex.destroy();
    cache.delete(this);
    this.removeEventListener('dispose',dispose);
  }
  return function textureView(t) {
    if(!t) return fallback;
    let entry=cache.get(t);
    if(entry && entry.version===t.version && entry.colorSpace===t.colorSpace && entry.flipY===t.flipY) return entry.view;
    const image=t.image;
    if(!image?.width || !image.height || image.complete===false) return fallback;
    const width=image.naturalWidth || image.width, height=image.naturalHeight || image.height;
    const size=[width,height];
    const mipLevelCount=t.generateMipmaps ? 1+Math.floor(Math.log2(Math.max(...size))) : 1;
    let data=image.data;
    const channels=t.format===THREE.RedFormat?'r':t.format===THREE.RGFormat?'rg':'rgba';
    let format='rgba8unorm';
    if(data) {
      if(data instanceof Float32Array && !device.features.has('float32-filterable')) {
        data=Uint16Array.from(data,THREE.DataUtils.toHalfFloat);
      }
      format=channels+(data instanceof Float32Array?'32float':data instanceof Uint16Array?'16float':'8unorm');
    }
    if(format==='rgba8unorm' && t.colorSpace===THREE.SRGBColorSpace) format+='-srgb';
    if(!entry || entry.tex.width!==width || entry.tex.height!==height ||
       entry.tex.format!==format || entry.tex.mipLevelCount!==mipLevelCount) {
      const tex=device.createTexture({size,format,usage,mipLevelCount});
      if(entry) entry.tex.destroy();
      else t.addEventListener('dispose',dispose);
      entry={tex,view:tex.createView()};
      cache.set(t,entry);
    }
    const texture=entry.tex;
    if(data) {
      const row=width*channels.length;
      if(t.flipY) {
        const flipped=new data.constructor(row*height);
        for(let y=0;y<height;y++) flipped.set(data.subarray(y*row,(y+1)*row),(height-y-1)*row);
        data=flipped;
      }
      device.queue.writeTexture({texture},data,{bytesPerRow:row*data.BYTES_PER_ELEMENT},size);
    } else {
      device.queue.copyExternalImageToTexture({source:image,flipY:!!t.flipY},
        {texture,premultipliedAlpha:!!t.premultiplyAlpha},size);
    }
    if(mipLevelCount>1) mipmaps(texture);
    entry.version=t.version;
    entry.colorSpace=t.colorSpace;
    entry.flipY=t.flipY;
    return entry.view;
  };
}
