import test from "node:test";
import assert from "node:assert/strict";
import { isChosenPhotoFile } from "../src/lib/photo-rules.ts";

test("only a real file is a chosen photo", () => {
  assert.equal(isChosenPhotoFile(new File([], "")), false, "a cleared file input is not a photo");
  assert.equal(isChosenPhotoFile("/images/candles-towels.jpg"), false, "a path is not a file");
  assert.equal(isChosenPhotoFile(null), false, "nothing selected is not a photo");

  const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], "photo.jpg", { type: "image/jpeg" });
  assert.equal(isChosenPhotoFile(file), true, "a chosen file is a photo");
});
