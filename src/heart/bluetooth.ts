import { parseHeartRate } from "./parse";

/** Standard GATT Heart Rate service and measurement characteristic. */
export const HEART_RATE_SERVICE = "heart_rate";
export const HEART_RATE_MEASUREMENT = "heart_rate_measurement";

export type HeartLinkStatus = "unsupported" | "idle" | "connecting" | "connected" | "disconnected";

export const BLUETOOTH_UNAVAILABLE_MESSAGE =
  "このブラウザでは心拍を接続できません。Chrome（Android またはパソコン）で開いてください。iPhone では Web Bluetooth が使えません。心拍なしでも学習できます。";

interface NavigatorWithBluetooth extends Navigator {
  bluetooth?: HeartRateBluetooth;
}

function bluetoothFromNavigator(): HeartRateBluetooth | undefined {
  if (typeof navigator === "undefined") return undefined;
  return (navigator as NavigatorWithBluetooth).bluetooth;
}

export function heartRateSupported(): boolean {
  return bluetoothFromNavigator() != null;
}

export interface HeartRateLink {
  disconnect(): void;
}

interface HeartRateBluetooth {
  requestDevice(options: {
    filters: { services: string[] }[];
    optionalServices: string[];
  }): Promise<HeartRateDevice>;
}

interface HeartRateDevice {
  addEventListener(type: "gattserverdisconnected", listener: () => void): void;
  gatt?: {
    connect(): Promise<HeartRateServer>;
  } | null;
}

interface HeartRateServer {
  disconnect(): void;
  getPrimaryService(service: string): Promise<HeartRateService>;
}

interface HeartRateService {
  getCharacteristic(characteristic: string): Promise<HeartRateCharacteristic>;
}

interface HeartRateCharacteristic {
  startNotifications(): Promise<HeartRateCharacteristic>;
  addEventListener(type: "characteristicvaluechanged", listener: (event: Event) => void): void;
  value?: DataView | null;
}

function bytesFromView(view: DataView): Uint8Array {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
}

/**
 * Ask for any device advertising the standard Heart Rate service (0x180D).
 * Garmin Broadcast Heart Rate, Xiaomi heart-rate sharing, and chest straps
 * all use that service. The measurement characteristic is 0x2A37.
 */
export async function connectHeartRate(
  handlers: {
    onSample: (bpm: number, atMs: number) => void;
    onStatus: (status: HeartLinkStatus, detail?: string) => void;
  },
  bluetooth: HeartRateBluetooth | undefined = bluetoothFromNavigator(),
): Promise<HeartRateLink> {
  if (!bluetooth) {
    handlers.onStatus("unsupported", BLUETOOTH_UNAVAILABLE_MESSAGE);
    return { disconnect() {} };
  }
  handlers.onStatus("connecting");
  let device: HeartRateDevice;
  try {
    device = await bluetooth.requestDevice({
      filters: [{ services: [HEART_RATE_SERVICE] }],
      optionalServices: [HEART_RATE_SERVICE],
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    if (name === "NotFoundError") {
      handlers.onStatus("idle", "接続をキャンセルしました。心拍なしでも学習できます。");
    } else {
      handlers.onStatus("unsupported", BLUETOOTH_UNAVAILABLE_MESSAGE);
    }
    return { disconnect() {} };
  }

  let server: HeartRateServer;
  try {
    const connected = await device.gatt?.connect();
    if (!connected) throw new Error("no gatt");
    server = connected;
    const service = await server.getPrimaryService(HEART_RATE_SERVICE);
    const characteristic = await service.getCharacteristic(HEART_RATE_MEASUREMENT);
    await characteristic.startNotifications();
    characteristic.addEventListener("characteristicvaluechanged", (event) => {
      const target = event.target as HeartRateCharacteristic | null;
      const view = target?.value;
      if (!view) return;
      const bpm = parseHeartRate(bytesFromView(view));
      if (bpm == null) return;
      handlers.onSample(bpm, Date.now());
    });
  } catch {
    handlers.onStatus("disconnected", "心拍の計測を開始できませんでした。もう一度試してください。");
    return { disconnect() {} };
  }
  device.addEventListener("gattserverdisconnected", () => {
    handlers.onStatus("disconnected", "心拍が切断されました。再接続できます。学習はそのまま続けられます。");
  });
  handlers.onStatus("connected");
  return {
    disconnect() {
      try {
        server.disconnect();
      } catch {
        // Already gone.
      }
    },
  };
}
