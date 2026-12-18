import { rasterize } from "./escpos";
import type { Row } from "./receipt";

/** Printable dots across: 58mm paper has 384, 80mm has 576. */
const DOTS = { 58: 384, 80: 576 } as const;

export function drawReceipt(rows: Row[], widthMm: 58 | 80): HTMLCanvasElement {
  const width = DOTS[widthMm];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const family = getComputedStyle(document.body).fontFamily;
  const font = (bold?: boolean, big?: boolean) => `${bold ? "700 " : ""}${big ? 30 : 22}px ${family}`;

  type Line = { y: number; text?: string; right?: string; font: string; center?: boolean };
  const lines: Line[] = [];
  let y = 8;
  for (const r of rows) {
    if (r === "rule") {
      lines.push({ y: y + 6, font: "" });
      y += 14;
      continue;
    }
    const f = font(r.bold, r.big);
    const step = r.big ? 42 : 32;
    ctx.font = f;
    const room = width - (r.right ? ctx.measureText(r.right).width + 12 : 0);
    // Wrap long names instead of cutting them off.
    let text = "";
    const wrapped: string[] = [];
    for (const word of r.left.split(" ")) {
      const next = text ? `${text} ${word}` : word;
      if (text && ctx.measureText(next).width > room) {
        wrapped.push(text);
        text = word;
      } else text = next;
    }
    wrapped.push(text);
    wrapped.forEach((part, i) => {
      y += step;
      lines.push({ y: y - 8, text: part, right: i === 0 ? r.right : undefined, font: f, center: r.center });
    });
  }
  canvas.width = width;
  canvas.height = y + 12;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.fillStyle = "#000";
  for (const l of lines) {
    if (l.text === undefined) {
      for (let x = 0; x < width; x += 8) ctx.fillRect(x, l.y, 4, 2);
      continue;
    }
    ctx.font = l.font;
    ctx.textAlign = l.center ? "center" : "left";
    ctx.fillText(l.text, l.center ? width / 2 : 0, l.y);
    if (l.right) {
      ctx.textAlign = "right";
      ctx.fillText(l.right, width, l.y);
    }
  }
  return canvas;
}

// Web Bluetooth and WebUSB are not in the standard DOM types.
type Writer = (bytes: Uint8Array) => Promise<void>;
/* eslint-disable @typescript-eslint/no-explicit-any */
async function bluetoothWriter(): Promise<Writer> {
  const nav = navigator as any;
  // Common service ids of BLE thermal printers.
  const services = ["000018f0-0000-1000-8000-00805f9b34fb", "e7810a71-73ae-499d-8c15-faa9aef0c3f2", "49535343-fe7d-4ae5-8fa9-9fafd205e455"];
  const device = await nav.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: services });
  const server = await device.gatt.connect();
  for (const service of await server.getPrimaryServices()) {
    for (const c of await service.getCharacteristics()) {
      if (c.properties.writeWithoutResponse || c.properties.write) {
        return async (bytes) => {
          for (let i = 0; i < bytes.length; i += 180) await c.writeValue(bytes.slice(i, i + 180));
        };
      }
    }
  }
  throw new Error("No writable characteristic");
}

async function usbWriter(): Promise<Writer> {
  const usb = (navigator as any).usb;
  const device = (await usb.getDevices())[0] ?? (await usb.requestDevice({ filters: [{ classCode: 7 }] }));
  await device.open();
  if (!device.configuration) await device.selectConfiguration(1);
  for (const iface of device.configuration.interfaces) {
    const endpoint = iface.alternate.endpoints.find((e: any) => e.direction === "out");
    if (!endpoint) continue;
    await device.claimInterface(iface.interfaceNumber);
    return async (bytes) => {
      await device.transferOut(endpoint.endpointNumber, bytes);
    };
  }
  throw new Error("No printer endpoint");
}
/* eslint-enable @typescript-eslint/no-explicit-any */

let cached: { method: string; write: Writer } | null = null;

/** Prints over Bluetooth or USB. The browser asks which printer the first time. */
export async function printDirect(method: "bluetooth" | "usb", rows: Row[], widthMm: 58 | 80) {
  await document.fonts.ready;
  const canvas = drawReceipt(rows, widthMm);
  const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
  if (cached?.method !== method) cached = { method, write: await (method === "bluetooth" ? bluetoothWriter() : usbWriter()) };
  try {
    await cached.write(rasterize(data.data, canvas.width, canvas.height));
  } catch (e) {
    cached = null;
    throw e;
  }
}
