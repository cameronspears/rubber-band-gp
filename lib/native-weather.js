// Rain, dust and spray share the soft distance resolved at scene resolution.
async function createNativeWeather(device, format, floodView, atmosphere) {
  const {VERTEX, FRAGMENT} = GPUShaderStage;
  const layout = device.createBindGroupLayout({entries:[
    {binding:0, visibility:VERTEX|FRAGMENT, buffer:{}},
    {binding:1, visibility:VERTEX, texture:{viewDimension:'2d-array'}},
    {binding:2, visibility:VERTEX, sampler:{}},
    {binding:4, visibility:VERTEX, texture:{viewDimension:'3d'}},
    {binding:3, visibility:FRAGMENT, texture:{sampleType:'unfilterable-float'}}
  ]});
  const common = `
    struct WeatherFrame { lampWindow:vec4f, screen:vec2f }
    @group(0) @binding(0) var<uniform> weather:WeatherFrame;
    @group(0) @binding(1) var lamps:texture_2d_array<f32>;
    @group(0) @binding(2) var linearClamp:sampler;
    @group(0) @binding(3) var sceneDepth:texture_2d<f32>;

    @group(0) @binding(4) var haze:texture_3d<f32>;
    fn inAir(light:vec3f,clip:vec4f,d:f32)->vec3f {
      let uv=.5+vec2f(.5,-.5)*clip.xy/max(.1,clip.w);
      let range=(.5+31.*sqrt(saturate(d/160.)))/f32(textureDimensions(haze).z);
      let path=textureSampleLevel(haze,linearClamp,vec3f(uv,range),0.);
      return path.xyz+path.w*light;
    }
    // Sheltered service lights are cooler and lower than the flood poles.
    // Rain and spray take their direction and colour from the same field
    // as the scene, before the camera meters any part of the frame.
    fn wetLight(p:vec3f,ray:vec3f,glow:f32)->vec3f {
      let uv=(p.xz-weather.lampWindow.xy)*weather.lampWindow.zw;
      let sky=vec3f(.015,.028,.051);
      if(any(uv<vec2f(0.)) || any(uv>vec2f(1.))){return sky;}
      let f=textureSampleLevel(lamps,linearClamp,uv,0,0.);
      let beam=textureSampleLevel(lamps,linearClamp,uv,1,0.);
      let wash=min(1.45,f.r)*smoothstep(-2.,5.,f.g/max(.001,f.r)-p.y);
      let service=f.b*smoothstep(-.5,1.,f.a/max(.001,f.b)-p.y);
      let tint=mix(vec3f(.96,1.,1.07),vec3f(1.49,1.14,.79),beam.w);
      let forward=saturate(dot(ray,beam.xyz));
      // A light beyond the water sends a tight forward lobe through the
      // drops. The broad side light falls away between lamp banks.
      let light=wash*(.21+.72*forward*forward)+1.25*glow+2.1*glow*glow;
      return sky+tint*light+service*vec3f(.22,.25,.31);
    }
    fn behind(pos:vec4f,w:f32)->f32 {
      let pixel=vec2u(pos.xy/weather.screen*vec2f(textureDimensions(sceneDepth)));
      let z=textureLoad(sceneDepth,pixel,0).r;
      return smoothstep(0.,1.5,z-w);
    }`;
  const api={device,format,layout,common};
  const [streaks,mist]=await Promise.all([gpuAir(api),gpuSpray(api)]);
  const frame=new Float32Array(8);
  const buffer=device.createBuffer({size:frame.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'});
  let lastLight, lastDepth, group;
  return function draw(pass, depthView, width, height) {
    const lights=floodView();
    if (lights!==lastLight || depthView!==lastDepth) {
      lastLight=lights;
      lastDepth=depthView;
      group=device.createBindGroup({layout,entries:[
        {binding:0,resource:{buffer}},
        {binding:1,resource:lights.banks},
        {binding:2,resource:sampler},
        {binding:3,resource:depthView},{binding:4,resource:atmosphere}
      ]});
    }
    FLOOD.u.uFloodWin.value.toArray(frame);
    frame[4]=width; frame[5]=height;
    device.queue.writeBuffer(buffer,0,frame);
    pass.setBindGroup(0,group);
    streaks(pass);
    mist(pass);
  };
}
