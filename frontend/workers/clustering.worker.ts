import Supercluster from "supercluster";

interface Point {
  type: "Feature";
  id: string;
  properties: any;
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

let index: Supercluster<any, any> | null = null;

self.onmessage = (event: MessageEvent) => {
  const { type, payload } = event.data;

  if (type === "LOAD") {
    const points: Point[] = payload.points;
    index = new Supercluster({
      radius: 60,
      extent: 256,
      maxZoom: 16,
      minZoom: 0,
    });
    index.load(points);
    self.postMessage({ type: "LOADED" });
  }

  if (type === "GET_CLUSTERS") {
    if (!index) {
      self.postMessage({ type: "CLUSTERS", payload: [] });
      return;
    }
    const { bounds, zoom } = payload;
    const bbox: [number, number, number, number] = [
      bounds.west,
      bounds.south,
      bounds.east,
      bounds.north,
    ];

    const clusters = index.getClusters(bbox, zoom);
    self.postMessage({ type: "CLUSTERS", payload: clusters });
  }
};
