import { expect, test } from "bun:test";
import { decodeImage, linkImages } from "./images";

const png = "data:image/png;base64," + Buffer.from("hi").toString("base64");

test("linkImages swaps data URLs for image URLs", () => {
  const row = { session_id: "s1", seq: 7, ts: "t", event: { type: "tool_result" as const, tool_use_id: "u", content: "", images: [png, "/x"] } };
  const out = linkImages(row);
  expect(out.event).toMatchObject({ images: ["/api/sessions/s1/events/7/images/0", "/x"] });
  expect((row.event as any).images[0]).toBe(png);
  const text = { session_id: "s1", seq: 8, ts: "t", event: { type: "text" as const, text: "a" } };
  expect(linkImages(text)).toBe(text);
});

test("decodeImage only decodes raster images", () => {
  expect(decodeImage(png)?.bytes.toString()).toBe("hi");
  expect(decodeImage(png)?.type).toBe("image/png");
  expect(decodeImage("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
  expect(decodeImage("/x")).toBeNull();
});
