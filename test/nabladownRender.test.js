import { expect, test } from "bun:test";
import { renderToString } from "../src/NabladownRender"
import { parse } from "../src/Parser"
import { readFile, writeFile } from "fs/promises";

function normalize(str) {
    return str.replace(/\s+/g, ' ').trim();
}

test("Simple render", async () => {
    const snapshot = await readFile("./test/resources/snapshot.html", 'utf-8')
    const nablaFile = await readFile("./test/resources/test.nd", "utf-8")
    const content = await renderToString(
        parse(
            nablaFile
        )
    );
    expect(normalize(content)).toEqual(normalize(snapshot));
});

test("Complex render", async () => {
    const snapshot = await readFile("./test/resources/snapshot1.html", 'utf-8')
    const nablaFile = await readFile("./test/resources/test1.nd", "utf-8")
    const content = await renderToString(parse(
        nablaFile
    ));
    expect(normalize(content)).toEqual(normalize(snapshot));
});

test("Nabla documentation", async () => {
    const snapshot = await readFile("./test/resources/snapshot2.html", 'utf-8')
    const nablaFile = await readFile("./test/resources/test2.nd", "utf-8")
    const content = await renderToString(parse(
        nablaFile
    ));
    expect(normalize(content)).toEqual(normalize(snapshot));
})


test("Render svg", async () => {
    const snapshot = await readFile("./test/resources/snapshot3.html", 'utf-8')
    const nablaFile = await readFile("./test/resources/test3.nd", "utf-8")
    const content = await renderToString(parse(
        nablaFile
    ), { isFormatted: true });
    // await writeFile("./out.html", content);
    expect(normalize(content)).toEqual(normalize(snapshot));
}, { timeout: 15000 })


test("Render code correctly", async () => {
    const snapshot = await readFile("./test/resources/snapshot4.html", 'utf-8')
    const nablaFile = await readFile("./test/resources/test_code_gen.nd", "utf-8")
    const content = await renderToString(parse(
        nablaFile
    ));
    // await writeFile("./out.html", content);
    expect(normalize(content)).toEqual(normalize(snapshot));
});

test("Nested links in media alt text", async () => {
    const snapshot = await readFile("./test/resources/snapshot6.html", 'utf-8')
    const nablaFile = await readFile("./test/resources/test6.nd", "utf-8")
    const content = await renderToString(parse(nablaFile));
    expect(normalize(content)).toEqual(normalize(snapshot));
});

test("Footnotes in links and media captions", async () => {
    const snapshot = await readFile("./test/resources/snapshot7.html", 'utf-8')
    const nablaFile = await readFile("./test/resources/test7.nd", "utf-8")
    const content = await renderToString(parse(nablaFile));
    expect(normalize(content)).toEqual(normalize(snapshot));
});


test("Render multiple macros", async () => {
    const snapshot = await readFile("./test/resources/snapshot5.html", 'utf-8')
    const nablaFile = await readFile("./test/resources/test_multi_macro.nd", "utf-8")
    const content = await renderToString(parse(
        nablaFile
    ));
    // await writeFile("./out.html", content);
    expect(normalize(content)).toEqual(normalize(snapshot));
});
