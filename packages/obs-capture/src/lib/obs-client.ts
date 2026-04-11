import OBSWebSocket from "obs-websocket-js";

export class OBSClient {
  private obs: OBSWebSocket;
  private connected = false;

  constructor() {
    this.obs = new OBSWebSocket();
  }

  async connect(url = "ws://localhost:4455", password?: string): Promise<void> {
    await this.obs.connect(url, password);
    this.connected = true;
    console.log("Connected to OBS WebSocket");
  }

  async captureScreenshot(sourceName?: string): Promise<Buffer> {
    // If no source name given, get the current scene's first video source
    if (!sourceName) {
      const scene = await this.obs.call("GetCurrentProgramScene");
      sourceName = scene.sceneName;
    }

    const response = await this.obs.call("GetSourceScreenshot", {
      sourceName,
      imageFormat: "png",
      imageWidth: 1920,
      imageHeight: 1080,
    });

    // response.imageData is "data:image/png;base64,..."
    const base64 = response.imageData.replace(/^data:image\/\w+;base64,/, "");
    return Buffer.from(base64, "base64");
  }

  async listSources(): Promise<string[]> {
    const scene = await this.obs.call("GetCurrentProgramScene");
    const items = await this.obs.call("GetSceneItemList", {
      sceneName: scene.sceneName,
    });
    return items.sceneItems.map(
      (item: Record<string, unknown>) => String(item.sourceName ?? "")
    );
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.obs.disconnect();
      this.connected = false;
    }
  }
}
