import { describe, expect, it } from "vitest";
import type { Note } from "./api";
import {
  acceptPaste,
  clipboardImage,
  droppedImage,
  imageProblem,
  needsSource,
  removePictureChangeset,
  uploadName,
} from "./picture";

const file = (name: string, type: string, size = 10) =>
  new File([new Uint8Array(size)], name, { type });

const note = (over: Partial<Note>) =>
  ({ guid: "p1", picture: "", source_license: "", ...over }) as Note;

describe("imageProblem", () => {
  it("accepts jpeg and png", () => {
    expect(imageProblem(file("a.jpg", "image/jpeg"))).toBeNull();
    expect(imageProblem(file("a.png", "image/png"))).toBeNull();
  });

  it("uses the extension when the type is unknown", () => {
    expect(imageProblem(file("a.JPEG", ""))).toBeNull();
  });

  it("refuses other formats and says which are allowed", () => {
    expect(imageProblem(file("a.gif", "image/gif"))).toMatch(/JPG or PNG/);
    expect(imageProblem(file("a.txt", ""))).toMatch(/JPG or PNG/);
  });

  it("refuses files over 10 MB", () => {
    const big = file("a.png", "image/png", 10 * 1024 * 1024 + 1);

    expect(imageProblem(big)).toMatch(/10 MB/);
  });
});

describe("uploadName", () => {
  it("keeps a good name", () => {
    expect(uploadName(file("face.jpeg", "image/jpeg"))).toBe("face.jpeg");
  });

  it("names a pasted image by its type", () => {
    expect(uploadName(file("", "image/png"))).toBe("pasted.png");
    expect(uploadName(file("image", "image/jpeg"))).toBe("pasted.jpg");
  });
});

describe("clipboardImage", () => {
  it("returns the first image item", () => {
    const png = file("", "image/png");
    const items = [
      { kind: "string", type: "text/plain", getAsFile: () => null },
      { kind: "file", type: "image/png", getAsFile: () => png },
    ];

    expect(clipboardImage(items)).toBe(png);
  });

  it("ignores text and other files", () => {
    const items = [
      { kind: "string", type: "text/plain", getAsFile: () => null },
      { kind: "file", type: "application/pdf", getAsFile: () => null },
    ];

    expect(clipboardImage(items)).toBeNull();
  });
});

describe("droppedImage", () => {
  it("returns the first file, so an invalid one is reported", () => {
    const gif = file("a.gif", "image/gif");

    expect(droppedImage([gif, file("b.png", "image/png")])).toBe(gif);
    expect(droppedImage([])).toBeNull();
  });
});

describe("needsSource", () => {
  it("asks for a source only for a picture without one", () => {
    expect(needsSource(note({ picture: "a.png" }))).toBe(true);
    expect(needsSource(note({ picture: "a.png", source_license: " " }))).toBe(
      true,
    );
    expect(needsSource(note({ picture: "a.png", source_license: "x" }))).toBe(
      false,
    );
    expect(needsSource(note({}))).toBe(false);
  });
});

describe("removePictureChangeset", () => {
  it("removes the picture of the note", () => {
    expect(removePictureChangeset(note({})).ops).toEqual([
      { op: "remove_picture", note: { guid: "p1" } },
    ]);
  });
});

describe("acceptPaste", () => {
  const png = file("", "image/png");
  const base = {
    image: png,
    types: ["Files"],
    targetEditable: false,
    dialogOpen: false,
  };

  it("takes a pure image paste", () => {
    expect(acceptPaste(base)).toBe(png);
  });

  it.each([
    ["into an editable control", { targetEditable: true }],
    ["with text on the clipboard", { types: ["text/plain", "Files"] }],
    ["with a dialog open", { dialogOpen: true }],
    ["without an image", { image: null }],
  ])("ignores a paste %s", (_, over) => {
    expect(acceptPaste({ ...base, ...over })).toBeNull();
  });
});
