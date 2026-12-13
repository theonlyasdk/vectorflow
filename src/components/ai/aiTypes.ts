export interface GroundingSource {
  title: string;
  uri: string;
}

export interface GroundingData {
  sources: GroundingSource[];
  queries: string[];
}

export interface SelectedCanvasImageSource {
  nodeId: string;
  name: string;
  type: 'image' | 'raster';
  dataUrl: string;
  width: number;
  height: number;
}
