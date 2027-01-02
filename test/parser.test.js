import { expect, test } from "bun:test";
import { parse } from "../src/Parser";

const inputs = {
    "title": "# hello world!",
    "plain text": "hello",
    "bold": "**a**",
    "unordered list": "- a\n- b",
    "ordered list": "1. a\n2. b",
    "code block": "```js\nx\n```",
    "formula": "$$x$$",
    "link definition": "[a]: http://x",
    "last line after other lines": "a\n\n# b",
};

Object.entries(inputs).forEach(([name, input]) => {
    test(`Parses ${name} without trailing newline`, () => {
        const document = parse(input);
        expect(document.paragraphs.length).toBeGreaterThan(0);
        expect(document).toEqual(parse(`${input}\n`));
    });
});

test("Parses empty input as empty document", () => {
    expect(parse("").paragraphs).toEqual([]);
});
