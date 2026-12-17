/// <reference types="vite/client" />

declare module "onnxruntime-web/wasm" {
  export class Tensor {
    readonly data: ArrayLike<number>;
    constructor(type: "float32", data: Float32Array, dims: number[]);
  }

  export class InferenceSession {
    readonly inputNames: readonly string[];
    run(feeds: Record<string, Tensor>): Promise<Record<string, Tensor | undefined>>;
    static create(buffer: ArrayBuffer, options: { executionProviders: string[] }): Promise<InferenceSession>;
  }

  export const env: {
    wasm: {
      numThreads: number;
      wasmPaths: string;
    };
  };
}
