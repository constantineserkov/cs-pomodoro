/// <reference types="svelte" />

declare module "three/webgpu" {
  export const WebGPURenderer: new (parameters: {
    canvas: HTMLCanvasElement;
    antialias?: boolean;
    alpha?: boolean;
    powerPreference?: string;
  }) => {
    init(): Promise<void>;
    setClearColor?(color: number, alpha: number): void;
    setPixelRatio(value: number): void;
    setSize(width: number, height: number, updateStyle?: boolean): void;
    render(scene: import("three").Scene, camera: import("three").Camera): void;
    dispose(): void;
  };
}
