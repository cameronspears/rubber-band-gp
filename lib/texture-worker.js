// Transfer ownership of the decoded pixels. The page already owns the
// download and can retry it locally if bitmap transfer is unavailable.
self.onmessage = async ({data: {id, blob, options}}) => {
  let image;
  try {
    image = await createImageBitmap(blob, options);
    postMessage({id, image}, [image]);
  } catch {
    image?.close();
    postMessage({id, image: null});
  }
};
