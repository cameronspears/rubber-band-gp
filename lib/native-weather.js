// Compose after tone mapping. Only the scene depth is sampled, at its own
// resolution. The camera uses conventional WebGPU depth (near 0, far 1).
function createNativeWeather(device, format) {
  const {VERTEX, FRAGMENT} = GPUShaderStage;
  const layout = device.createBindGroupLayout({entries:[
    {binding:0, visibility:VERTEX|FRAGMENT, buffer:{}},
    {binding:1, visibility:VERTEX, texture:{}},
    {binding:2, visibility:VERTEX, sampler:{}},
    {binding:3, visibility:FRAGMENT, texture:{sampleType:'depth',multisampled:true}}
  ]});
  const common = `
    struct WeatherFrame { lampWindow:vec4f, screen:vec2f, near:f32, far:f32 }
    @group(0) @binding(0) var<uniform> weather:WeatherFrame;
    @group(0) @binding(1) var lamps:texture_2d<f32>;
    @group(0) @binding(2) var linearClamp:sampler;
    @group(0) @binding(3) var sceneDepth:texture_depth_multisampled_2d;

    fn lampAt(p:vec3f)->f32 {
      let uv=(p.xz-weather.lampWindow.xy)*weather.lampWindow.zw;
      let f=textureSampleLevel(lamps,linearClamp,uv,0.);
      return min(1.45,f.r)*smoothstep(-2.,5.,f.g/max(.001,f.r)-p.y);
    }
    fn behind(pos:vec4f,w:f32)->f32 {
      let pixel=vec2u(pos.xy/weather.screen*vec2f(textureDimensions(sceneDepth)));
      let d=textureLoad(sceneDepth,pixel,0);
      let z=weather.near*weather.far/(weather.far*(1.-d)+weather.near*d);
      return smoothstep(0.,1.5,z-w);
    }`;
  const api={device,format,layout,common};
  const streaks=gpuAir(api), mist=gpuSpray(api);
  const frame=new Float32Array(8);
  const buffer=device.createBuffer({size:frame.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'});
  let flood, lights, lastDepth, group;
  return function draw(pass, depthView, width, height) {
    if (!rainMesh.visible && !airMesh.visible && !spray.mesh.geometry.instanceCount) return;
    if (flood!==FLOOD.u.tFlood.value) {
      flood=FLOOD.u.tFlood.value;
      const {width:w,height:h,data}=flood.image;
      const bytesPerRow=data.byteLength/h;
      lights?.destroy();
      lights=device.createTexture({
        size:[w,h], format:bytesPerRow===8*w?'rgba16float':'rg16float',
        usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST
      });
      device.queue.writeTexture({texture:lights},data,{bytesPerRow},[w,h]);
      group=null;
    }
    if (!group || depthView!==lastDepth) {
      lastDepth=depthView;
      group=device.createBindGroup({layout,entries:[
        {binding:0,resource:{buffer}},
        {binding:1,resource:lights.createView()},
        {binding:2,resource:sampler},
        {binding:3,resource:depthView}
      ]});
    }
    FLOOD.u.uFloodWin.value.toArray(frame);
    frame[4]=width; frame[5]=height;
    frame[6]=cam.near; frame[7]=cam.far;
    device.queue.writeBuffer(buffer,0,frame);
    pass.setBindGroup(0,group);
    streaks(pass);
    mist(pass);
  };
}
