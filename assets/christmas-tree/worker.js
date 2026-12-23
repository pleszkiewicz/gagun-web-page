importScripts("generator.js");

self.onmessage = event => {
  const data = gagunTreeGenerator.generateTree(event.data);
  self.postMessage(data, [data.position.buffer, data.color.buffer, data.size.buffer, data.lights.buffer]);
};
