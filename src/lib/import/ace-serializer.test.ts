import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { deserialize } from "./ace-serializer";

const fixture = readFileSync("fixtures/player-export.txt", "utf-8");

describe(deserialize, () => {
  it("reads single pipes the same as doubled ones", () => {
    expect(deserialize(fixture.replaceAll("||", "|"))).toStrictEqual(
      deserialize(fixture)
    );
  });

  it("ignores line breaks added while copying", () => {
    expect(deserialize(fixture.replaceAll("^S", "\r\n ^S"))).toStrictEqual(
      deserialize(fixture)
    );
  });

  it.each([
    ["^1^Sa~`b~Jc^^", "a b\nc"],
    ["^1^S~z~{~|~}^^", "\u001E\u007F~^"],
    ["^1^N-12.5^^", -12.5],
    ["^1^F5^f-2^^", 1.25],
    ["^1^B^^", true],
    ["^1^b^^", false],
    ["^1^Z^^", null],
    ["^1^T^N1^Sx^t^^", new Map([[1, "x"]])],
  ])("reads %s", (text, expected) => {
    expect(deserialize(text)).toStrictEqual(expected);
  });

  it("keeps untrusted keys out of objects", () => {
    expect(deserialize("^1^T^S__proto__^Sx^t^^")).toStrictEqual(
      new Map([["__proto__", "x"]])
    );
  });

  it.each([0.1, 0.5, 0.9, 0.999])("rejects text cut off at %d", (part) => {
    const text = fixture.trim();

    expect(() =>
      deserialize(text.slice(0, Math.floor(text.length * part)))
    ).toThrow(/cut off|damaged/u);
  });

  it("says when the end is missing", () => {
    expect(() => deserialize(fixture.trim().slice(0, -2))).toThrow("cut off");
  });

  it.each([
    "^1^Xa^^",
    "^1^Nabc^^",
    "^1^F1^N2^^",
    "^1^S~!^^",
    "^1^T^T^t^Sa^t^^",
    "^1^Sa^^^Sb",
  ])("rejects %s", (text) => {
    expect(() => deserialize(text)).toThrow("damaged");
  });
});
